import { AudioEngine } from '../audio/AudioEngine';
import { CCClass, TRACKS } from '../data/tracks';
import { getCharacter, getKart } from '../data/roster';
import { SettingsStore } from '../storage/SettingsStore';
import { LeaderboardStore } from '../storage/LeaderboardStore';
import { ShowroomScene } from '../rendering/ShowroomScene';
import { RaceEngine, RaceMode, RaceParticipant, RaceResultSummary } from '../game/RaceEngine';
import { LobbyState, MultiplayerManager } from '../net/MultiplayerManager';
import { GarageUI } from './GarageUI';
import { HUD } from './HUD';
import {
  buildLeaderboardEl,
  buildMainMenuEl,
  buildOnlineLobbyEl,
  buildResultsEl,
  buildSettingsEl,
  buildTrackSelectEl,
} from './MenusUI';

type ScreenName = 'menu' | 'trackSelect' | 'garage' | 'leaderboard' | 'settings' | 'online' | 'racing' | 'results';

const GP_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

export class AppController {
  private root: HTMLElement;
  private stageLayer: HTMLDivElement;
  private uiLayer: HTMLDivElement;
  private musicChip: HTMLButtonElement;

  private audio = new AudioEngine();
  private settings = new SettingsStore();
  private leaderboards = new LeaderboardStore();
  private showroom: ShowroomScene | null = null;
  private raceEngine: RaceEngine | null = null;
  private hud: HUD | null = null;
  private mp: MultiplayerManager;

  private screen: ScreenName = 'menu';
  private pendingMode: RaceMode = 'VS';
  private selectedTrackId = TRACKS[0].id;
  private selectedCC: CCClass = 150;
  private lbTrackId = TRACKS[0].id;
  private lbCC: CCClass = 150;

  private gpIndex = 0;
  private gpPoints = new Map<string, { name: string; points: number; isLocal: boolean }>();
  private lastResults: RaceResultSummary | null = null;
  private onlineStatus = 'Create a room or enter a friend’s code to race online!';
  private onlineError = false;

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

    this.root.appendChild(this.stageLayer);
    this.root.appendChild(this.uiLayer);
    this.root.appendChild(this.musicChip);

    this.mp = new MultiplayerManager({
      onLobbyChange: () => {
        if (this.screen === 'online') this.renderScreen();
      },
      onStatus: (msg, isError = false) => {
        this.onlineStatus = msg;
        this.onlineError = isError;
        if (this.screen === 'online') this.renderScreen();
      },
      onRaceStart: (lobby) => this.startOnlineRace(lobby),
      onRemoteState: (st) => this.raceEngine?.applyRemoteState(st),
      onRemoteItem: (a) => this.raceEngine?.applyRemoteItemAction(a),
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
    this.updateMusicChip();
    this.ensureShowroom();
    this.showScreen('menu');
  }

  private syncAudioVolumes(): void {
    const s = this.settings.get();
    this.audio.setVolumes(s.masterVolume, s.musicVolume, s.sfxVolume, s.muted);
  }

  private updateMusicChip(): void {
    const s = this.settings.get();
    this.musicChip.textContent = s.muted ? '🔇 Audio Off' : '♪ Music On';
    this.musicChip.style.display = this.screen === 'racing' ? 'none' : 'inline-flex';
  }

  private ensureShowroom(): void {
    if (!this.showroom) {
      this.showroom = new ShowroomScene(this.stageLayer);
      this.showroom.setLoadout(this.settings.get().lastLoadout);
    }
    this.showroom.start();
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
    this.hud = null;
  }

  private showScreen(name: ScreenName): void {
    this.screen = name;
    if (name !== 'racing') {
      this.teardownRace();
      this.ensureShowroom();
      this.showroom?.setOffsetMode(name === 'garage' ? 'garage' : 'menu');
      if (name !== 'results') this.audio.playMusic('menu');
    }
    this.updateMusicChip();
    this.renderScreen();
  }

  private renderScreen(): void {
    this.uiLayer.innerHTML = '';
    const s = this.settings.get();

    if (this.screen === 'menu') {
      const ch = getCharacter(s.lastLoadout.characterId);
      const kt = getKart(s.lastLoadout.kartId);
      const menu = buildMainMenuEl({
        playerName: s.playerName,
        charName: ch.name,
        skinName: ch.skins[s.lastLoadout.skinIndex].name,
        kartName: kt.name,
        onMode: (target) => {
          this.audio.unlock();
          this.audio.playUI('click');
          if (target === 'GP' || target === 'VS' || target === 'TT') {
            this.pendingMode = target;
            this.showScreen('trackSelect');
          } else if (target === 'ONLINE') {
            this.showScreen('online');
          } else if (target === 'GARAGE') {
            this.showScreen('garage');
          } else if (target === 'LEADERBOARD') {
            this.showScreen('leaderboard');
          } else if (target === 'SETTINGS') {
            this.showScreen('settings');
          }
        },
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
        mode: this.pendingMode as 'GP' | 'VS' | 'TT',
        selectedTrackId: this.selectedTrackId,
        selectedCC: this.selectedCC,
        leaderboards: this.leaderboards,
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
            this.selectedTrackId = TRACKS[0].id;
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
        status: this.onlineStatus,
        isError: this.onlineError,
        isHost: this.mp.isHost,
        onHost: () => {
          this.audio.playUI('select');
          this.mp.hostRoom(s.playerName, s.lastLoadout, this.selectedTrackId, this.selectedCC);
        },
        onJoin: (code) => {
          this.audio.playUI('select');
          this.mp.joinRoom(code, s.playerName, s.lastLoadout);
        },
        onUpdateTrack: (tid) => this.mp.updateLobbySettings({ trackId: tid }),
        onUpdateCC: (cc) => this.mp.updateLobbySettings({ cc }),
        onToggleFillAI: (fillAI) => this.mp.updateLobbySettings({ fillAI }),
        onStartRace: () => this.mp.startRace(),
        onLeave: () => {
          this.mp.disconnect();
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
      const gpHasNext = isGP && this.gpIndex < TRACKS.length - 1;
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
          this.selectedTrackId = TRACKS[this.gpIndex].id;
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
    }
  }

  private startRace(trackId: string, cc: CCClass, mode: RaceMode, participants?: RaceParticipant[]): void {
    this.destroyShowroom();
    this.teardownRace();
    this.screen = 'racing';
    this.updateMusicChip();
    this.uiLayer.innerHTML = '';

    const s = this.settings.get();
    this.hud = new HUD({
      onResume: () => this.raceEngine?.setPaused(false),
      onRestart: () => this.startRace(trackId, cc, mode, participants),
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

    this.raceEngine = new RaceEngine(this.stageLayer, this.audio, this.settings, this.leaderboards, {
      trackId,
      cc,
      mode,
      localLoadout: s.lastLoadout,
      localName: s.playerName,
      participants,
      onHUDUpdate: (hudState) => this.hud?.update(hudState),
      onSendNetState: mode === 'ONLINE' ? (st) => this.mp.sendRaceState(st) : undefined,
      onSendNetItem: mode === 'ONLINE' ? (act) => this.mp.sendItemAction(act) : undefined,
      onFinishRace: (summary) => {
        this.lastResults = summary;
        if (summary.mode === 'GP') {
          for (const row of summary.rows) {
            const pts = GP_POINTS[row.rank - 1] ?? 0;
            const prev = this.gpPoints.get(row.name) ?? { name: row.name, points: 0, isLocal: row.isLocal };
            prev.points += pts;
            this.gpPoints.set(row.name, prev);
          }
        }
        this.showScreen('results');
      },
    });
    this.raceEngine.start();
  }

  private startOnlineRace(lobby: LobbyState): void {
    const participants: RaceParticipant[] = lobby.players.map((p) => ({
      id: p.id,
      name: p.name,
      isLocal: p.id === this.mp.localId,
      isAI: false,
      isRemote: p.id !== this.mp.localId,
      loadout: p.loadout,
    }));
    this.selectedTrackId = lobby.trackId;
    this.selectedCC = lobby.cc;
    this.pendingMode = 'ONLINE';
    this.startRace(lobby.trackId, lobby.cc, 'ONLINE', participants);
  }
}
