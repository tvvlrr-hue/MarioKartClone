import { AudioEngine } from '../audio/AudioEngine';
import { logger } from '../debug/Logger';
import { bugSnap } from '../debug/BugSnap';
import { CCClass, CUPS, TRACKS, getCup } from '../data/tracks';
import { buildAIRivalLoadouts, getCharacter, getKart } from '../data/roster';
import { SettingsStore } from '../storage/SettingsStore';
import { LeaderboardStore } from '../storage/LeaderboardStore';
import { CareerStore, getRankInfo } from '../storage/CareerStore';
import { ShowroomScene } from '../rendering/ShowroomScene';
import { RaceEngine, RaceMode, RaceParticipant, RaceResultSummary } from '../game/RaceEngine';
import { ArenaDifficulty, ArenaEngine, ArenaMatchResult } from '../game/ArenaEngine';
import { AIRacerSlot, LobbyState, MultiplayerManager, OnlineGameMode, PublicRoomSummary } from '../net/MultiplayerManager';
import { ARENA_THEMES, ArenaThemeId } from '../rendering/ArenaBuilder';
import { GarageUI } from './GarageUI';
import { HUD } from './HUD';
import { ArenaHUD } from './ArenaHUD';
import { LogDrawer } from './LogDrawer';
import { DebugSandbox } from './DebugSandbox';
import { ProfilerOverlay } from './ProfilerOverlay';
import { WEATHER_CYCLE_ORDER, WeatherMode } from '../rendering/WeatherSystem';
import {
  MainMenuTab,
  OnlineSubTab,
  buildArenaResultsEl,
  buildArenaSetupEl,
  buildLeaderboardEl,
  buildMainMenuEl,
  buildOnlineLobbyEl,
  buildResultsEl,
  buildSettingsEl,
  buildTrackSelectEl,
} from './MenusUI';

type ScreenName = 'menu' | 'trackSelect' | 'arenaSetup' | 'garage' | 'leaderboard' | 'settings' | 'online' | 'racing' | 'arena' | 'results' | 'arenaResults';

const GP_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

export class AppController {
  private root: HTMLElement;
  private stageLayer: HTMLDivElement;
  private uiLayer: HTMLDivElement;
  private musicChip: HTMLButtonElement;
  private logDrawer: LogDrawer;
  private sandbox: DebugSandbox;
  private profiler: ProfilerOverlay;

  private audio = new AudioEngine();
  private settings = new SettingsStore();
  private leaderboards = new LeaderboardStore();
  private career = new CareerStore();
  private showroom: ShowroomScene | null = null;
  private raceEngine: RaceEngine | null = null;
  private arenaEngine: ArenaEngine | null = null;
  private hud: HUD | null = null;
  private arenaHud: ArenaHUD | null = null;
  private mp: MultiplayerManager;

  private screen: ScreenName = 'menu';
  private pendingMode: RaceMode = 'VS';
  private selectedCupId = CUPS[0].id;
  private selectedTrackId = TRACKS[0].id;
  private selectedCC: CCClass = 150;
  private lbTrackId = TRACKS[0].id;
  private lbCC: CCClass = 150;
  private arenaTeamSize: 0 | 1 | 2 | 3 = 2;
  private arenaLengthSec = 180;
  private arenaDifficulty: ArenaDifficulty = 'pro';
  private arenaThemeId: ArenaThemeId = 'cyber_dome';
  private lastArenaResult: ArenaMatchResult | null = null;
  private menuTab: MainMenuTab = 'offline';
  private onlineSubTab: OnlineSubTab = 'join';
  private draftGameMode: OnlineGameMode = 'RACE';
  private draftArenaTheme: ArenaThemeId = 'cyber_dome';
  private draftArenaDuration = 180;

  private gpIndex = 0;
  private gpPoints = new Map<string, { name: string; points: number; isLocal: boolean }>();
  private lastResults: RaceResultSummary | null = null;
  private onlineStatus = 'Host a public/private room, join by code, or pick a live room below!';
  private onlineError = false;
  private publicRooms: PublicRoomSummary[] = [];
  private publicRoomsLoading = false;
  private createPublicRoom = true;
  private draftRoomName = '';
  private draftDescription = '';
  private draftMaxPlayers = 8;

  constructor(root: HTMLElement) {
    this.root = root;
    this.stageLayer = document.createElement('div');
    this.stageLayer.className = 'stage-layer';
    this.uiLayer = document.createElement('div');
    this.uiLayer.className = 'ui-layer';

    this.musicChip = document.createElement('button');
    this.musicChip.className = 'music-chip';
    this.musicChip.addEventListener('click', () => {
      this.audio.unlock();
      const s = this.settings.get();
      this.settings.update({ muted: !s.muted });
      this.syncAudioVolumes();
      this.updateMusicChip();
    });

    this.logDrawer = new LogDrawer();
    this.profiler = new ProfilerOverlay();
    this.sandbox = new DebugSandbox({
      isInRace: () => this.raceEngine !== null,
      onGiveItem: (item) => this.raceEngine?.giveLocalItem(item),
      onBoost: () => this.raceEngine?.triggerLocalBoost(),
      onLaunchPredator: () => this.raceEngine?.launchPredatorMissile(),
      onToggleBot: () => this.arenaEngine ? this.arenaEngine.toggleBotMode() : (this.raceEngine?.toggleBotMode() ?? false),
      onWarpGlider: () => this.raceEngine?.warpLocalToGlider(),
      onFinalLap: () => this.raceEngine?.jumpToFinalLap(),
      onFinishNow: () => this.raceEngine?.finishNow(),
      onCycleWeather: () => this.raceEngine?.cycleWeather() ?? 'off',
      onSwitchTrack: (trackId, cc) => {
        this.selectedTrackId = trackId;
        this.selectedCC = cc;
        this.pendingMode = 'VS';
        this.startRace(trackId, cc, 'VS');
      },
      onOpenLogs: () => this.logDrawer.setOpen(true),
      getReadout: () => this.raceEngine ? this.raceEngine.getDebugSnapshot() : `Screen: ${this.screen}\n(Start a race for live physics telemetry)`,
    });
    this.logDrawer.onOpenSandbox = () => this.sandbox.setOpen(true);

    this.root.appendChild(this.stageLayer);
    this.root.appendChild(this.uiLayer);
    this.root.appendChild(this.musicChip);
    this.root.appendChild(this.logDrawer.chip);
    this.root.appendChild(this.logDrawer.overlay);
    this.root.appendChild(this.sandbox.el);
    this.root.appendChild(this.profiler.el);

    this.mp = new MultiplayerManager({
      onLobbyChange: () => {
        if (this.screen === 'online') this.renderScreen();
      },
      onStatus: (msg, isError = false) => {
        this.onlineStatus = msg;
        this.onlineError = isError;
        if (isError) logger.warn('NET', msg);
        else logger.info('NET', msg);
        if (this.screen === 'online') this.renderScreen();
      },
      onRaceStart: (lobby) => {
        if (lobby.gameMode === 'SOCCER') this.startOnlineArena(lobby);
        else this.startOnlineRace(lobby);
      },
      onRemoteState: (st) => this.raceEngine?.applyRemoteState(st),
      onRemoteStates: (list) => this.raceEngine?.applyRemoteStates(list),
      onRemoteArenaState: (st) => this.arenaEngine?.applyRemoteArenaState(st),
      onRemoteArenaCar: (c) => this.arenaEngine?.applyRemoteArenaCar(c),
      onArenaFinish: (res) => {
        if (res && typeof res === 'object') {
          this.lastArenaResult = res as ArenaMatchResult;
          this.showScreen('arenaResults');
        }
      },
      onRemoteItem: (a) => this.raceEngine?.applyRemoteItemAction(a),
      onRemoteFinish: (id, timeMs, bestLapMs) => this.raceEngine?.applyRemoteFinish(id, timeMs, bestLapMs),
      onFinishCountdown: (endsAt) => this.raceEngine?.setFinishCountdown(endsAt),
      onRaceResults: (rows) => this.raceEngine?.applyCanonicalResults(rows),
      onRemotePlayerLeft: (id, newHostId) => this.raceEngine?.handleRemotePlayerLeft(id, newHostId),
      onHostChanged: () => {
        if (this.screen === 'online') this.renderScreen();
      },
      onReturnToLobby: () => {
        this.teardownRace();
        this.showScreen('online');
      },
    });

    // Unlock audio smoothly on first user gesture
    const unlockOnce = () => {
      this.audio.unlock();
      this.syncAudioVolumes();
      this.updateMusicChip();
      if (this.screen !== 'racing') this.audio.playMusic('menu');
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true });
    window.addEventListener('keydown', unlockOnce, { once: true });

    this.syncAudioVolumes();
    this.injectColorblindFilters();
    this.applyAccessibility();
    this.updateMusicChip();

    // Direct-boot CLI/URL playtest flags (Starter Pack 09 Autonomous Playtest Protocol)
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const modeParam = (params.get('mode') || 'VS').toUpperCase();
      const botMode = params.get('bot') === '1';
      const skipCountdown = params.get('skipCountdown') === '1';
      if (modeParam === 'ARENA') {
        const ts = Number(params.get('teamSize') ?? 2);
        const teamSize = ([0, 1, 2, 3].includes(ts) ? ts : 2) as 0 | 1 | 2 | 3;
        const themeParam = params.get('arenaTheme') as ArenaThemeId | null;
        if (themeParam && ARENA_THEMES.some((t) => t.id === themeParam)) {
          this.arenaThemeId = themeParam;
        }
        this.arenaTeamSize = teamSize;
        logger.info('PLAYTEST', `Autostart ARENA -> ${teamSize}v${teamSize}, theme=${this.arenaThemeId}, bot=${botMode}, skipCountdown=${skipCountdown}`);
        this.startArena({ botMode, skipCountdown });
      } else {
        const trackParam = params.get('track') || TRACKS[0].id;
        const trackId = TRACKS.some((t) => t.id === trackParam) ? trackParam : TRACKS[0].id;
        const ccNum = Number(params.get('cc') || 150);
        const cc = ([50, 100, 150, 200].includes(ccNum) ? ccNum : 150) as CCClass;
        const mode: RaceMode = modeParam === 'TT' || modeParam === 'GP' || modeParam === 'SPLIT' ? modeParam : 'VS';
        const triggerPredator = params.get('triggerPredator') === '1';
        const weatherParam = (params.get('weather') || '').toLowerCase() as WeatherMode;
        const weatherOverride: WeatherMode | undefined =
          weatherParam === 'auto' || WEATHER_CYCLE_ORDER.includes(weatherParam) ? weatherParam : undefined;
        this.selectedTrackId = trackId;
        this.selectedCC = cc;
        this.pendingMode = mode;
        logger.info('PLAYTEST', `Autostart -> track=${trackId} cc=${cc} mode=${mode} bot=${botMode} skipCountdown=${skipCountdown} predator=${triggerPredator} weather=${weatherOverride ?? 'auto'}`);
        this.startRace(trackId, cc, mode, undefined, { botMode, skipCountdown, triggerPredator, weatherOverride });
      }
    } else if (params.get('join')) {
      const code = params.get('join')!.trim().toUpperCase();
      this.menuTab = 'online';
      this.ensureShowroom();
      this.showScreen('online');
      const s = this.settings.get();
      logger.info('NET', `Auto-joining room from invite link: ${code}`);
      this.mp.joinRoom(code, s.playerName, s.lastLoadout);
    } else if (params.get('tab') === 'online') {
      this.menuTab = 'online';
      this.onlineSubTab = 'join';
      this.ensureShowroom();
      this.showScreen('menu');
      this.refreshPublicRooms();
    } else if (params.get('tab') === 'settings') {
      this.menuTab = 'settings';
      this.ensureShowroom();
      this.showScreen('menu');
    } else {
      this.ensureShowroom();
      this.showScreen('menu');
    }
  }

  private syncAudioVolumes(): void {
    const s = this.settings.get();
    this.audio.setVolumes(s.masterVolume, s.musicVolume, s.sfxVolume, s.muted);
    this.applyAccessibility();
  }

  private injectColorblindFilters(): void {
    if (document.getElementById('ssgp-cb-filters')) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'ssgp-cb-filters';
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    svg.innerHTML = `
      <defs>
        <filter id="cb-deuteranopia"><feColorMatrix type="matrix" values="0.625 0.375 0 0 0 0.7 0.3 0 0 0 0 0.3 0.7 0 0 0 0 0 1 0"/></filter>
        <filter id="cb-protanopia"><feColorMatrix type="matrix" values="0.567 0.433 0 0 0 0.558 0.442 0 0 0 0 0.242 0.758 0 0 0 0 0 1 0"/></filter>
        <filter id="cb-tritanopia"><feColorMatrix type="matrix" values="0.95 0.05 0 0 0 0 0.433 0.567 0 0 0 0.475 0.525 0 0 0 0 0 1 0"/></filter>
      </defs>
    `;
    document.body.appendChild(svg);
  }

  private applyAccessibility(): void {
    const s = this.settings.get();
    const html = document.documentElement;
    html.style.setProperty('--hud-scale', String(Math.max(0.85, Math.min(1.4, s.hudScale || 1))));
    html.dataset.highContrast = s.highContrastHud ? '1' : '0';
    html.dataset.colorblind = s.colorblindMode || 'none';
  }

  private updateMusicChip(): void {
    const s = this.settings.get();
    const inPlay = this.screen === 'racing' || this.screen === 'arena';
    this.musicChip.textContent = s.muted ? '🔇 Audio Off' : '♪ Music On';
    this.musicChip.style.display = inPlay ? 'none' : 'inline-flex';
    document.body.classList.toggle('is-racing', inPlay);
  }

  private ensureShowroom(): void {
    if (!this.showroom) {
      try {
        this.showroom = new ShowroomScene(this.stageLayer);
        this.showroom.setLoadout(this.settings.get().lastLoadout);
        this.logDrawer.setContext(this.screen, this.showroom.gpuInfo);
      } catch (err) {
        logger.error('WEBGL', 'Failed to initialize ShowroomScene', err);
        this.showroom = null;
        this.logDrawer.setContext(this.screen, 'Showroom failed');
      }
    }
    this.showroom?.start();
  }

  private destroyShowroom(): void {
    if (this.showroom) {
      this.showroom.dispose();
      this.showroom = null;
    }
  }

  private teardownRace(): void {
    if (this.raceEngine) {
      this.raceEngine.dispose();
      this.raceEngine = null;
    }
    if (this.arenaEngine) {
      this.arenaEngine.dispose();
      this.arenaEngine = null;
    }
    this.hud = null;
    this.arenaHud = null;
  }

  private showScreen(name: ScreenName): void {
    this.screen = name;
    bugSnap.telemetry.screen = name;
    bugSnap.telemetry.booted = true;
    logger.info('UI', `Screen -> ${name}`);
    this.logDrawer.setContext(name, this.showroom?.gpuInfo);
    if (name !== 'racing' && name !== 'arena') {
      this.teardownRace();
      this.ensureShowroom();
      this.showroom?.setOffsetMode(name === 'garage' ? 'garage' : 'menu');
      if (name !== 'results' && name !== 'arenaResults') this.audio.playMusic('menu');
    }
    if (name === 'online' && !this.mp.lobby) {
      this.refreshPublicRooms();
    }
    this.updateMusicChip();
    this.renderScreen();
  }

  private async refreshPublicRooms(): Promise<void> {
    this.publicRoomsLoading = true;
    if (this.screen === 'online' && !this.mp.lobby) this.renderScreen();
    const rooms = await this.mp.fetchPublicRooms();
    this.publicRooms = rooms;
    this.publicRoomsLoading = false;
    if (this.screen === 'online' && !this.mp.lobby) this.renderScreen();
  }

  private renderScreen(): void {
    this.uiLayer.innerHTML = '';
    const s = this.settings.get();

    if (this.screen === 'menu') {
      const ch = getCharacter(s.lastLoadout.characterId);
      const kt = getKart(s.lastLoadout.kartId);

      const makeOnlineEl = (embedded: boolean) =>
        buildOnlineLobbyEl({
          lobby: this.mp.lobby,
          embedded,
          subTab: this.onlineSubTab,
          onSelectSubTab: (t) => {
            this.audio.playUI('click');
            this.onlineSubTab = t;
            this.renderScreen();
          },
          playerName: s.playerName,
          status: this.onlineStatus,
          isError: this.onlineError,
          isHost: this.mp.isHost,
          createPublic: this.createPublicRoom,
          draftRoomName: this.draftRoomName,
          draftDescription: this.draftDescription,
          draftMaxPlayers: this.draftMaxPlayers,
          draftGameMode: this.draftGameMode,
          draftArenaTheme: this.draftArenaTheme,
          draftArenaDuration: this.draftArenaDuration,
          draftTrackId: this.selectedTrackId,
          draftCC: this.selectedCC,
          publicRooms: this.publicRooms,
          publicRoomsLoading: this.publicRoomsLoading,
          inviteUrl: this.mp.getInviteUrl(),
          onChangePlayerName: (name) => {
            const clean = name.trim().slice(0, 18) || 'Racer';
            this.settings.update({ playerName: clean });
            if (this.mp.lobby) this.mp.updateLocalPlayer(clean, this.settings.get().lastLoadout, true);
          },
          onChangeDraft: (patch) => {
            let needRerender = false;
            if (patch.roomName !== undefined) this.draftRoomName = patch.roomName;
            if (patch.description !== undefined) this.draftDescription = patch.description;
            if (patch.maxPlayers !== undefined) this.draftMaxPlayers = patch.maxPlayers;
            if (patch.gameMode !== undefined && patch.gameMode !== this.draftGameMode) {
              this.draftGameMode = patch.gameMode;
              needRerender = true;
            }
            if (patch.arenaTheme !== undefined) this.draftArenaTheme = patch.arenaTheme;
            if (patch.arenaDuration !== undefined) this.draftArenaDuration = patch.arenaDuration;
            if (patch.trackId !== undefined) this.selectedTrackId = patch.trackId;
            if (patch.cc !== undefined) this.selectedCC = patch.cc;
            if (patch.isPublic !== undefined) this.createPublicRoom = patch.isPublic;
            if (needRerender) this.renderScreen();
          },
          onRefreshRooms: () => {
            this.audio.playUI('click');
            this.refreshPublicRooms();
          },
          onHost: (cfg) => {
            this.audio.playUI('select');
            this.draftRoomName = cfg.roomName;
            this.draftDescription = cfg.description;
            this.draftMaxPlayers = cfg.maxPlayers;
            this.draftGameMode = cfg.gameMode;
            this.draftArenaTheme = cfg.arenaTheme;
            this.draftArenaDuration = cfg.arenaDuration;
            this.selectedTrackId = cfg.trackId;
            this.selectedCC = cfg.cc;
            this.createPublicRoom = cfg.isPublic;
            const cur = this.settings.get();
            this.screen = 'online';
            this.mp.hostRoom(cur.playerName, cur.lastLoadout, {
              gameMode: cfg.gameMode,
              arenaTheme: cfg.arenaTheme,
              arenaDuration: cfg.arenaDuration,
              trackId: cfg.trackId,
              cc: cfg.cc,
              isPublic: cfg.isPublic,
              fillAI: true,
              roomName: cfg.roomName,
              description: cfg.description,
              maxPlayers: cfg.maxPlayers,
            });
          },
          onJoin: (code) => {
            this.audio.playUI('select');
            const cur = this.settings.get();
            this.screen = 'online';
            this.mp.joinRoom(code, cur.playerName, cur.lastLoadout);
          },
          onUpdateMode: (m) => this.mp.updateLobbySettings({ gameMode: m }),
          onUpdateArenaTheme: (t) => this.mp.updateLobbySettings({ arenaTheme: t }),
          onUpdateTrack: (tid) => this.mp.updateLobbySettings({ trackId: tid }),
          onUpdateCC: (cc) => this.mp.updateLobbySettings({ cc }),
          onToggleFillAI: (fillAI) => this.mp.updateLobbySettings({ fillAI }),
          onTogglePublic: (isPublic) => this.mp.updateLobbySettings({ isPublic }),
          onUpdateServerInfo: (patch) => {
            this.audio.playUI('select');
            this.mp.updateLobbySettings(patch);
          },
          onStartRace: () => {
            if (!this.mp.lobby) return;
            const cap = Math.max(2, Math.min(8, this.mp.lobby.maxPlayers || 8));
            let aiRacers: AIRacerSlot[] = [];
            if (this.mp.lobby.fillAI && this.mp.lobby.players.length < cap) {
              const count = cap - this.mp.lobby.players.length;
              const loadouts = buildAIRivalLoadouts(this.settings.get().lastLoadout, count);
              aiRacers = loadouts.map((ld, i) => ({
                id: `ai_${i}`,
                name: getCharacter(ld.characterId).name,
                loadout: ld,
              }));
            }
            this.mp.startRace(aiRacers);
          },
          onLeave: () => {
            this.mp.disconnect();
            this.menuTab = 'online';
            this.screen = 'menu';
            this.refreshPublicRooms();
            this.renderScreen();
          },
          onBack: () => {
            this.mp.disconnect();
            this.audio.playUI('back');
            this.menuTab = 'offline';
            this.showScreen('menu');
          },
        });

      const menu = buildMainMenuEl({
        activeTab: this.menuTab,
        onSelectTab: (tab) => {
          this.audio.unlock();
          this.audio.playUI('click');
          this.menuTab = tab;
          if (tab === 'online') this.refreshPublicRooms();
          this.renderScreen();
        },
        playerName: s.playerName,
        charName: ch.name,
        skinName: ch.skins[s.lastLoadout.skinIndex].name,
        kartName: kt.name,
        arenaThemeId: this.arenaThemeId,
        onCycleArenaTheme: (dir) => {
          this.audio.playUI('click');
          const idx = ARENA_THEMES.findIndex((t) => t.id === this.arenaThemeId);
          this.arenaThemeId = ARENA_THEMES[(idx + dir + ARENA_THEMES.length) % ARENA_THEMES.length].id;
          this.renderScreen();
        },
        onChangePlayerName: (name) => {
          this.settings.update({ playerName: name.trim().slice(0, 18) || 'Racer' });
        },
        careerSummary: (() => {
          const cd = this.career.get();
          const ri = getRankInfo(cd.xp);
          return { rankTitle: ri.title, badge: ri.badge, totalCoins: cd.totalCoins, trophies: this.career.getTrophyCount() };
        })(),
        onMode: (target) => {
          this.audio.unlock();
          this.audio.playUI('click');
          if (target === 'GP' || target === 'VS' || target === 'TT' || target === 'SPLIT') {
            this.pendingMode = target;
            this.showScreen('trackSelect');
          } else if (target === 'ARENA') {
            this.showScreen('arenaSetup');
          } else if (target === 'ARENA_QUICK') {
            this.startArena();
          } else if (target === 'ONLINE') {
            this.menuTab = 'online';
            this.refreshPublicRooms();
            this.renderScreen();
          } else if (target === 'GARAGE') {
            this.showScreen('garage');
          } else if (target === 'LEADERBOARD') {
            this.showScreen('leaderboard');
          } else if (target === 'SETTINGS') {
            this.menuTab = 'settings';
            this.renderScreen();
          }
        },
        onlineSubContent: this.menuTab === 'online' ? makeOnlineEl(true) : undefined,
        settingsSubContent:
          this.menuTab === 'settings'
            ? buildSettingsEl({
                settings: this.settings,
                onApply: () => {
                  this.syncAudioVolumes();
                  this.updateMusicChip();
                },
                onBack: () => {
                  this.audio.playUI('back');
                  this.syncAudioVolumes();
                  this.menuTab = 'offline';
                  this.renderScreen();
                },
              })
            : undefined,
      });
      this.uiLayer.appendChild(menu);
    } else if (this.screen === 'garage') {
      const garage = new GarageUI(s.lastLoadout, {
        onChange: (loadout) => {
          this.settings.setLoadout(loadout);
          this.showroom?.setLoadout(loadout);
        },
        onGliderPreview: (open) => {
          this.showroom?.setGliderPreview(open);
          this.showroom?.setOffsetMode('garage');
        },
        onBack: () => this.showScreen('menu'),
        onSound: (k) => this.audio.playUI(k),
      });
      this.uiLayer.appendChild(garage.el);
    } else if (this.screen === 'trackSelect') {
      const ts = buildTrackSelectEl({
        mode: this.pendingMode as 'GP' | 'VS' | 'TT' | 'SPLIT',
        selectedCupId: this.selectedCupId,
        selectedTrackId: this.selectedTrackId,
        selectedCC: this.selectedCC,
        leaderboards: this.leaderboards,
        onSelectCup: (cupId) => {
          this.audio.playUI('click');
          this.selectedCupId = cupId;
          this.selectedTrackId = getCup(cupId).tracks[0];
          this.renderScreen();
        },
        onSelectTrack: (id) => {
          this.audio.playUI('click');
          this.selectedTrackId = id;
          this.renderScreen();
        },
        onSelectCC: (cc) => {
          this.audio.playUI('click');
          this.selectedCC = cc;
          this.renderScreen();
        },
        onStart: () => {
          this.audio.playUI('select');
          if (this.pendingMode === 'GP') {
            this.gpIndex = 0;
            this.gpPoints.clear();
            this.selectedTrackId = getCup(this.selectedCupId).tracks[0];
          }
          this.startRace(this.selectedTrackId, this.selectedCC, this.pendingMode);
        },
        onBack: () => {
          this.audio.playUI('back');
          this.showScreen('menu');
        },
      });
      this.uiLayer.appendChild(ts);
    } else if (this.screen === 'leaderboard') {
      const lb = buildLeaderboardEl({
        selectedTrackId: this.lbTrackId,
        selectedCC: this.lbCC,
        leaderboards: this.leaderboards,
        career: this.career,
        onSelectTrack: (id) => {
          this.audio.playUI('click');
          this.lbTrackId = id;
          this.renderScreen();
        },
        onSelectCC: (cc) => {
          this.audio.playUI('click');
          this.lbCC = cc;
          this.renderScreen();
        },
        onRaceTrack: (id) => {
          this.audio.playUI('select');
          this.selectedTrackId = id;
          this.selectedCC = this.lbCC;
          this.pendingMode = 'VS';
          this.startRace(id, this.lbCC, 'VS');
        },
        onClearRecords: () => {
          this.audio.playUI('back');
          this.leaderboards.clearPlayerRecords();
          this.renderScreen();
        },
        onBack: () => {
          this.audio.playUI('back');
          this.showScreen('menu');
        },
      });
      this.uiLayer.appendChild(lb);
    } else if (this.screen === 'settings') {
      const st = buildSettingsEl({
        settings: this.settings,
        onApply: () => {
          this.syncAudioVolumes();
          this.updateMusicChip();
        },
        onBack: () => {
          this.audio.playUI('back');
          this.syncAudioVolumes();
          this.showScreen('menu');
        },
      });
      this.uiLayer.appendChild(st);
    } else if (this.screen === 'online') {
      const ob = buildOnlineLobbyEl({
        lobby: this.mp.lobby,
        subTab: this.onlineSubTab,
        onSelectSubTab: (t) => {
          this.audio.playUI('click');
          this.onlineSubTab = t;
          this.renderScreen();
        },
        playerName: s.playerName,
        status: this.onlineStatus,
        isError: this.onlineError,
        isHost: this.mp.isHost,
        createPublic: this.createPublicRoom,
        draftRoomName: this.draftRoomName,
        draftDescription: this.draftDescription,
        draftMaxPlayers: this.draftMaxPlayers,
        draftGameMode: this.draftGameMode,
        draftArenaTheme: this.draftArenaTheme,
        draftArenaDuration: this.draftArenaDuration,
        draftTrackId: this.selectedTrackId,
        draftCC: this.selectedCC,
        publicRooms: this.publicRooms,
        publicRoomsLoading: this.publicRoomsLoading,
        inviteUrl: this.mp.getInviteUrl(),
        onChangePlayerName: (name) => {
          const clean = name.trim().slice(0, 18) || 'Racer';
          this.settings.update({ playerName: clean });
          if (this.mp.lobby) {
            this.mp.updateLocalPlayer(clean, this.settings.get().lastLoadout, true);
          }
        },
        onChangeDraft: (patch) => {
          let rerender = false;
          if (patch.roomName !== undefined) this.draftRoomName = patch.roomName;
          if (patch.description !== undefined) this.draftDescription = patch.description;
          if (patch.maxPlayers !== undefined) this.draftMaxPlayers = patch.maxPlayers;
          if (patch.gameMode !== undefined && patch.gameMode !== this.draftGameMode) {
            this.draftGameMode = patch.gameMode;
            rerender = true;
          }
          if (patch.arenaTheme !== undefined) this.draftArenaTheme = patch.arenaTheme;
          if (patch.arenaDuration !== undefined) this.draftArenaDuration = patch.arenaDuration;
          if (patch.trackId !== undefined) this.selectedTrackId = patch.trackId;
          if (patch.cc !== undefined) this.selectedCC = patch.cc;
          if (patch.isPublic !== undefined) this.createPublicRoom = patch.isPublic;
          if (rerender) this.renderScreen();
        },
        onRefreshRooms: () => {
          this.audio.playUI('click');
          this.refreshPublicRooms();
        },
        onHost: (cfg) => {
          this.audio.playUI('select');
          this.draftRoomName = cfg.roomName;
          this.draftDescription = cfg.description;
          this.draftMaxPlayers = cfg.maxPlayers;
          this.draftGameMode = cfg.gameMode;
          this.draftArenaTheme = cfg.arenaTheme;
          this.draftArenaDuration = cfg.arenaDuration;
          this.selectedTrackId = cfg.trackId;
          this.selectedCC = cfg.cc;
          this.createPublicRoom = cfg.isPublic;
          const cur = this.settings.get();
          this.mp.hostRoom(cur.playerName, cur.lastLoadout, {
            gameMode: cfg.gameMode,
            arenaTheme: cfg.arenaTheme,
            arenaDuration: cfg.arenaDuration,
            trackId: cfg.trackId,
            cc: cfg.cc,
            isPublic: cfg.isPublic,
            fillAI: true,
            roomName: cfg.roomName,
            description: cfg.description,
            maxPlayers: cfg.maxPlayers,
          });
        },
        onJoin: (code) => {
          this.audio.playUI('select');
          const cur = this.settings.get();
          this.mp.joinRoom(code, cur.playerName, cur.lastLoadout);
        },
        onUpdateMode: (m) => this.mp.updateLobbySettings({ gameMode: m }),
        onUpdateArenaTheme: (t) => this.mp.updateLobbySettings({ arenaTheme: t }),
        onUpdateTrack: (tid) => this.mp.updateLobbySettings({ trackId: tid }),
        onUpdateCC: (cc) => this.mp.updateLobbySettings({ cc }),
        onToggleFillAI: (fillAI) => this.mp.updateLobbySettings({ fillAI }),
        onTogglePublic: (isPublic) => this.mp.updateLobbySettings({ isPublic }),
        onUpdateServerInfo: (patch) => {
          this.audio.playUI('select');
          this.mp.updateLobbySettings(patch);
        },
        onStartRace: () => {
          if (!this.mp.lobby) return;
          const cap = Math.max(2, Math.min(8, this.mp.lobby.maxPlayers || 8));
          let aiRacers: AIRacerSlot[] = [];
          if (this.mp.lobby.fillAI && this.mp.lobby.players.length < cap) {
            const count = cap - this.mp.lobby.players.length;
            const loadouts = buildAIRivalLoadouts(this.settings.get().lastLoadout, count);
            aiRacers = loadouts.map((ld, i) => ({
              id: `ai_${i}`,
              name: getCharacter(ld.characterId).name,
              loadout: ld,
            }));
          }
          this.mp.startRace(aiRacers);
        },
        onLeave: () => {
          this.mp.disconnect();
          this.refreshPublicRooms();
          this.renderScreen();
        },
        onBack: () => {
          this.mp.disconnect();
          this.audio.playUI('back');
          this.showScreen('menu');
        },
      });
      this.uiLayer.appendChild(ob);
    } else if (this.screen === 'results' && this.lastResults) {
      const isGP = this.lastResults.mode === 'GP';
      const activeCup = getCup(this.selectedCupId);
      const gpHasNext = isGP && this.gpIndex < activeCup.tracks.length - 1;
      const gpStandings = isGP
        ? Array.from(this.gpPoints.values()).sort((a, b) => b.points - a.points)
        : undefined;

      const res = buildResultsEl({
        summary: this.lastResults,
        gpHasNext,
        gpStandings,
        onNext: () => {
          this.audio.playUI('select');
          this.gpIndex += 1;
          this.selectedTrackId = activeCup.tracks[this.gpIndex];
          this.startRace(this.selectedTrackId, this.selectedCC, 'GP');
        },
        onRetry: () => {
          this.audio.playUI('select');
          if (this.lastResults?.mode === 'ONLINE') {
            this.mp.returnToLobby();
          } else {
            this.startRace(this.selectedTrackId, this.selectedCC, this.pendingMode);
          }
        },
        onMenu: () => {
          this.audio.playUI('back');
          this.showScreen('menu');
        },
      });
      this.uiLayer.appendChild(res);
    } else if (this.screen === 'arenaSetup') {
      const setup = buildArenaSetupEl({
        teamSize: this.arenaTeamSize,
        matchSeconds: this.arenaLengthSec,
        difficulty: this.arenaDifficulty,
        themeId: this.arenaThemeId,
        onSelectTheme: (id) => {
          this.audio.playUI('click');
          this.arenaThemeId = id;
          this.renderScreen();
        },
        onSelectSize: (sz) => {
          this.audio.playUI('click');
          this.arenaTeamSize = sz;
          this.renderScreen();
        },
        onSelectLength: (sec) => {
          this.audio.playUI('click');
          this.arenaLengthSec = sec;
          this.renderScreen();
        },
        onSelectDifficulty: (d) => {
          this.audio.playUI('click');
          this.arenaDifficulty = d;
          this.renderScreen();
        },
        onStart: () => {
          this.audio.playUI('select');
          this.startArena();
        },
        onBack: () => {
          this.audio.playUI('back');
          this.showScreen('menu');
        },
      });
      this.uiLayer.appendChild(setup);
    } else if (this.screen === 'arenaResults' && this.lastArenaResult) {
      const ar = buildArenaResultsEl({
        result: this.lastArenaResult,
        onRematch: () => {
          this.audio.playUI('select');
          this.startArena();
        },
        onMenu: () => {
          this.audio.playUI('back');
          this.showScreen('menu');
        },
      });
      this.uiLayer.appendChild(ar);
    }
  }

  private startArena(opts?: { botMode?: boolean; skipCountdown?: boolean }): void {
    this.destroyShowroom();
    this.teardownRace();
    this.screen = 'arena';
    this.logDrawer.setContext('arena');
    this.updateMusicChip();
    this.uiLayer.innerHTML = '';

    const s = this.settings.get();
    this.arenaHud = new ArenaHUD({
      onResume: () => this.arenaEngine?.setPaused(false),
      onRestart: () => this.startArena(opts),
      onQuit: () => this.showScreen('menu'),
      onToggleMute: () => {
        const cur = this.settings.get();
        this.settings.update({ muted: !cur.muted });
        this.syncAudioVolumes();
      },
    });
    this.uiLayer.appendChild(this.arenaHud.el);

    try {
      this.arenaEngine = new ArenaEngine(this.stageLayer, this.audio, this.settings, {
        teamSize: this.arenaTeamSize,
        matchSeconds: this.arenaLengthSec,
        difficulty: this.arenaDifficulty,
        themeId: this.arenaThemeId,
        localLoadout: s.lastLoadout,
        localName: s.playerName,
        botMode: opts?.botMode,
        skipCountdown: opts?.skipCountdown,
        onHUDUpdate: (h) => this.arenaHud?.update(h),
        onFatalError: (msg) => this.showRaceError(msg),
        onMatchEnd: (res) => {
          this.career.recordSoccerMatch({ won: res.won, goals: res.playerGoals, shots: res.playerShots });
          this.lastArenaResult = res;
          this.showScreen('arenaResults');
        },
      });
      this.arenaEngine.start();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('ARENA', 'Failed to start Turbo Strike', err);
      this.showRaceError(msg);
    }
  }

  private showRaceError(message: string): void {
    this.teardownRace();
    this.uiLayer.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'pause-modal';
    box.innerHTML = `
      <div class="card pause-card" style="max-width:460px;border-color:#ef4444">
        <div class="screen-title" style="font-size:24px;color:#fca5a5;-webkit-text-fill-color:#fca5a5">RACE ERROR</div>
        <div style="font-size:13px;color:#e2e8f0;line-height:1.5">${message}</div>
        <button class="btn btn-cyan" data-act="logs">Open Diagnostic Logs</button>
        <button class="btn btn-primary" data-act="menu">Back to Menu</button>
      </div>
    `;
    box.querySelector('[data-act="logs"]')!.addEventListener('click', () => this.logDrawer.setOpen(true));
    box.querySelector('[data-act="menu"]')!.addEventListener('click', () => this.showScreen('menu'));
    this.uiLayer.appendChild(box);
  }

  private startRace(
    trackId: string,
    cc: CCClass,
    mode: RaceMode,
    participants?: RaceParticipant[],
    opts?: { botMode?: boolean; skipCountdown?: boolean; triggerPredator?: boolean; weatherOverride?: WeatherMode }
  ): void {
    this.destroyShowroom();
    this.teardownRace();
    this.screen = 'racing';
    this.logDrawer.setContext(`racing:${trackId}`);
    this.updateMusicChip();
    this.uiLayer.innerHTML = '';

    const s = this.settings.get();
    this.hud = new HUD({
      onResume: () => this.raceEngine?.setPaused(false),
      onRestart: () => this.startRace(trackId, cc, mode, participants, opts),
      onQuit: () => {
        if (mode === 'ONLINE') this.mp.disconnect();
        this.showScreen('menu');
      },
      onToggleMute: () => {
        const cur = this.settings.get();
        this.settings.update({ muted: !cur.muted });
        this.syncAudioVolumes();
      },
    });
    this.uiLayer.appendChild(this.hud.el);

    try {
      this.raceEngine = new RaceEngine(this.stageLayer, this.audio, this.settings, this.leaderboards, {
        trackId,
        cc,
        mode,
        localLoadout: s.lastLoadout,
        localName: s.playerName,
        participants,
        isNetHost: mode === 'ONLINE' ? this.mp.isHost : false,
        botMode: opts?.botMode,
        skipCountdown: opts?.skipCountdown,
        triggerPredator: opts?.triggerPredator,
        weatherOverride: opts?.weatherOverride,
        onProfilerTick: (dtMs, info) => this.profiler.recordFrame(dtMs, info),
        onHUDUpdate: (hudState) => this.hud?.update(hudState),
        onSendNetState: mode === 'ONLINE' ? (st) => this.mp.sendRaceState(st) : undefined,
        onSendNetStates: mode === 'ONLINE' ? (list) => this.mp.sendRaceStates(list) : undefined,
        onSendNetItem: mode === 'ONLINE' ? (act) => this.mp.sendItemAction(act) : undefined,
        onSendNetFinish: mode === 'ONLINE' ? (id, t, b) => this.mp.sendFinish(id, t, b) : undefined,
        getNetHealth: mode === 'ONLINE' ? () => this.mp.getNetworkHealth() : undefined,
        onFatalError: (msg) => this.showRaceError(msg),
        onFinishRace: (summary) => {
          this.lastResults = summary;
          const localRow = summary.rows.find((rw) => rw.isLocal);
          if (localRow) {
            this.career.recordRaceFinish({
              rank: localRow.rank,
              coins: bugSnap.telemetry.coins,
              cc: summary.cc,
              mode: summary.mode,
            });
          }
          if (summary.mode === 'GP') {
            for (const row of summary.rows) {
              const pts = GP_POINTS[row.rank - 1] ?? 0;
              const prev = this.gpPoints.get(row.name) ?? { name: row.name, points: 0, isLocal: row.isLocal };
              prev.points += pts;
              this.gpPoints.set(row.name, prev);
            }
            const cup = getCup(this.selectedCupId);
            if (this.gpIndex >= cup.tracks.length - 1) {
              const sortedGp = Array.from(this.gpPoints.values()).sort((a, b) => b.points - a.points);
              const myGpRank = sortedGp.findIndex((p) => p.isLocal) + 1;
              if (myGpRank > 0) this.career.recordCupFinish({ cupId: this.selectedCupId, cc: summary.cc, rank: myGpRank });
            }
          }
          this.showScreen('results');
        },
      });
      this.raceEngine.start();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('RACE', 'Failed to start race', err);
      this.showRaceError(msg);
    }
  }

  private startOnlineArena(lobby: LobbyState): void {
    this.destroyShowroom();
    this.teardownRace();
    this.screen = 'arena';
    this.logDrawer.setContext('arena:online');
    this.updateMusicChip();
    this.uiLayer.innerHTML = '';

    const s = this.settings.get();
    const themeId = lobby.arenaTheme || this.arenaThemeId;
    const humans = lobby.players.map((p, idx) => ({
      id: p.id,
      name: p.name,
      team: (idx % 2 === 0 ? 'blue' : 'orange') as 'blue' | 'orange',
      loadout: p.loadout,
      isLocal: p.id === this.mp.localId,
      isAI: false,
      isRemote: p.id !== this.mp.localId,
    }));
    const ais = (lobby.aiRacers ?? []).map((ai, idx) => ({
      id: ai.id,
      name: ai.name,
      team: ((humans.length + idx) % 2 === 0 ? 'blue' : 'orange') as 'blue' | 'orange',
      loadout: ai.loadout,
      isLocal: false,
      isAI: this.mp.isHost,
      isRemote: !this.mp.isHost,
    }));
    const allP = [...humans, ...ais];
    const teamSz = Math.max(1, Math.min(3, Math.ceil(allP.length / 2))) as 1 | 2 | 3;

    this.arenaHud = new ArenaHUD({
      onResume: () => {},
      onRestart: () => {},
      onQuit: () => {
        this.mp.disconnect();
        this.showScreen('menu');
      },
      onToggleMute: () => {
        const cur = this.settings.get();
        this.settings.update({ muted: !cur.muted });
        this.syncAudioVolumes();
      },
    });
    this.uiLayer.appendChild(this.arenaHud.el);

    this.arenaEngine = new ArenaEngine(this.stageLayer, this.audio, this.settings, {
      teamSize: teamSz,
      matchSeconds: lobby.arenaDuration || 180,
      difficulty: 'pro',
      themeId,
      localLoadout: s.lastLoadout,
      localName: s.playerName,
      online: {
        localId: this.mp.localId,
        isHost: this.mp.isHost,
        participants: allP,
        onSendArenaState: (st) => this.mp.sendArenaState(st),
        onSendArenaCar: (c) => this.mp.sendArenaCar(c),
        onSendArenaFinish: (res) => this.mp.sendArenaFinish(res),
      },
      getNetHealth: () => this.mp.getNetworkHealth(),
      onHUDUpdate: (h) => this.arenaHud?.update(h),
      onFatalError: (msg) => this.showRaceError(msg),
      onMatchEnd: (res) => {
        if (this.mp.isHost) this.mp.sendArenaFinish(res);
        this.career.recordSoccerMatch({ won: res.won, goals: res.playerGoals, shots: res.playerShots });
        this.lastArenaResult = res;
        this.showScreen('arenaResults');
      },
    });
    this.arenaEngine.start();
  }

  private startOnlineRace(lobby: LobbyState): void {
    const humanParticipants: RaceParticipant[] = lobby.players.map((p) => ({
      id: p.id,
      name: p.name,
      isLocal: p.id === this.mp.localId,
      isAI: false,
      isRemote: p.id !== this.mp.localId,
      loadout: p.loadout,
    }));
    const aiParticipants: RaceParticipant[] = (lobby.aiRacers ?? []).map((ai) => ({
      id: ai.id,
      name: ai.name,
      isLocal: false,
      isAI: this.mp.isHost,
      isRemote: !this.mp.isHost,
      loadout: ai.loadout,
    }));
    this.selectedTrackId = lobby.trackId;
    this.selectedCC = lobby.cc;
    this.pendingMode = 'ONLINE';
    this.startRace(lobby.trackId, lobby.cc, 'ONLINE', [...humanParticipants, ...aiParticipants]);
  }
}
