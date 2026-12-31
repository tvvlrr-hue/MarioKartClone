import * as THREE from 'three';
import { CCClass, TrackDef, getTrack } from '../data/tracks';
import { Loadout, buildAIRivalLoadouts, getCharacter } from '../data/roster';
import { AudioEngine } from '../audio/AudioEngine';
import { logger } from '../debug/Logger';
import { bugSnap } from '../debug/BugSnap';
import { SettingsStore } from '../storage/SettingsStore';
import { GhostRecording, GhostSample, LeaderboardStore } from '../storage/LeaderboardStore';
import { TrackSpline } from './TrackSpline';
import { BuiltTrack, buildTrackScene } from '../rendering/TrackBuilder';
import { BuiltKart, buildKartMesh } from '../rendering/KartBuilder';
import { ParticleSystem } from '../rendering/ParticleSystem';
import { SkidMarkSystem } from '../rendering/SkidMarkSystem';
import type { NetHealth } from '../net/MultiplayerManager';
import { WEATHER_CYCLE_ORDER, WeatherMode, WeatherSystem } from '../rendering/WeatherSystem';
import { createSafeWebGLRenderer } from '../rendering/WebGLUtils';
import { applyProceduralEnvironment } from '../rendering/MaterialLibrary';
import { PostFXPipeline } from '../rendering/PostFX';
import type { ProfilerSampleInfo } from '../ui/ProfilerOverlay';
import { InputManager } from './InputManager';
import {
  RacerState,
  applyRocketStart,
  createRacerState,
  normalizeAngle,
  stepRacerPhysics,
  triggerBoost,
} from './KartPhysics';
import { AIController } from './AIController';
import { ItemNetworkAction, ItemSystem } from './ItemSystem';
import { ITEMS, ItemId } from '../data/items';
import { EventBus } from './EventBus';

export type RaceMode = 'GP' | 'VS' | 'TT' | 'ONLINE' | 'SPLIT';

export interface RaceParticipant {
  id: string;
  name: string;
  isLocal: boolean;
  isAI: boolean;
  isRemote: boolean;
  loadout: Loadout;
}

export interface RaceConfig {
  trackId: string;
  cc: CCClass;
  mode: RaceMode;
  localLoadout: Loadout;
  localName: string;
  participants?: RaceParticipant[];
  isNetHost?: boolean;
  onFinishRace: (results: RaceResultSummary) => void;
  onPauseToggle?: (paused: boolean) => void;
  onHUDUpdate?: (hud: HUDState) => void;
  onSendNetState?: (state: NetRacerState) => void;
  onSendNetStates?: (states: NetRacerState[]) => void;
  onSendNetItem?: (action: ItemNetworkAction) => void;
  onSendNetFinish?: (id: string, timeMs: number, bestLapMs: number) => void;
  onFatalError?: (message: string) => void;
  onProfilerTick?: (dtMs: number, info: ProfilerSampleInfo) => void;
  getNetHealth?: () => NetHealth;
  botMode?: boolean;
  skipCountdown?: boolean;
  triggerPredator?: boolean;
  weatherOverride?: WeatherMode;
}

export interface NetRacerState {
  id: string;
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  speed: number; steer: number; driftTier: number;
  gliding: boolean; star: boolean; shrunk: boolean; spinout: boolean;
  lap: number; s: number; coins: number;
  finished?: boolean;
  finishTimeMs?: number;
  bestLapMs?: number;
  totalProgress?: number;
}

export interface CanonicalFinishRow {
  id: string;
  name: string;
  loadout: Loadout;
  rank: number;
  timeMs: number;
  bestLapMs: number;
  isRemote?: boolean;
  isAI?: boolean;
  dnf?: boolean;
}

export interface RacerFinishRow {
  id: string;
  name: string;
  loadout: Loadout;
  rank: number;
  timeMs: number;
  bestLapMs: number;
  isLocal: boolean;
  isRemote: boolean;
  isAI: boolean;
  lapTimesMs: number[];
  dnf?: boolean;
}

export interface RaceResultSummary {
  trackId: string;
  cc: CCClass;
  mode: RaceMode;
  rows: RacerFinishRow[];
  isNewBest: boolean;
  leaderboardRank: number;
}

export interface PredatorTargetBox {
  xPct: number;
  yPct: number;
  name: string;
}

export interface PredatorHUDState {
  active: boolean;
  altitudeM: number;
  afterburner: boolean;
  targets: PredatorTargetBox[];
}

export interface HUDState {
  track: TrackDef;
  spline: TrackSpline;
  racers: RacerState[];
  local: RacerState;
  local2?: RacerState;
  splitScreen?: boolean;
  speedKmh2?: number;
  mirrorEnabled?: boolean;
  raceTimeMs: number;
  countdownLabel: string;
  bannerText: string;
  bannerColor: string;
  bannerCompact?: boolean;
  speedKmh: number;
  boosting: boolean;
  incomingShell: boolean;
  inkAlpha: number;
  lightningFlash: number;
  paused: boolean;
  muted: boolean;
  showMinimap: boolean;
  showSpeedometer: boolean;
  predator: PredatorHUDState | null;
  tipText: string;
  photoMode?: boolean;
  reduceFlashes?: boolean;
  inputDevice?: 'keyboard' | 'gamepad';
  netHealth?: NetHealth;
}

export class RaceEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private camera2: THREE.PerspectiveCamera | null = null;
  private mirrorCam: THREE.PerspectiveCamera | null = null;
  private mirrorEnabled = false;
  public readonly events = new EventBus();
  private hitStopTimer = 0;
  private prevLocalRank = 1;
  private cam2Pos = new THREE.Vector3();
  private cam2Look = new THREE.Vector3();
  private cam2Initialized = false;
  private sun: THREE.DirectionalLight;
  private sunOffset = new THREE.Vector3(75, 115, 55);
  private postFx: PostFXPipeline | null = null;
  private spline: TrackSpline;
  private builtTrack: BuiltTrack;
  private particles: ParticleSystem;
  private skidMarks: SkidMarkSystem;
  private skidPrev = new Map<string, { left: THREE.Vector3; right: THREE.Vector3; valid: boolean }>();
  private weather: WeatherSystem | null = null;
  private weatherCycleIdx = -1;
  private roadMaterials: THREE.MeshStandardMaterial[] = [];
  private baseRoadRoughness = new Map<THREE.MeshStandardMaterial, number>();
  private itemSystem: ItemSystem;
  private input: InputManager;
  private ai = new AIController();
  private audio: AudioEngine;
  private settings: SettingsStore;
  private leaderboards: LeaderboardStore;
  private config: RaceConfig;

  private racers: RacerState[] = [];
  private kartMeshes = new Map<string, BuiltKart>();
  private ghostMesh: BuiltKart | null = null;
  private ghostPlayback: GhostRecording | null = null;
  private ghostRecordSamples: GhostSample[] = [];
  private lastGhostRecordMs = 0;

  private running = false;
  private paused = false;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedClock = 0;
  private raceTimeMs = 0;

  // Countdown state: 3.4s -> 0s
  private countdownTimer = 3.4;
  private lastCountdownStage = 4;
  private bannerText = '';
  private bannerColor = '#facc15';
  private bannerTimer = 0;
  private bannerCompact = false;
  private lightningFlash = 0;
  private finishHoldTimer = 0;
  private finishWaitElapsed = 0;
  private finishCountdownEndsAt: number | null = null;
  private canonicalResultsReceived = false;
  private resultsEmitted = false;
  private lastNetSendMs = 0;
  private remoteNetMeta = new Map<string, { finished?: boolean; finishTimeMs?: number; bestLapMs?: number; totalProgress?: number }>();

  // Fixed-timestep accumulator (60Hz physics — zero variable-dt tunneling!)
  private static readonly FIXED_DT = 1 / 60;
  private simAccumulator = 0;
  private botMode = false;

  // Multi-layer camera rig state
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camInitialized = false;
  private camTrauma = 0;
  private camLagDist = 0;
  private camDriftSwing = 0;
  private opticsChromatic = 0;
  private opticsVignette = 0.12;

  // Canonical F3 Freecam / F9 Photo Mode / F10 Single-Step state
  private freecamActive = false;
  private freecamPos = new THREE.Vector3();
  private freecamYaw = 0;
  private freecamPitch = -0.18;
  private debugGizmoMode = 0; // 0 Off, 1 Spline & Checkpoints, 2 Racer Bounds
  private debugGizmoGroup: THREE.Group | null = null;
  private renderViewMode = 0; // 0 Lit, 1 Wireframe, 2 World Normals
  private normalOverrideMat: THREE.MeshNormalMaterial | null = null;
  private wireOverrideMat: THREE.MeshBasicMaterial | null = null;
  private photoModeActive = false;
  private stepPaused = false;
  private stepOneTick = false;
  private toolKeys = new Set<string>();

  // First-60-seconds smart micro-prompt queue
  private shownTips = new Set<string>();
  private activeTipText = '';
  private activeTipTimer = 0;

  // MW2-style Controllable Predator Missile state!
  private predator: {
    active: boolean;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    mesh: THREE.Group;
    age: number;
    holdAfterBlast: number;
    exploded: boolean;
    afterburner: boolean;
  } | null = null;

  constructor(
    container: HTMLElement,
    audio: AudioEngine,
    settings: SettingsStore,
    leaderboards: LeaderboardStore,
    config: RaceConfig
  ) {
    this.container = container;
    this.audio = audio;
    this.settings = settings;
    this.leaderboards = leaderboards;
    this.config = config;

    const s = settings.get();
    const trackDef = getTrack(config.trackId);
    logger.info('RACE', `Starting ${config.mode} on ${trackDef.name} (${config.cc}cc)`);

    const glRes = createSafeWebGLRenderer({
      antialias: s.graphicsQuality !== 'low',
      alpha: false,
      label: `Race:${trackDef.id}`,
    });
    if (!glRes.renderer) {
      const msg = glRes.error ?? 'WebGL context could not be created for race view.';
      this.config.onFatalError?.(msg);
      throw new Error(msg);
    }
    this.renderer = glRes.renderer;
    const isUltra = s.graphicsQuality === 'ultra_fps';
    this.renderer.setPixelRatio(
      isUltra || s.graphicsQuality === 'low' ? 1 : s.graphicsQuality === 'medium' ? Math.min(1.5, window.devicePixelRatio || 1) : Math.min(2, window.devicePixelRatio || 1)
    );
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !isUltra && s.shadows && s.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(trackDef.fogColor, trackDef.fogDensity);
    applyProceduralEnvironment(this.renderer, this.scene, trackDef.theme);

    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      1400
    );
    if (config.mode === 'SPLIT') {
      const sw = container.clientWidth || window.innerWidth;
      const sh = Math.max(1, (container.clientHeight || window.innerHeight) * 0.5);
      this.camera.aspect = sw / sh;
      this.camera.updateProjectionMatrix();
      this.camera2 = new THREE.PerspectiveCamera(62, sw / sh, 0.2, 1400);
    }
    this.mirrorCam = new THREE.PerspectiveCamera(68, 2.8, 0.2, 420);

    // Bespoke per-biome lighting for all 8 tracks (vibrant daylight, moonlit, underwater, lava & cosmic!)
    const lightCfg: Record<string, { hemiSky: number; hemiGround: number; hemiInt: number; sunColor: number; sunInt: number; exposure: number; bloom: number }> = {
      sunburst:   { hemiSky: 0xe0f2fe, hemiGround: 0x4ade80, hemiInt: 1.35, sunColor: 0xfff8e7, sunInt: 2.35, exposure: 1.12, bloom: 0.24 },
      farm:       { hemiSky: 0xfef3c7, hemiGround: 0x65a30d, hemiInt: 1.35, sunColor: 0xfff1c1, sunInt: 2.45, exposure: 1.12, bloom: 0.22 },
      underwater: { hemiSky: 0x38bdf8, hemiGround: 0x0e7490, hemiInt: 1.35, sunColor: 0xa5f3fc, sunInt: 1.9,  exposure: 1.14, bloom: 0.30 },
      snow:       { hemiSky: 0xf0f9ff, hemiGround: 0x94a3b8, hemiInt: 1.4,  sunColor: 0xffffff, sunInt: 2.15, exposure: 1.06, bloom: 0.20 },
      haunted:    { hemiSky: 0xc084fc, hemiGround: 0x1e1b4b, hemiInt: 1.0,  sunColor: 0xe9d5ff, sunInt: 1.55, exposure: 1.16, bloom: 0.38 },
      neon:       { hemiSky: 0x818cf8, hemiGround: 0x1e1b4b, hemiInt: 1.05, sunColor: 0x38bdf8, sunInt: 1.45, exposure: 1.16, bloom: 0.42 },
      magma:      { hemiSky: 0xfb923c, hemiGround: 0x451a03, hemiInt: 1.15, sunColor: 0xffedd5, sunInt: 1.95, exposure: 1.14, bloom: 0.40 },
      rainbow:    { hemiSky: 0xc4b5fd, hemiGround: 0x312e81, hemiInt: 1.2,  sunColor: 0xfde68a, sunInt: 1.75, exposure: 1.10, bloom: 0.36 },
    };
    const lc = lightCfg[trackDef.theme] ?? lightCfg.sunburst;
    this.renderer.toneMappingExposure = lc.exposure;
    this.scene.add(new THREE.HemisphereLight(lc.hemiSky, lc.hemiGround, lc.hemiInt));

    const sun = new THREE.DirectionalLight(lc.sunColor, lc.sunInt);
    sun.position.copy(this.sunOffset);
    if (this.renderer.shadowMap.enabled) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 15;
      sun.shadow.camera.far = 320;
      const d = 72;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.04;
    }
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;

    // Selective HDR Bloom PostFX (enabled on Medium/High in single-player; direct dual viewport in SPLIT/Ultra FPS!)
    this.postFx =
      config.mode !== 'SPLIT' && s.graphicsQuality !== 'ultra_fps'
        ? new PostFXPipeline(this.renderer, this.scene, this.camera, {
            enabled: s.graphicsQuality !== 'low',
            bloomStrength: lc.bloom,
            bloomRadius: 0.5,
            bloomThreshold: 0.88,
          })
        : null;

    this.spline = new TrackSpline(trackDef);
    this.builtTrack = buildTrackScene(this.spline);
    this.scene.add(this.builtTrack.group);

    this.particles = new ParticleSystem(320);
    this.particles.setEnabled(s.particles);
    this.scene.add(this.particles.mesh);

    this.skidMarks = new SkidMarkSystem(700);
    this.skidMarks.setEnabled(s.particles);
    this.scene.add(this.skidMarks.mesh);

    // Collect road materials for dynamic wetness roughness modulation
    this.builtTrack.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        if (obj.material.roughness <= 0.85 && obj.geometry instanceof THREE.BufferGeometry && obj.geometry.attributes.uv) {
          if (obj.name.toLowerCase().includes('road') || (!obj.name && obj.receiveShadow)) {
            this.roadMaterials.push(obj.material);
            this.baseRoadRoughness.set(obj.material, obj.material.roughness);
          }
        }
      }
    });

    if (s.weatherEffects && s.graphicsQuality !== 'low' && s.graphicsQuality !== 'ultra_fps') {
      const initialWeather: WeatherMode = config.weatherOverride ?? 'auto';
      this.weather = new WeatherSystem(trackDef.theme, s.graphicsQuality, initialWeather);
      this.scene.add(this.weather.group);
      this.weatherCycleIdx = WEATHER_CYCLE_ORDER.indexOf(this.weather.mode);
      this.applyRoadWetness(this.weather.getWetness());
    }

    this.itemSystem = new ItemSystem(this.spline, this.particles, {
      onCoin: () => this.audio.playCoin(),
      onItemBox: () => {},
      onRouletteTick: () => this.audio.playItemTick(),
      onRouletteLock: () => this.audio.playItemLock(),
      onShellFire: () => this.audio.playShellFire(),
      onBounce: () => this.audio.playBounce(),
      onHit: (r, kind) => {
        this.events.emit('OnKartHit', { racerId: r.id, kind, isLocal: r.isLocal });
        if (r.isLocal) {
          this.audio.playHit();
          const k = String(kind ?? '').toLowerCase();
          this.hitStopTimer = k.includes('bomb') || k.includes('blue') || k.includes('light') ? 0.085 : 0.065;
          this.camTrauma = Math.min(1, this.camTrauma + 0.65);
          this.input.pulseHaptics(0.85, 220, r.localPlayerIndex ?? 0);
        }
      },
      onShieldBlock: (r) => {
        this.events.emit('OnShieldBlock', { racerId: r.id, isLocal: r.isLocal });
        if (r.isLocal) {
          this.audio.playBounce();
          this.showBanner('BLOCKED!', '#38bdf8', 0.9);
          this.input.pulseHaptics(0.45, 90, r.localPlayerIndex ?? 0);
        }
      },
      onBulletBill: (r) => {
        this.events.emit('OnBulletBill', { racerId: r.id, isLocal: r.isLocal });
        if (r.isLocal) {
          this.audio.playBoost('rocket');
          this.showBanner('BULLET BILL!', '#ff6b00', 1.4);
          this.camTrauma = Math.min(1, this.camTrauma + 0.55);
        }
      },
      onExplosion: (pos) => {
        this.audio.playExplosion();
        const local = this.racers.find((r) => r.isLocal);
        if (local && local.pos.distanceTo(pos) < 55) {
          this.camTrauma = Math.min(1, this.camTrauma + 0.85);
          this.input.pulseHaptics(1.0, 280);
        }
      },
      onLightning: () => {
        this.lightningFlash = 1.0;
        this.camTrauma = Math.min(1, this.camTrauma + 0.7);
        this.input.pulseHaptics(0.9, 250);
        this.audio.playLightning();
      },
      onInk: () => this.audio.playInk(),
      onBoost: (r) => {
        this.audio.playBoost('mushroom');
        if (r.isLocal) {
          this.camTrauma = Math.min(1, this.camTrauma + 0.28);
          this.input.pulseHaptics(0.45, 110);
          bugSnap.telemetry.boostsTriggered += 1;
        }
      },
      onLaunchPredator: () => this.launchPredatorMissile(),
      onRemoteItemAction: (a) => this.config.onSendNetItem?.(a),
    });
    this.itemSystem.broadcastAI = Boolean(config.mode === 'ONLINE' && config.isNetHost);
    this.scene.add(this.itemSystem.group);

    this.input = new InputManager(settings);
    this.setupRacers();

    // Load Time Trial ghost if available
    if (config.mode === 'TT') {
      const savedGhost = leaderboards.getGhost(config.trackId, config.cc);
      if (savedGhost && savedGhost.samples.length > 2) {
        this.ghostPlayback = savedGhost;
        const gm = buildKartMesh(savedGhost.loadout);
        gm.root.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
            obj.material = obj.material.clone();
            obj.material.transparent = true;
            obj.material.opacity = 0.42;
            obj.material.emissive.setHex(0x38bdf8);
            obj.material.emissiveIntensity = 0.35;
          }
        });
        this.ghostMesh = gm;
        this.scene.add(gm.root);
      }
    }

    this.botMode = Boolean(config.botMode);
    if (config.skipCountdown) {
      this.countdownTimer = 0;
      this.lastCountdownStage = 0;
      this.builtTrack.setStartLightState('go');
    }
    if (config.triggerPredator) {
      this.launchPredatorMissile();
    }
    bugSnap.resetRaceMetrics(config.trackId, config.mode, config.cc, this.botMode);
    bugSnap.setStateProvider(() => ({
      screen: `racing:${config.trackId}`,
      trackId: config.trackId,
      mode: config.mode,
      cc: config.cc,
      botMode: this.botMode,
      canvas: this.renderer.domElement,
    }));

    window.addEventListener('resize', this.onResize);
    this.audio.playMusic(trackDef.musicThemeId, false);
    this.audio.startEngine();
    logger.info('RACE', `Track built (${this.spline.sampleCount} spline samples, ${this.racers.length} racers, bot=${this.botMode}, skipCountdown=${Boolean(config.skipCountdown)})`);
  }

  private setupRacers(): void {
    let list: RaceParticipant[];
    if (this.config.participants && this.config.participants.length > 0) {
      list = this.config.participants;
    } else if (this.config.mode === 'TT') {
      list = [
        {
          id: 'local',
          name: this.config.localName,
          isLocal: true,
          isAI: false,
          isRemote: false,
          loadout: this.config.localLoadout,
        },
      ];
    } else if (this.config.mode === 'SPLIT') {
      const aiLoadouts = buildAIRivalLoadouts(this.config.localLoadout, 7);
      const p2Loadout = aiLoadouts[0];
      list = aiLoadouts.slice(1).map((ld, i) => ({
        id: `ai_${i}`,
        name: getCharacter(ld.characterId).name,
        isLocal: false,
        isAI: true,
        isRemote: false,
        loadout: ld,
      }));
      list.splice(4, 0, {
        id: 'local',
        name: `${this.config.localName} (P1)`,
        isLocal: true,
        isAI: false,
        isRemote: false,
        loadout: this.config.localLoadout,
      });
      list.splice(5, 0, {
        id: 'local2',
        name: `${getCharacter(p2Loadout.characterId).name} (P2)`,
        isLocal: true,
        isAI: false,
        isRemote: false,
        loadout: p2Loadout,
      });
    } else {
      const aiLoadouts = buildAIRivalLoadouts(this.config.localLoadout, 7);
      list = aiLoadouts.map((ld, i) => ({
        id: `ai_${i}`,
        name: getCharacter(ld.characterId).name,
        isLocal: false,
        isAI: true,
        isRemote: false,
        loadout: ld,
      }));
      // Start player in 6th slot or 4th slot? Classic arcade fun: 6th on grid!
      list.splice(5, 0, {
        id: 'local',
        name: this.config.localName,
        isLocal: true,
        isAI: false,
        isRemote: false,
        loadout: this.config.localLoadout,
      });
    }

    list.forEach((p, slot) => {
      const r = createRacerState({
        id: p.id,
        name: p.name,
        isLocal: p.isLocal,
        isAI: p.isAI,
        isRemote: p.isRemote,
        loadout: p.loadout,
        gridSlot: slot,
        spline: this.spline,
      });
      if (p.id === 'local') r.localPlayerIndex = 0;
      else if (p.id === 'local2') r.localPlayerIndex = 1;
      if (this.config.mode === 'TT' && r.isLocal) {
        r.heldItem = 'triple_mushroom';
        r.itemCharges = 3;
      }
      this.racers.push(r);

      const km = buildKartMesh(p.loadout);
      km.root.position.copy(r.pos);
      km.root.rotation.y = r.yaw;
      this.scene.add(km.root);
      this.kartMeshes.set(r.id, km);
    });
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    window.addEventListener('keydown', this.onToolKeyDown);
    window.addEventListener('keyup', this.onToolKeyUp);
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private onToolKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    this.toolKeys.add(e.code);

    if (e.code === 'F3') {
      e.preventDefault();
      this.freecamActive = !this.freecamActive;
      if (this.freecamActive) {
        this.freecamPos.copy(this.camera.position);
        const dir = new THREE.Vector3();
        this.camera.getWorldDirection(dir);
        this.freecamYaw = Math.atan2(dir.x, dir.z);
        this.freecamPitch = Math.asin(Math.max(-0.98, Math.min(0.98, dir.y)));
        this.showBanner('📷 FREECAM (F3 to exit)', '#38bdf8', 2.0);
        this.bannerCompact = true;
      } else {
        this.bannerText = '';
        this.bannerCompact = false;
      }
    } else if (e.code === 'F9') {
      e.preventDefault();
      this.photoModeActive = !this.photoModeActive;
      document.body.classList.toggle('photo-mode', this.photoModeActive);
      if (this.photoModeActive) {
        this.audio.updateEngine(0, false, false, true);
      }
    } else if (e.code === 'Enter' && this.photoModeActive) {
      e.preventDefault();
      this.saveCleanPhoto();
    } else if (e.code === 'F10') {
      e.preventDefault();
      if (e.shiftKey && this.stepPaused) {
        this.stepOneTick = true;
      } else {
        this.stepPaused = !this.stepPaused;
        this.showBanner(this.stepPaused ? '⏸ SIM PAUSED (F10: resume · .: step)' : '▶ SIM RESUMED', '#ffd13b', 1.4);
        this.bannerCompact = true;
      }
    } else if (e.code === 'F4' && this.freecamActive) {
      e.preventDefault();
      const local = this.racers.find((r) => r.isLocal);
      if (local) {
        const proj = this.spline.projectPoint(this.freecamPos, local.sampleIdx);
        local.pos.copy(proj.center).addScaledVector(proj.up, 0.4);
        local.yaw = Math.atan2(proj.forward.x, proj.forward.z);
        local.velY = 0;
        local.speed = 0;
        local.sampleIdx = proj.sampleIdx;
        local.s = proj.s;
        local.lastProjection = proj;
        this.freecamActive = false;
        this.showBanner('📍 TELEPORTED TO CROSSHAIR', '#22c55e', 1.6);
        this.bannerCompact = true;
      }
    } else if (e.code === 'F6') {
      e.preventDefault();
      this.cycleDebugGizmos();
    } else if (e.code === 'F7') {
      e.preventDefault();
      this.cycleRenderView();
    } else if (e.code === 'Period' && this.stepPaused && this.config.mode !== 'SPLIT') {
      e.preventDefault();
      this.stepOneTick = true;
    }
  };

  private onToolKeyUp = (e: KeyboardEvent) => {
    this.toolKeys.delete(e.code);
  };

  private cycleDebugGizmos(): void {
    this.debugGizmoMode = (this.debugGizmoMode + 1) % 3;
    if (this.debugGizmoGroup) {
      this.scene.remove(this.debugGizmoGroup);
      this.debugGizmoGroup = null;
    }
    if (this.debugGizmoMode === 1) {
      const g = new THREE.Group();
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 120; i++) {
        pts.push(this.spline.sampleAtS(i / 120).pos.clone().add(new THREE.Vector3(0, 1.2, 0)));
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x00f5ff })));
      for (let cp = 0; cp < 4; cp++) {
        const sm = this.spline.sampleAtS(cp * 0.25);
        const gate = new THREE.Mesh(
          new THREE.BoxGeometry(22, 6, 0.8),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, wireframe: true })
        );
        gate.position.copy(sm.pos).add(new THREE.Vector3(0, 3, 0));
        gate.rotation.y = Math.atan2(sm.forward.x, sm.forward.z);
        g.add(gate);
      }
      this.debugGizmoGroup = g;
      this.scene.add(g);
      this.showBanner('GIZMOS: SPLINE & CHECKPOINTS (F6)', '#38bdf8', 1.6);
      this.bannerCompact = true;
    } else if (this.debugGizmoMode === 2) {
      const g = new THREE.Group();
      const bMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, wireframe: true });
      for (const r of this.racers) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 4.4), bMat);
        box.position.copy(r.pos).add(new THREE.Vector3(0, 1.1, 0));
        box.rotation.y = r.yaw;
        g.add(box);
      }
      this.debugGizmoGroup = g;
      this.scene.add(g);
      this.showBanner('GIZMOS: RACER BOUNDS (F6)', '#22c55e', 1.6);
      this.bannerCompact = true;
    } else {
      this.showBanner('GIZMOS: OFF (F6)', '#94a3b8', 1.2);
      this.bannerCompact = true;
    }
  }

  private cycleRenderView(): void {
    this.renderViewMode = (this.renderViewMode + 1) % 3;
    if (this.renderViewMode === 1) {
      if (!this.wireOverrideMat) this.wireOverrideMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true });
      this.scene.overrideMaterial = this.wireOverrideMat;
      this.showBanner('VIEW: WIREFRAME (F7)', '#38bdf8', 1.6);
      this.bannerCompact = true;
    } else if (this.renderViewMode === 2) {
      if (!this.normalOverrideMat) this.normalOverrideMat = new THREE.MeshNormalMaterial();
      this.scene.overrideMaterial = this.normalOverrideMat;
      this.showBanner('VIEW: WORLD NORMALS (F7)', '#c084fc', 1.6);
      this.bannerCompact = true;
    } else {
      this.scene.overrideMaterial = null;
      this.showBanner('VIEW: LIT PBR (F7)', '#22c55e', 1.2);
      this.bannerCompact = true;
    }
  }

  private saveCleanPhoto(): void {
    try {
      const dataUrl = this.renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15).replace('T', '-');
      a.href = dataUrl;
      a.download = `shellshock-photo-${stamp}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      logger.info('PHOTO', `Saved clean photo ${a.download}`);
    } catch (err) {
      logger.warn('PHOTO', 'Failed to capture clean PNG', err);
    }
  }

  private applyRoadWetness(wetness: number): void {
    for (const mat of this.roadMaterials) {
      const base = this.baseRoadRoughness.get(mat) ?? mat.roughness;
      mat.roughness = Math.max(0.14, base - wetness * 0.42);
      mat.needsUpdate = true;
    }
  }

  public cycleWeather(): WeatherMode {
    if (!this.weather) {
      const s = this.settings.get();
      this.weather = new WeatherSystem(this.spline.track.theme, s.graphicsQuality === 'low' || s.graphicsQuality === 'ultra_fps' ? 'medium' : s.graphicsQuality, 'clear');
      this.scene.add(this.weather.group);
    }
    this.weatherCycleIdx = (this.weatherCycleIdx + 1) % WEATHER_CYCLE_ORDER.length;
    const next = WEATHER_CYCLE_ORDER[this.weatherCycleIdx];
    this.weather.setMode(next);
    this.applyRoadWetness(this.weather.getWetness());
    this.showBanner(`🌦 WEATHER: ${next.toUpperCase()}`, '#38bdf8', 1.4);
    this.bannerCompact = true;
    logger.info('SANDBOX', `Weather -> ${next}`);
    return next;
  }

  public togglePause(): void {
    if (this.config.mode === 'ONLINE' || this.resultsEmitted) return;
    this.paused = !this.paused;
    this.config.onPauseToggle?.(this.paused);
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    this.config.onPauseToggle?.(this.paused);
  }

  public applyRemoteState(st: NetRacerState): void {
    const r = this.racers.find((x) => x.id === st.id);
    if (!r || r.isLocal) return;
    r.netTarget = { ...st, receivedAt: performance.now() };
    this.remoteNetMeta.set(st.id, {
      finished: st.finished,
      finishTimeMs: st.finishTimeMs,
      bestLapMs: st.bestLapMs,
      totalProgress: st.totalProgress,
    });
  }

  public applyRemoteStates(list: NetRacerState[]): void {
    if (!Array.isArray(list)) return;
    for (const st of list) this.applyRemoteState(st);
  }

  public applyRemoteFinish(id: string, timeMs: number, bestLapMs: number): void {
    const r = this.racers.find((x) => x.id === id);
    if (!r) return;
    r.finished = true;
    r.lap = this.spline.track.laps;
    r.finishTimeMs = Math.max(1000, timeMs);
    r.bestLapMs = Math.max(0, bestLapMs);
    r.totalProgress = 100 - r.finishTimeMs * 1e-6;
    if (!r.isLocal) {
      this.remoteNetMeta.set(id, {
        finished: true,
        finishTimeMs: r.finishTimeMs,
        bestLapMs: r.bestLapMs,
        totalProgress: r.totalProgress,
      });
    } else {
      logger.info('NET', `Authoritative finish time synced for local: ${r.finishTimeMs}ms`);
    }
  }

  public setFinishCountdown(endsAtMs: number): void {
    if (!Number.isFinite(endsAtMs) || this.resultsEmitted) return;
    this.finishCountdownEndsAt = endsAtMs;
    logger.info('NET', `Finish countdown active: ends in ${Math.max(0, Math.round((endsAtMs - Date.now()) / 1000))}s`);
  }

  public applyCanonicalResults(rows: CanonicalFinishRow[]): void {
    if (this.canonicalResultsReceived || this.resultsEmitted) return;
    if (!Array.isArray(rows) || rows.length === 0) return;
    this.canonicalResultsReceived = true;
    this.resultsEmitted = true;
    this.finishCountdownEndsAt = null;
    this.bannerCompact = false;

    const byId = new Map(this.racers.map((r) => [r.id, r]));
    const finishRows: RacerFinishRow[] = [...rows]
      .sort((a, b) => a.rank - b.rank)
      .map((row) => {
        const racer = byId.get(row.id);
        const isLocal = racer ? racer.isLocal : false;
        const isAI = row.isAI ?? racer?.isAI ?? false;
        const isRemote = row.isRemote ?? (racer ? racer.isRemote : !isLocal);
        if (racer) {
          racer.rank = row.rank;
          racer.finished = !row.dnf;
          racer.finishTimeMs = Math.round(row.timeMs);
          racer.bestLapMs = Math.round(row.bestLapMs);
          if (!row.dnf) {
            racer.totalProgress = 100 - racer.finishTimeMs * 1e-6;
          }
        }
        return {
          id: row.id,
          name: row.name,
          loadout: row.loadout,
          rank: row.rank,
          timeMs: Math.round(row.timeMs),
          bestLapMs: Math.round(row.bestLapMs),
          isLocal,
          isRemote,
          isAI,
          lapTimesMs: racer?.lapTimesMs ?? [],
          dnf: Boolean(row.dnf),
        };
      });

    const localRow = finishRows.find((r) => r.isLocal);
    const localTime = localRow?.timeMs ?? Math.max(1000, Math.round(this.raceTimeMs));
    const localBestLap = localRow?.bestLapMs || Math.round(localTime / this.spline.track.laps);

    let isNewBest = false;
    let leaderboardRank = localRow?.rank ?? 1;
    if (localRow && !localRow.dnf) {
      const lbRes = this.leaderboards.submitResult({
        trackId: this.config.trackId,
        playerName: this.config.localName,
        timeMs: localTime,
        bestLapMs: localBestLap,
        loadout: this.config.localLoadout,
        cc: this.config.cc,
        mode: this.config.mode === 'SPLIT' ? 'VS' : this.config.mode,
      });
      isNewBest = lbRes.isNewBest;
      leaderboardRank = lbRes.rank;
    }

    this.config.onFinishRace({
      trackId: this.config.trackId,
      cc: this.config.cc,
      mode: this.config.mode === 'SPLIT' ? 'VS' : this.config.mode,
      rows: finishRows,
      isNewBest,
      leaderboardRank,
    });
  }

  public handleRemotePlayerLeft(id: string, newHostId?: string): void {
    const dropped = this.racers.find((x) => x.id === id);
    if (dropped && !dropped.isLocal) {
      dropped.isRemote = false;
      dropped.isAI = true;
      dropped.netTarget = undefined;
      logger.info('NET', `Player ${dropped.name} disconnected — AI took over their kart`);
    }
    const local = this.racers.find((x) => x.isLocal);
    if (newHostId && local && newHostId === local.id) {
      this.config.isNetHost = true;
      this.itemSystem.broadcastAI = true;
      for (const r of this.racers) {
        if (r.isRemote && r.id.startsWith('ai_')) {
          r.isRemote = false;
          r.isAI = true;
          r.netTarget = undefined;
        }
      }
      logger.info('NET', 'Promoted to race host — now simulating shared AI racers');
    }
  }

  public applyRemoteItemAction(action: ItemNetworkAction): void {
    if (action.kind === 'predator_blast' && action.x !== undefined && action.y !== undefined && action.z !== undefined) {
      const blastPos = new THREE.Vector3(action.x, action.y, action.z);
      this.lightningFlash = Math.max(this.lightningFlash, 0.65);
      this.camTrauma = Math.min(1, this.camTrauma + 0.75);
      this.itemSystem.explodeAt(blastPos, 28, this.racers, 'predator');
      return;
    }
    const r = this.racers.find((x) => x.id === action.casterId);
    if (!r || r.isLocal) return;
    if (action.kind === 'use' && action.itemId) {
      r.heldItem = action.itemId;
      r.itemCharges = 1;
      if (action.x !== undefined && action.y !== undefined && action.z !== undefined) {
        r.pos.set(action.x, action.y, action.z);
      }
      this.itemSystem.useItem(r, this.racers, false, true);
    }
  }

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    if (this.config.mode === 'SPLIT' && this.camera2) {
      this.camera.aspect = w / Math.max(1, h * 0.5);
      this.camera.updateProjectionMatrix();
      this.camera2.aspect = w / Math.max(1, h * 0.5);
      this.camera2.updateProjectionMatrix();
    } else {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.renderer.setSize(w, h);
    this.postFx?.setSize(w, h);
  };

  private loop = (now: number) => {
    if (!this.running) return;
    try {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const frameDt = Math.min(0.08, Math.max(0.001, rawDt));

      let localInput: ReturnType<InputManager['poll']>;
      let localInput2: ReturnType<InputManager['poll']> | null = null;
      if (this.config.mode === 'SPLIT') {
        const pair = this.input.pollSplitPair();
        localInput = pair[0];
        localInput2 = pair[1];
      } else {
        localInput = this.input.poll();
        if (localInput.mirrorToggleJustPressed) {
          this.mirrorEnabled = !this.mirrorEnabled;
        }
      }
      if (localInput.pauseJustPressed) {
        this.togglePause();
      }

      if (!this.paused && !this.photoModeActive && !this.freecamActive) {
        if (this.stepPaused) {
          if (this.stepOneTick) {
            this.stepOneTick = false;
            this.elapsedClock += RaceEngine.FIXED_DT;
            this.stepSimulation(RaceEngine.FIXED_DT, localInput, localInput2);
          }
        } else if (this.hitStopTimer > 0) {
          this.hitStopTimer = Math.max(0, this.hitStopTimer - frameDt);
        } else {
          // Deterministic fixed-timestep physics accumulator (60Hz, max 4 substeps per frame)
          this.simAccumulator += frameDt;
          let substeps = 0;
          while (this.simAccumulator >= RaceEngine.FIXED_DT && substeps < 4) {
            this.elapsedClock += RaceEngine.FIXED_DT;
            this.stepSimulation(RaceEngine.FIXED_DT, localInput, localInput2);
            this.simAccumulator -= RaceEngine.FIXED_DT;
            substeps++;
          }
          if (substeps === 4) this.simAccumulator = 0;
        }
      } else {
        this.audio.updateEngine(0, false, false, true);
      }

      if (this.freecamActive) {
        this.updateFreecam(frameDt);
      }

      if (this.weather && !this.paused) {
        this.weather.update(frameDt, this.camera.position);
        const lp = this.weather.getLightningPulse();
        if (lp > 0.01) {
          this.lightningFlash = Math.max(this.lightningFlash, lp * 0.45);
        }
      }

      const local = this.racers.find((r) => r.id === 'local') ?? this.racers.find((r) => r.isLocal);
      if (local) {
        bugSnap.recordFrame({
          dtMs: frameDt * 1000,
          screen: `racing:${this.config.trackId}`,
          x: local.pos.x,
          y: local.pos.y,
          z: local.pos.z,
          yaw: local.yaw,
          speed: local.speed,
          lap: Math.min(this.spline.track.laps, local.lap + 1),
          s: local.s,
          rank: local.rank,
          surface: local.lastProjection.surface,
          driftTier: local.driftTier,
          gliding: local.gliding,
          distanceTraveled: local.distanceTraveled,
          coins: local.coins,
        });
      }

      const w = this.container.clientWidth || window.innerWidth;
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);

      if (this.config.mode === 'SPLIT' && this.camera2) {
        const local2 = this.racers.find((r) => r.id === 'local2');
        this.updateCamera(frameDt, localInput.lookBack);
        if (local2) {
          this.updateSecondaryCamera(local2, this.camera2, frameDt, Boolean(localInput2?.lookBack));
        }
        if (local && this.renderer.shadowMap.enabled) {
          this.sun.target.position.copy(local.pos);
          this.sun.position.copy(local.pos).add(this.sunOffset);
        }
        const halfH = Math.floor(h * 0.5);
        this.renderer.setScissorTest(true);
        // Top half: Player 1
        this.renderer.setViewport(0, halfH, w, h - halfH);
        this.renderer.setScissor(0, halfH, w, h - halfH);
        this.renderer.render(this.scene, this.camera);
        // Bottom half: Player 2 (reuse shadow map already rendered for Player 1)
        this.renderer.setViewport(0, 0, w, halfH);
        this.renderer.setScissor(0, 0, w, halfH);
        const prevShadowAutoSplit = this.renderer.shadowMap.autoUpdate;
        this.renderer.shadowMap.autoUpdate = false;
        this.renderer.render(this.scene, this.camera2);
        this.renderer.shadowMap.autoUpdate = prevShadowAutoSplit;
        this.renderer.setScissorTest(false);
        this.renderer.setViewport(0, 0, w, h);
      } else {
        this.updateCamera(frameDt, localInput.lookBack);
        if (local && this.renderer.shadowMap.enabled) {
          this.sun.target.position.copy(local.pos);
          this.sun.position.copy(local.pos).add(this.sunOffset);
        }
        if (this.postFx) {
          this.postFx.render();
        } else {
          this.renderer.render(this.scene, this.camera);
        }
        // Live Rear-View Mirror PiP (toggle with M)
        if (this.mirrorEnabled && this.mirrorCam && local && !this.predator?.active) {
          const mw = Math.min(280, Math.floor(w * 0.26));
          const mh = 86;
          const mx = Math.floor((w - mw) * 0.5);
          const my = h - mh - 18;
          this.mirrorCam.aspect = mw / mh;
          this.mirrorCam.updateProjectionMatrix();
          this.mirrorCam.position.set(
            local.pos.x + Math.sin(local.yaw) * 0.8,
            local.pos.y + 2.8,
            local.pos.z + Math.cos(local.yaw) * 0.8
          );
          this.mirrorCam.lookAt(
            local.pos.x - Math.sin(local.yaw) * 28,
            local.pos.y + 1.8,
            local.pos.z - Math.cos(local.yaw) * 28
          );
          this.renderer.setScissorTest(true);
          this.renderer.setViewport(mx, my, mw, mh);
          this.renderer.setScissor(mx, my, mw, mh);
          this.renderer.clearDepth();
          const prevShadowAutoMirror = this.renderer.shadowMap.autoUpdate;
          this.renderer.shadowMap.autoUpdate = false;
          this.renderer.render(this.scene, this.mirrorCam);
          this.renderer.shadowMap.autoUpdate = prevShadowAutoMirror;
          this.renderer.setScissorTest(false);
          this.renderer.setViewport(0, 0, w, h);
        }
      }
      this.emitHUD();

      this.config.onProfilerTick?.(frameDt * 1000, {
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
        weather: this.weather ? this.weather.mode : 'off',
        mode: this.config.mode,
      });

      this.rafId = requestAnimationFrame(this.loop);
    } catch (err) {
      this.running = false;
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('RACE', 'Race loop crashed', err);
      this.config.onFatalError?.(msg);
    }
  };

  private stepSimulation(
    dt: number,
    localInput: ReturnType<InputManager['poll']>,
    localInput2: ReturnType<InputManager['poll']> | null = null
  ): void {
    const countdownActive = this.countdownTimer > 0;
    if (countdownActive) {
      this.countdownTimer -= dt;
      const stage = this.countdownTimer > 2.4 ? 3 : this.countdownTimer > 1.4 ? 2 : this.countdownTimer > 0.4 ? 1 : 0;
      if (stage < this.lastCountdownStage) {
        this.lastCountdownStage = stage;
        if (stage === 3) {
          this.builtTrack.setStartLightState('red1');
          this.audio.playCountdown(3);
        } else if (stage === 2) {
          this.builtTrack.setStartLightState('red2');
          this.audio.playCountdown(2);
        } else if (stage === 1) {
          this.builtTrack.setStartLightState('red3');
          this.audio.playCountdown(1);
        } else {
          this.builtTrack.setStartLightState('go');
          this.audio.playCountdown(0);
        }
      }
      if (this.countdownTimer <= 0) {
        this.countdownTimer = 0;
        this.builtTrack.setStartLightState('go');
        this.showBanner('GO!', '#22c55e', 1.1);
        logger.info('RACE', 'Countdown finished — GO!');
        for (const r of this.racers) {
          if (!r.isRemote) {
            applyRocketStart(r, {
              onBoost: (rx, k) => rx.isLocal && this.audio.playBoost(k),
              onStall: (rx) => rx.isLocal && this.audio.playStall(),
            });
          }
        }
      }
    } else {
      this.raceTimeMs += dt * 1000;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = '';
        this.bannerCompact = false;
      }
    }
    if (this.lightningFlash > 0) this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);

    const leaderProgress = Math.max(...this.racers.map((r) => r.totalProgress));
    const local = this.racers.find((r) => r.isLocal)!;

    // Step each racer
    for (const r of this.racers) {
      if (r.isRemote) {
        // Smooth remote player interpolation
        if (r.netTarget) {
          const nt = r.netTarget;
          const lerpAmt = Math.min(1, dt * 14);
          r.pos.x += (nt.x - r.pos.x) * lerpAmt;
          r.pos.y += (nt.y - r.pos.y) * lerpAmt;
          r.pos.z += (nt.z - r.pos.z) * lerpAmt;
          r.yaw += normalizeAngle(nt.yaw - r.yaw) * lerpAmt;
          r.pitch += (nt.pitch - r.pitch) * lerpAmt;
          r.roll += (nt.roll - r.roll) * lerpAmt;
          r.speed = nt.speed;
          r.visualSteer = nt.steer;
          r.gliding = nt.gliding;
          r.gliderOpenAmt += ((nt.gliding ? 1 : 0) - r.gliderOpenAmt) * Math.min(1, dt * 8);
          r.starTimer = nt.star ? 1 : 0;
          r.shrunkTimer = nt.shrunk ? 1 : 0;
          r.spinoutTimer = nt.spinout ? 1 : 0;
          r.lap = nt.lap;
          r.s = nt.s;
          r.coins = nt.coins;
          const meta = this.remoteNetMeta.get(r.id);
          if (meta?.finished) {
            r.finished = true;
            r.lap = Math.max(r.lap, this.spline.track.laps);
            if (typeof meta.finishTimeMs === 'number' && Number.isFinite(meta.finishTimeMs)) {
              r.finishTimeMs = Math.max(1000, meta.finishTimeMs);
            }
            if (typeof meta.bestLapMs === 'number' && Number.isFinite(meta.bestLapMs)) {
              r.bestLapMs = Math.max(0, meta.bestLapMs);
            }
          }
          if (r.finished) {
            r.totalProgress = 100 - r.finishTimeMs * 1e-6;
          } else if (typeof meta?.totalProgress === 'number' && Number.isFinite(meta.totalProgress)) {
            r.totalProgress = meta.totalProgress;
          } else {
            r.totalProgress = r.lap + r.s;
          }
        }
        continue;
      }

      const isP2 = r.localPlayerIndex === 1;
      const inp =
        r.finished || (r.isLocal && (this.botMode || (!isP2 && this.predator?.active)))
          ? this.ai.computeInput(r, this.spline, this.racers, this.builtTrack.itemBoxes, this.itemSystem.hazards, leaderProgress, countdownActive)
          : r.isLocal
            ? (isP2 && localInput2 ? localInput2 : localInput)
            : this.ai.computeInput(r, this.spline, this.racers, this.builtTrack.itemBoxes, this.itemSystem.hazards, leaderProgress, countdownActive);

      // Rear-guard trailing item shield (hold Item button for trail-able items; release to fire/drop!)
      const canTrailHeld = Boolean(r.heldItem && ITEMS[r.heldItem].canTrail);
      if (!countdownActive && !r.finished && !(r.isLocal && !isP2 && this.predator?.active)) {
        if (r.isLocal && canTrailHeld) {
          if (inp.itemHeld) {
            r.trailingShield = true;
          } else if (inp.itemJustReleased && r.trailingShield) {
            r.trailingShield = false;
            this.input.consumeItemBuffer();
            if (r.heldItem) {
              bugSnap.telemetry.itemsUsed += 1;
              this.events.emit('OnItemUsed', { racerId: r.id, itemId: r.heldItem, isLocal: true });
            }
            this.itemSystem.useItem(r, this.racers, inp.lookBack);
          } else {
            r.trailingShield = false;
          }
        } else if (inp.itemJustPressed) {
          r.trailingShield = false;
          if (r.isLocal && (r.heldItem || r.rouletteTimer > 0)) {
            this.input.consumeItemBuffer();
            if (r.heldItem) {
              bugSnap.telemetry.itemsUsed += 1;
              this.events.emit('OnItemUsed', { racerId: r.id, itemId: r.heldItem, isLocal: true });
            }
          }
          this.itemSystem.useItem(r, this.racers, inp.lookBack);
        } else {
          r.trailingShield = false;
        }
      } else {
        r.trailingShield = false;
      }

      stepRacerPhysics(
        r,
        inp,
        this.spline,
        this.config.cc,
        dt,
        this.raceTimeMs,
        countdownActive,
        {
          onHop: (rx) => {
          if (rx.isLocal) {
            this.audio.playHop();
            this.input.pulseHaptics(0.22, 55);
          }
        },
        onDriftConsumed: () => {
          this.input.consumeDriftBuffer();
        },
        onDriftTier: (rx, tier) => {
          if (rx.isLocal) {
            this.audio.playDriftTier(tier);
            this.input.pulseHaptics(0.2 + tier * 0.1, 65);
            bugSnap.telemetry.driftsTriggered += 1;
          }
        },
        onBoost: (rx, kind) => {
          if (rx.isLocal) {
            this.audio.playBoost(kind);
            this.camTrauma = Math.min(1, this.camTrauma + (kind === 'mini' ? 0.18 : 0.34));
            this.input.pulseHaptics(kind === 'mini' ? 0.35 : 0.6, 120);
            bugSnap.telemetry.boostsTriggered += 1;
          }
        },
        onLandingImpact: (rx, impact) => {
          if (rx.isLocal) {
            this.camTrauma = Math.min(1, this.camTrauma + Math.min(0.45, impact * 0.015));
            this.input.pulseHaptics(Math.min(0.55, impact * 0.02), 80);
          }
        },
        onGliderOpen: (rx) => rx.isLocal && this.audio.playGliderOpen(),
        onLap: (rx, newLap, isFinal) => {
          this.events.emit('OnLapCompleted', { racerId: rx.id, lap: newLap, isFinal, lapTimeMs: rx.lapTimesMs[rx.lapTimesMs.length - 1] ?? 0 });
          if (rx.isLocal && rx.localPlayerIndex !== 1) {
            logger.info('RACE', `Lap ${newLap}/${this.spline.track.laps}${isFinal ? ' (FINAL)' : ''}`);
            this.audio.playLap(isFinal);
            if (isFinal) {
              this.audio.setFinalLap(true);
              this.showBanner('FINAL LAP!', '#ff4d6d', 2.1);
            } else {
              this.showBanner(`LAP ${newLap}`, '#facc15', 1.5);
            }
          }
        },
        onFinish: (rx) => {
          if (rx.isLocal) {
            logger.info('RACE', `Finished rank #${rx.rank} in ${Math.round(rx.finishTimeMs)}ms`);
            this.showBanner('FINISH!', '#22c55e', 3.0);
            this.audio.playFinish(rx.rank);
            this.audio.setMusicOverride('victory');
            this.finishHoldTimer = 2.6;
            this.finishWaitElapsed = 0;
          }
          if (this.config.mode === 'ONLINE' && (rx.isLocal || (this.config.isNetHost && rx.isAI))) {
            const bestLap = Math.round(rx.bestLapMs || rx.finishTimeMs / this.spline.track.laps);
            this.config.onSendNetFinish?.(rx.id, Math.round(rx.finishTimeMs), bestLap);
          }
        },
        onSpark: (rx, color) => {
          const km = this.kartMeshes.get(rx.id);
          if (!km) return;
          for (const anchor of km.sparkAnchors) {
            const wp = new THREE.Vector3();
            anchor.getWorldPosition(wp);
            this.particles.spawn({
              pos: wp,
              vel: new THREE.Vector3((Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6),
              color,
              size: 0.72,
              maxAge: 0.25,
              gravity: -16,
            });
          }
        },
        },
        { wetness: this.weather?.getWetness() ?? 0, trackTheme: this.spline.track.theme }
      );

      // Wet road / snow rooster-tail tire spray particles behind fast karts!
      const wetAmt = this.weather?.getWetness() ?? 0;
      if ((wetAmt > 0.22 || this.spline.track.theme === 'snow') && r.grounded && Math.abs(r.speed) > 18 && Math.random() < 0.45) {
        const rightX = Math.cos(r.yaw);
        const rightZ = -Math.sin(r.yaw);
        const sprayColor = this.spline.track.theme === 'snow' ? 0xf1f5f9 : 0xbae6fd;
        for (const side of [-0.9, 0.9]) {
          this.particles.spawn({
            pos: new THREE.Vector3(r.pos.x - Math.sin(r.yaw) * 1.5 + rightX * side, r.pos.y + 0.35, r.pos.z - Math.cos(r.yaw) * 1.5 + rightZ * side),
            color: sprayColor,
            size: 0.45,
            maxAge: 0.26,
            gravity: 6,
          });
        }
      }
    }

    // Kart-to-kart collisions (weight-based bump + Starman knockback!)
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.001 && dSq < 9.6 && Math.abs(a.pos.y - b.pos.y) < 3.0) {
          const dist = Math.sqrt(dSq);
          const overlap = (3.1 - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          const totalW = a.stats.weight + b.stats.weight;
          const aShare = b.stats.weight / totalW;
          const bShare = a.stats.weight / totalW;
          a.pos.x -= nx * overlap * aShare * 2;
          a.pos.z -= nz * overlap * aShare * 2;
          b.pos.x += nx * overlap * bShare * 2;
          b.pos.z += nz * overlap * bShare * 2;

          if (a.bulletBillTimer > 0 && b.bulletBillTimer <= 0 && b.starTimer <= 0 && b.invulnTimer <= 0) {
            b.spinoutTimer = 1.35;
            b.hitSpinTotal = Math.PI * 4;
            b.velY = Math.max(b.velY, 9.5);
            b.invulnTimer = 1.6;
            b.speed *= 0.25;
            const dropN = Math.min(3, b.coins);
            b.coins -= dropN;
            if (dropN > 0) this.itemSystem.dropCoins(b.pos, dropN, b.sampleIdx);
          } else if (b.bulletBillTimer > 0 && a.bulletBillTimer <= 0 && a.starTimer <= 0 && a.invulnTimer <= 0) {
            a.spinoutTimer = 1.35;
            a.hitSpinTotal = Math.PI * 4;
            a.velY = Math.max(a.velY, 9.5);
            a.invulnTimer = 1.6;
            a.speed *= 0.25;
            const dropN = Math.min(3, a.coins);
            a.coins -= dropN;
            if (dropN > 0) this.itemSystem.dropCoins(a.pos, dropN, a.sampleIdx);
          } else if (a.starTimer > 0 && b.starTimer <= 0 && b.invulnTimer <= 0) {
            b.spinoutTimer = 1.0;
            b.hitSpinTotal = Math.PI * 4;
            b.invulnTimer = 1.4;
            b.speed *= 0.3;
          } else if (b.starTimer > 0 && a.starTimer <= 0 && a.invulnTimer <= 0) {
            a.spinoutTimer = 1.0;
            a.hitSpinTotal = Math.PI * 4;
            a.invulnTimer = 1.4;
            a.speed *= 0.3;
          } else if ((a.antiGrav || b.antiGrav) && a.spinBoostCooldown <= 0 && b.spinBoostCooldown <= 0 && !countdownActive) {
            // Anti-Gravity Spin Boost on contact!
            a.spinBoostCooldown = 1.6;
            b.spinBoostCooldown = 1.6;
            triggerBoost(a, 0.85, 0.24, 0x00f5ff);
            triggerBoost(b, 0.85, 0.24, 0x00f5ff);
            const mid = a.pos.clone().lerp(b.pos, 0.5).add(new THREE.Vector3(0, 1.2, 0));
            this.particles.burst(mid, 0x00f5ff, 14, 12, 0.9);
            const involvesLocal = a.isLocal || b.isLocal;
            this.events.emit('OnSpinBoost', { racerA: a.id, racerB: b.id, involvesLocal });
            if (involvesLocal) {
              this.audio.playBoost('pad');
              this.showBanner('SPIN BOOST!', '#00f5ff', 0.95);
            }
          }
        }
      }
    }

    // Active Slipstreaming / Drafting behind rivals!
    if (!countdownActive) {
      for (const r of this.racers) {
        if (r.isRemote || r.finished || r.speed < 24 || r.gliding) {
          r.slipTimer = 0;
          continue;
        }
        const fx = Math.sin(r.yaw);
        const fz = Math.cos(r.yaw);
        let drafting = false;
        for (const o of this.racers) {
          if (o.id === r.id) continue;
          const dx = o.pos.x - r.pos.x;
          const dz = o.pos.z - r.pos.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > 16 && dSq < 484) {
            const d = Math.sqrt(dSq);
            const dot = (dx * fx + dz * fz) / d;
            if (dot > 0.9) {
              drafting = true;
              break;
            }
          }
        }
        if (drafting) {
          r.slipTimer += dt;
          if (r.isLocal && Math.random() < 0.35) {
            this.particles.spawn({
              pos: r.pos.clone().add(new THREE.Vector3(fx * 2.4 + (Math.random() - 0.5) * 2, 1.1, fz * 2.4 + (Math.random() - 0.5) * 2)),
              vel: new THREE.Vector3(-fx * 18, 0, -fz * 18),
              color: 0xe0f2fe,
              size: 0.45,
              maxAge: 0.22,
              gravity: 0,
            });
          }
          if (r.slipTimer >= 1.25) {
            r.slipTimer = 0;
            triggerBoost(r, 1.1, 0.32, 0x38bdf8);
            if (r.isLocal) {
              this.audio.playBoost('pad');
              this.camTrauma = Math.min(1, this.camTrauma + 0.3);
              bugSnap.telemetry.slipstreamsTriggered += 1;
              bugSnap.telemetry.boostsTriggered += 1;
              this.showBanner('SLIPSTREAM!', '#38bdf8', 0.95);
            }
          }
        } else {
          r.slipTimer = Math.max(0, r.slipTimer - dt * 1.5);
        }
      }
    }

    // Update live rankings (1..N) and emit OnRankChanged
    const sorted = [...this.racers].sort((a, b) => b.totalProgress - a.totalProgress);
    sorted.forEach((r, idx) => (r.rank = idx + 1));
    if (local.rank !== this.prevLocalRank) {
      this.events.emit('OnRankChanged', { racerId: local.id, prevRank: this.prevLocalRank, newRank: local.rank, isLocal: true });
      this.prevLocalRank = local.rank;
    }

    // Interactive knockable trackside physics props (cones, barrels, pumpkins, crystals!)
    for (const pp of this.builtTrack.physicsProps) {
      if (!pp.hit) {
        for (const r of this.racers) {
          if (r.bulletBillTimer > 0) continue;
          const dx = pp.pos.x - r.pos.x;
          const dz = pp.pos.z - r.pos.z;
          const dy = Math.abs(pp.pos.y - r.pos.y);
          if (dy < 3.0 && dx * dx + dz * dz < 6.4) {
            pp.hit = true;
            pp.resetTimer = 10.0;
            const fwdX = Math.sin(r.yaw);
            const fwdZ = Math.cos(r.yaw);
            const spd = Math.max(18, Math.abs(r.speed));
            pp.vel.set(fwdX * spd * 0.9 + dx * 4.5, 9 + spd * 0.24, fwdZ * spd * 0.9 + dz * 4.5);
            pp.angVel.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 14);
            this.particles.burst(pp.pos, 0xfde047, 5, 7, 0.55);
            if (r.isLocal) {
              this.audio.playBounce();
              this.hitStopTimer = Math.max(this.hitStopTimer, 0.022);
            }
            break;
          }
        }
      } else {
        pp.resetTimer -= dt;
        pp.vel.y -= 28 * dt;
        pp.pos.addScaledVector(pp.vel, dt);
        const floorY = pp.homePos.y;
        if (pp.pos.y < floorY) {
          pp.pos.y = floorY;
          if (pp.vel.y < -1.5) pp.vel.y *= -0.52;
          else pp.vel.y = 0;
          pp.vel.x *= 0.88;
          pp.vel.z *= 0.88;
          pp.angVel.multiplyScalar(0.84);
        }
        pp.mesh.position.copy(pp.pos);
        pp.mesh.rotation.x += pp.angVel.x * dt;
        pp.mesh.rotation.y += pp.angVel.y * dt;
        pp.mesh.rotation.z += pp.angVel.z * dt;
        if (pp.resetTimer <= 0) {
          pp.hit = false;
          pp.pos.copy(pp.homePos);
          pp.vel.set(0, 0, 0);
          pp.angVel.set(0, 0, 0);
          pp.mesh.position.copy(pp.homePos);
          pp.mesh.rotation.set(0, 0, 0);
        }
      }
    }

    // Update world pickups, hazards, track animations & particles
    this.builtTrack.update(this.elapsedClock, dt);
    this.itemSystem.checkPickups(this.racers, this.builtTrack.itemBoxes, this.builtTrack.coins, dt, this.config.mode === 'TT');
    this.itemSystem.update(dt, this.racers);
    this.updatePredatorMissile(dt, localInput);
    this.particles.update(dt);

    // Sync 3D kart meshes
    for (const r of this.racers) {
      const km = this.kartMeshes.get(r.id);
      if (!km) continue;
      km.root.position.copy(r.pos);
      km.root.rotation.set(0, r.yaw, 0);

      const scale = r.shrunkTimer > 0 && r.starTimer <= 0 && r.bulletBillTimer <= 0 ? 0.56 : 1.0;
      km.root.scale.setScalar(scale);

      const spinVisual =
        r.spinoutTimer > 0
          ? r.spinoutTimer * (r.hitSpinTotal / 1.25)
          : r.trickTimer > 0
            ? r.trickTimer * Math.PI * 3
            : r.driftVisualAngle;
      km.bodyPivot.position.y = r.suspOffset;
      km.bodyPivot.rotation.set(r.pitch, spinVisual, r.roll);
      km.setWheelAnim(r.visualSteer, r.wheelSpin);
      km.setGliderOpen(r.gliderOpenAmt);
      km.setBoostFlame(r.boostTimer > 0 ? 1.0 : 0, r.boostColor);
      km.setStarEffect(r.starTimer > 0, this.elapsedClock);
      km.setBulletBillEffect(r.bulletBillTimer > 0, this.elapsedClock);
      km.setAntiGrav(r.antiGravAmt);
      km.setRescueDrone(r.respawnTimer > 0, this.elapsedClock);
      km.setWindSpeed(Math.abs(r.speed), this.elapsedClock);
      const orbitKind =
        r.heldItem === 'triple_shells' || r.heldItem === 'triple_mines' ? r.heldItem : null;
      km.setOrbitItems(orbitKind, r.itemCharges, this.elapsedClock);
      km.setHeldTrailItem(r.trailingShield ? r.heldItem : null);

      // Persistent Tire Skid-Marks (02_03 §2.6)
      if (this.settings.get().particles) {
        const prev = this.skidPrev.get(r.id);
        const shouldStamp =
          r.grounded &&
          r.respawnTimer <= 0 &&
          r.bulletBillTimer <= 0 &&
          (r.drifting ||
            (r.speed > 18 && r.lastProjection.surface === 'offroad') ||
            (r.boostTimer > 0.2 && r.speed > 26) ||
            (r.antiGrav && r.speed > 26));
        if (!shouldStamp) {
          if (prev) prev.valid = false;
        } else {
          const sinY = Math.sin(r.yaw);
          const cosY = Math.cos(r.yaw);
          const rx = cosY;
          const rz = -sinY;
          const leftPt = new THREE.Vector3(r.pos.x - sinY * 1.05 - rx * 0.78, r.pos.y + 0.05, r.pos.z - cosY * 1.05 - rz * 0.78);
          const rightPt = new THREE.Vector3(r.pos.x - sinY * 1.05 + rx * 0.78, r.pos.y + 0.05, r.pos.z - cosY * 1.05 + rz * 0.78);
          if (prev && prev.valid) {
            const dist = prev.left.distanceTo(leftPt);
            if (dist >= 0.35 && dist <= 6.0) {
              const colorHex = r.antiGrav
                ? 0x22d3ee
                : r.boostTimer > 0.2
                  ? 0xfb923c
                  : this.spline.track.theme === 'snow'
                    ? 0x64748b
                    : r.lastProjection.surface === 'offroad'
                      ? 0x5c3a21
                      : 0x0f172a;
              const col = new THREE.Color(colorHex);
              const rightVec = new THREE.Vector3(rx, 0, rz);
              this.skidMarks.stampQuad(prev.left, leftPt, rightVec, 0.16, col);
              this.skidMarks.stampQuad(prev.right, rightPt, rightVec, 0.16, col);
              prev.left.copy(leftPt);
              prev.right.copy(rightPt);
            }
          } else {
            this.skidPrev.set(r.id, { left: leftPt, right: rightPt, valid: true });
          }
        }
      }

      // Anchor contact shadow directly on the road plane below kart
      const groundY = r.lastProjection.center.y + r.lastProjection.left.y * r.lastProjection.lateral;
      const alt = Math.max(0, r.pos.y - groundY);
      km.shadowDisc.position.y = -alt + 0.08;
      const shScale = Math.max(0.35, 1 - alt * 0.035);
      km.shadowDisc.scale.setScalar(shScale);
      km.shadowDisc.visible = r.lastProjection.surface !== 'void' || alt < 18;

      if (r.boostTimer > 0 && Math.random() < 0.5) {
        const back = new THREE.Vector3(-Math.sin(r.yaw) * 1.9, 0.7, -Math.cos(r.yaw) * 1.9).add(r.pos);
        this.particles.spawn({ pos: back, color: r.boostColor, size: 0.65, maxAge: 0.25, gravity: 1 });
      }
      // Heavy off-road tire kick-up particles!
      if (r.onOffroad && r.grounded && Math.abs(r.speed) > 10 && Math.random() < 0.45) {
        const dustColor =
          this.spline.track.theme === 'snow' ? 0xf8fafc : this.spline.track.theme === 'farm' ? 0xca8a04 : 0x65a30d;
        const back = new THREE.Vector3(
          -Math.sin(r.yaw) * 1.7 + (Math.random() - 0.5) * 1.6,
          0.35,
          -Math.cos(r.yaw) * 1.7 + (Math.random() - 0.5) * 1.6
        ).add(r.pos);
        this.particles.spawn({ pos: back, vel: new THREE.Vector3(0, 3.2, 0), color: dustColor, size: 0.62, maxAge: 0.35, gravity: -9 });
      }
    }

    // Time Trial ghost recording & playback
    if (this.config.mode === 'TT' && !countdownActive) {
      if (!local.finished && this.raceTimeMs - this.lastGhostRecordMs >= 66) {
        this.lastGhostRecordMs = this.raceTimeMs;
        this.ghostRecordSamples.push({
          t: Math.round(this.raceTimeMs),
          x: Math.round(local.pos.x * 100) / 100,
          y: Math.round(local.pos.y * 100) / 100,
          z: Math.round(local.pos.z * 100) / 100,
          yaw: Math.round(local.yaw * 100) / 100,
          pitch: Math.round(local.pitch * 100) / 100,
          roll: Math.round(local.roll * 100) / 100,
          g: local.gliding ? 1 : 0,
        });
      }
      if (this.ghostMesh && this.ghostPlayback) {
        const samples = this.ghostPlayback.samples;
        const idx = samples.findIndex((s) => s.t >= this.raceTimeMs);
        if (idx >= 0) {
          const cur = samples[idx];
          this.ghostMesh.root.visible = true;
          this.ghostMesh.root.position.set(cur.x, cur.y, cur.z);
          this.ghostMesh.root.rotation.set(cur.pitch, cur.yaw, cur.roll);
          this.ghostMesh.setGliderOpen(cur.g);
        } else {
          this.ghostMesh.root.visible = false;
        }
      }
    }

    // Audio star override & engine modulation
    this.audio.setMusicOverride(local.finished ? 'victory' : local.starTimer > 0 ? 'star' : null);
    this.audio.updateEngine(Math.abs(local.speed) / 48, local.boostTimer > 0, local.drifting, false);

    // Online state broadcast at 20 Hz (host batches local + shared AI racers!)
    if (this.config.mode === 'ONLINE' && (this.config.onSendNetStates || this.config.onSendNetState)) {
      const nowMs = performance.now();
      if (nowMs - this.lastNetSendMs >= 50) {
        this.lastNetSendMs = nowMs;
        const pack = (rx: RacerState): NetRacerState => ({
          id: rx.id,
          x: rx.pos.x,
          y: rx.pos.y,
          z: rx.pos.z,
          yaw: rx.yaw,
          pitch: rx.pitch,
          roll: rx.roll,
          speed: rx.speed,
          steer: rx.visualSteer,
          driftTier: rx.driftTier,
          gliding: rx.gliding,
          star: rx.starTimer > 0,
          shrunk: rx.shrunkTimer > 0,
          spinout: rx.spinoutTimer > 0,
          lap: rx.lap,
          s: rx.s,
          coins: rx.coins,
          finished: rx.finished,
          finishTimeMs: rx.finished ? Math.round(rx.finishTimeMs) : undefined,
          bestLapMs: rx.bestLapMs > 0 ? Math.round(rx.bestLapMs) : undefined,
          totalProgress: rx.totalProgress,
        });
        if (this.config.onSendNetStates) {
          const list = this.config.isNetHost
            ? this.racers.filter((rx) => rx.isLocal || rx.isAI).map(pack)
            : [pack(local)];
          this.config.onSendNetStates(list);
        } else if (this.config.onSendNetState) {
          this.config.onSendNetState(pack(local));
        }
      }
    }

    // After local finishes, hold briefly with victory orbit cam then show results
    // In ONLINE mode, wait for server's canonical race_results (with 20s disconnect safety fallback)
    if (local.finished && !this.resultsEmitted) {
      if (this.config.mode === 'ONLINE') {
        this.finishWaitElapsed += dt;
        if (this.finishHoldTimer > 0) {
          this.finishHoldTimer -= dt;
        } else if (this.finishCountdownEndsAt !== null) {
          const secsLeft = Math.max(0, Math.ceil((this.finishCountdownEndsAt - Date.now()) / 1000));
          this.bannerText = `FINISHED #${local.rank} — Finishing in ${secsLeft}s...`;
          this.bannerColor = '#facc15';
          this.bannerCompact = true;
          this.bannerTimer = 0.5;
        } else {
          this.bannerText = `FINISHED #${local.rank} — Waiting for racers...`;
          this.bannerColor = '#38bdf8';
          this.bannerCompact = true;
          this.bannerTimer = 0.5;
        }
        if (this.finishWaitElapsed >= 20) {
          logger.warn('NET', 'Timed out waiting for canonical race_results after 20s — emitting fallback results');
          this.emitResults();
        }
      } else {
        this.finishHoldTimer -= dt;
        if (this.finishHoldTimer <= 0) {
          this.emitResults();
        }
      }
    } else if (
      !local.finished &&
      !this.resultsEmitted &&
      this.config.mode === 'ONLINE' &&
      this.finishCountdownEndsAt !== null &&
      (this.bannerTimer <= 0 || this.bannerCompact)
    ) {
      const secsLeft = Math.max(0, Math.ceil((this.finishCountdownEndsAt - Date.now()) / 1000));
      this.bannerText = `Finishing in ${secsLeft}s...`;
      this.bannerColor = '#facc15';
      this.bannerCompact = true;
      this.bannerTimer = 0.25;
    }
  }

  public launchPredatorMissile(): void {
    if (this.predator?.active) return;
    const local = this.racers.find((r) => r.isLocal);
    if (!local) return;

    // Pick pack center ahead of local racer as initial drop target!
    const ahead = this.racers.find((r) => !r.isLocal && r.rank < local.rank) ?? this.racers.find((r) => !r.isLocal);
    const target = ahead ? ahead.pos.clone() : local.pos.clone().add(new THREE.Vector3(Math.sin(local.yaw) * 45, 0, Math.cos(local.yaw) * 45));

    const mesh = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.65, 3.2, 12),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.25 })
    );
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 1.4, 12),
      new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#10b981', emissiveIntensity: 0.85 })
    );
    tip.rotation.x = Math.PI;
    tip.position.y = -2.2;
    mesh.add(body, tip);

    const startPos = new THREE.Vector3(target.x, target.y + 105, target.z);
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    this.predator = {
      active: true,
      pos: startPos,
      vel: new THREE.Vector3(0, -24, 0),
      mesh,
      age: 0,
      holdAfterBlast: 0.5,
      exploded: false,
      afterburner: false,
    };
    this.audio.playShellFire();
    this.showBanner('PREDATOR ONLINE — STEER!', '#10b981', 1.4);
    logger.info('COMBAT', 'Launched controllable Predator Missile (car on Autopilot!)');
  }

  private updatePredatorMissile(dt: number, input: ReturnType<InputManager['poll']>): void {
    const p = this.predator;
    if (!p || !p.active) return;

    if (p.exploded) {
      p.holdAfterBlast -= dt;
      if (p.holdAfterBlast <= 0) {
        this.scene.remove(p.mesh);
        this.predator = null;
      }
      return;
    }

    p.age += dt;
    p.afterburner = input.driftHeld || input.throttle > 0.8;
    const diveSpeed = p.afterburner ? 64 : 26;
    p.vel.y = -diveSpeed;
    // Steer horizontally in top-down camera space!
    p.vel.x = -input.steer * 56;
    p.vel.z = (input.brake > 0.1 ? 45 : 0);

    p.pos.addScaledVector(p.vel, dt);
    p.mesh.position.copy(p.pos);
    p.mesh.rotation.y += dt * 4;
    this.particles.spawn({ pos: p.pos.clone().add(new THREE.Vector3(0, 2, 0)), color: p.afterburner ? 0x38bdf8 : 0xffaa00, size: 0.9, maxAge: 0.25, gravity: 0 });

    const proj = this.spline.projectPoint(p.pos);
    const groundY = proj.center.y + proj.left.y * proj.lateral;
    if (p.pos.y <= groundY + 1.5 || p.age > 4.2) {
      p.exploded = true;
      p.mesh.visible = false;
      this.lightningFlash = 0.85;
      this.camTrauma = 1.0;
      this.input.pulseHaptics(1.0, 350);
      this.itemSystem.explodeAt(new THREE.Vector3(p.pos.x, groundY + 1.0, p.pos.z), 28, this.racers, 'predator');
      const local = this.racers.find((r) => r.isLocal);
      if (local && this.config.mode === 'ONLINE') {
        this.config.onSendNetItem?.({
          kind: 'predator_blast',
          casterId: local.id,
          x: p.pos.x,
          y: groundY + 1.0,
          z: p.pos.z,
        });
      }
      logger.info('COMBAT', `Predator Missile detonated at (${p.pos.x.toFixed(1)}, ${groundY.toFixed(1)}, ${p.pos.z.toFixed(1)})`);
    }
  }

  private updateFreecam(dt: number): void {
    const rotSpeed = 1.65;
    if (this.toolKeys.has('KeyJ')) this.freecamYaw += rotSpeed * dt;
    if (this.toolKeys.has('KeyL')) this.freecamYaw -= rotSpeed * dt;
    if (this.toolKeys.has('KeyI')) this.freecamPitch = Math.min(1.35, this.freecamPitch + rotSpeed * dt);
    if (this.toolKeys.has('KeyK')) this.freecamPitch = Math.max(-1.35, this.freecamPitch - rotSpeed * dt);

    const moveSpeed = (this.toolKeys.has('ShiftLeft') || this.toolKeys.has('ShiftRight') ? 85 : 38) * dt;
    const fx = Math.sin(this.freecamYaw) * Math.cos(this.freecamPitch);
    const fy = Math.sin(this.freecamPitch);
    const fz = Math.cos(this.freecamYaw) * Math.cos(this.freecamPitch);
    const rx = Math.cos(this.freecamYaw);
    const rz = -Math.sin(this.freecamYaw);

    if (this.toolKeys.has('KeyW') || this.toolKeys.has('ArrowUp')) {
      this.freecamPos.x += fx * moveSpeed;
      this.freecamPos.y += fy * moveSpeed;
      this.freecamPos.z += fz * moveSpeed;
    }
    if (this.toolKeys.has('KeyS') || this.toolKeys.has('ArrowDown')) {
      this.freecamPos.x -= fx * moveSpeed;
      this.freecamPos.y -= fy * moveSpeed;
      this.freecamPos.z -= fz * moveSpeed;
    }
    if (this.toolKeys.has('KeyA') || this.toolKeys.has('ArrowLeft')) {
      this.freecamPos.x += rx * moveSpeed;
      this.freecamPos.z += rz * moveSpeed;
    }
    if (this.toolKeys.has('KeyD') || this.toolKeys.has('ArrowRight')) {
      this.freecamPos.x -= rx * moveSpeed;
      this.freecamPos.z -= rz * moveSpeed;
    }
    if (this.toolKeys.has('KeyE')) this.freecamPos.y += moveSpeed;
    if (this.toolKeys.has('KeyQ')) this.freecamPos.y -= moveSpeed;

    this.camera.position.copy(this.freecamPos);
    this.camera.lookAt(
      this.freecamPos.x + fx * 20,
      this.freecamPos.y + fy * 20,
      this.freecamPos.z + fz * 20
    );
  }

  private updateCamera(dt: number, lookBack: boolean): void {
    if (this.freecamActive) {
      return;
    }

    // MW2 Predator Drone Overhead Thermal Camera!
    if (this.predator?.active) {
      const p = this.predator;
      this.camera.position.set(p.pos.x, p.pos.y + 18, p.pos.z + 10);
      this.camera.lookAt(p.pos.x, Math.max(0, p.pos.y - 45), p.pos.z);
      this.camera.fov = p.afterburner ? 72 : 58;
      this.camera.updateProjectionMatrix();
      return;
    }

    const local = this.racers.find((r) => r.isLocal)!;
    const s = this.settings.get();
    const dyn = s.dynamicCamera;
    const shakeScale = s.cameraShakeScale ?? 1.0;

    // Decay trauma
    if (this.camTrauma > 0) this.camTrauma = Math.max(0, this.camTrauma - dt * 1.9);

    if (local.finished) {
      // Celebratory orbit cam
      const ang = local.yaw + this.elapsedClock * 0.9;
      const desired = new THREE.Vector3(
        local.pos.x + Math.sin(ang) * 11,
        local.pos.y + 5.2,
        local.pos.z + Math.cos(ang) * 11
      );
      this.camPos.lerp(desired, Math.min(1, dt * 4));
      this.camLook.lerp(local.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), Math.min(1, dt * 6));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    const dirSign = lookBack ? -1 : 1;
    // Layer 1: speed/boost lag distance + critically damped follow
    const targetLag = dyn ? (local.boostTimer > 0 ? 1.55 : Math.min(0.65, Math.abs(local.speed) * 0.012)) : 0;
    this.camLagDist += (targetLag - this.camLagDist) * Math.min(1, dt * 7);

    // Layer 2: drift look-ahead lateral swing (swings slightly outside drift to open sightline into apex)
    const targetSwing = dyn && local.drifting ? -local.driftDir * 1.65 : 0;
    this.camDriftSwing += (targetSwing - this.camDriftSwing) * Math.min(1, dt * 5.5);

    const dist = (dyn ? (local.gliding ? 11.8 : 9.4) : 9.6) + this.camLagDist;
    const height = dyn ? (local.gliding ? 5.6 : 4.4) : 4.6;
    const backX = -Math.sin(local.yaw) * dist * dirSign;
    const backZ = -Math.cos(local.yaw) * dist * dirSign;
    const rightX = Math.cos(local.yaw);
    const rightZ = -Math.sin(local.yaw);

    const desiredPos = new THREE.Vector3(
      local.pos.x + backX + rightX * this.camDriftSwing,
      local.pos.y + height,
      local.pos.z + backZ + rightZ * this.camDriftSwing
    );
    const desiredLook = new THREE.Vector3(
      local.pos.x + Math.sin(local.yaw) * 6.8 * dirSign,
      local.pos.y + 1.85,
      local.pos.z + Math.cos(local.yaw) * 6.8 * dirSign
    );

    if (!this.camInitialized) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.camInitialized = true;
    } else {
      const follow = Math.min(1, dt * (lookBack ? 18 : 9.0));
      this.camPos.lerp(desiredPos, follow);
      this.camLook.lerp(desiredLook, Math.min(1, dt * 14));
    }

    // Layer 3: surface vibration + trauma impact shake (scaled by cameraShakeScale!)
    const surfaceVib =
      local.grounded && Math.abs(local.speed) > 10
        ? local.lastProjection.surface === 'offroad'
          ? 0.14
          : local.lastProjection.surface === 'curb'
            ? 0.09
            : 0.014
        : 0;
    const traumaAmp = this.camTrauma * this.camTrauma * 0.55;
    const totalShake = (surfaceVib + traumaAmp) * shakeScale;

    this.camera.position.copy(this.camPos);
    if (totalShake > 0.002) {
      this.camera.position.x += Math.sin(this.elapsedClock * 47.3) * totalShake;
      this.camera.position.y += Math.cos(this.elapsedClock * 53.7) * totalShake * 0.8;
    }
    this.camera.lookAt(this.camLook);

    // Pre-Race Grid Sweep Camera (08_02 / 02_05)
    if (
      this.countdownTimer > 0.35 &&
      !this.config.skipCountdown &&
      this.config.mode !== 'SPLIT' &&
      dyn
    ) {
      const tRaw = Math.max(0, Math.min(1, (3.4 - this.countdownTimer) / 3.05));
      const t = tRaw * tRaw * (3 - 2 * tRaw);
      const angle = local.yaw + (1 - t) * 2.25;
      const sweepDist = 11.5 - t * 2.1;
      const sweepH = 3.2 + t * 1.2;
      this.camera.position.set(
        local.pos.x - Math.sin(angle) * sweepDist,
        local.pos.y + sweepH,
        local.pos.z - Math.cos(angle) * sweepDist
      );
      this.camera.lookAt(
        local.pos.x + Math.sin(local.yaw) * (t * 6.5),
        local.pos.y + 1.8,
        local.pos.z + Math.cos(local.yaw) * (t * 6.5)
      );
      this.camera.fov = 56 + t * 4;
      this.camera.updateProjectionMatrix();
      this.camPos.copy(this.camera.position);
      this.camLook.set(
        local.pos.x + Math.sin(local.yaw) * (t * 6.5),
        local.pos.y + 1.8,
        local.pos.z + Math.cos(local.yaw) * (t * 6.5)
      );
      this.camInitialized = true;
      this.postFx?.setOptics(0, 0.14);
      return;
    }

    // Layer 4: smooth velocity-coupled dynamic FOV (60 -> 82 deg for strong speed sensation!)
    const speedNorm = Math.min(1, Math.abs(local.speed) / 55);
    const targetFov = dyn
      ? local.bulletBillTimer > 0
        ? 82
        : local.boostTimer > 0
          ? 78
          : local.gliding
            ? 72
            : 60 + speedNorm * 10
      : 62;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.updateProjectionMatrix();

    // Stage 8 Display Optics: radial chromatic aberration + dynamic vignette
    const boosting = local.boostTimer > 0 || local.starTimer > 0 || local.bulletBillTimer > 0;
    const targetChrom = dyn
      ? ((local.bulletBillTimer > 0 ? 0.0065 : local.boostTimer > 0 ? 0.0042 : 0) + this.camTrauma * 0.005) *
        Math.min(1, shakeScale)
      : 0;
    const targetVig = dyn ? 0.12 + speedNorm * 0.08 + (boosting ? 0.12 : 0) : 0.08;
    this.opticsChromatic += (targetChrom - this.opticsChromatic) * Math.min(1, dt * 10);
    this.opticsVignette += (targetVig - this.opticsVignette) * Math.min(1, dt * 8);
    this.postFx?.setOptics(this.opticsChromatic, this.opticsVignette);
  }

  private updateSecondaryCamera(r: RacerState, cam: THREE.PerspectiveCamera, dt: number, lookBack: boolean): void {
    const dirSign = lookBack ? -1 : 1;
    const dist = r.gliding ? 11.8 : 9.4;
    const height = r.gliding ? 5.6 : 4.4;
    const desiredPos = new THREE.Vector3(
      r.pos.x - Math.sin(r.yaw) * dist * dirSign,
      r.pos.y + height,
      r.pos.z - Math.cos(r.yaw) * dist * dirSign
    );
    const desiredLook = new THREE.Vector3(
      r.pos.x + Math.sin(r.yaw) * 6.8 * dirSign,
      r.pos.y + 1.85,
      r.pos.z + Math.cos(r.yaw) * 6.8 * dirSign
    );
    if (!this.cam2Initialized) {
      this.cam2Pos.copy(desiredPos);
      this.cam2Look.copy(desiredLook);
      this.cam2Initialized = true;
    } else {
      this.cam2Pos.lerp(desiredPos, Math.min(1, dt * (lookBack ? 18 : 9)));
      this.cam2Look.lerp(desiredLook, Math.min(1, dt * 14));
    }
    cam.position.copy(this.cam2Pos);
    cam.lookAt(this.cam2Look);
    const targetFov = r.bulletBillTimer > 0 ? 82 : r.boostTimer > 0 ? 78 : 60 + Math.min(1, Math.abs(r.speed) / 55) * 10;
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 6);
    cam.updateProjectionMatrix();
  }

  // ===== Sandbox / Debug Helpers (F1 Menu) =====
  public giveLocalItem(itemId: ItemId): void {
    const local = this.racers.find((r) => r.isLocal);
    if (!local) return;
    local.rouletteTimer = 0;
    local.heldItem = itemId;
    local.itemCharges = ITEMS[itemId].charges;
    logger.info('SANDBOX', `Gave local player ${ITEMS[itemId].name}`);
  }

  public triggerLocalBoost(): void {
    const local = this.racers.find((r) => r.isLocal);
    if (!local) return;
    triggerBoost(local, 1.8, 0.42, 0x00f5ff);
    this.camTrauma = Math.min(1, this.camTrauma + 0.35);
    this.audio.playBoost('mushroom');
  }

  public toggleBotMode(): boolean {
    this.botMode = !this.botMode;
    bugSnap.telemetry.botMode = this.botMode;
    logger.info('SANDBOX', `Autopilot bot mode -> ${this.botMode}`);
    return this.botMode;
  }

  public warpLocalToGlider(): void {
    const local = this.racers.find((r) => r.isLocal);
    const glider = this.spline.features.find((f) => f.kind === 'glider');
    if (!local || !glider) return;
    const preS = (glider.s - 18 / this.spline.totalLength + 1) % 1;
    const sm = this.spline.sampleAtS(preS);
    local.pos.copy(sm.pos).addScaledVector(sm.up, 0.6);
    local.yaw = Math.atan2(sm.forward.x, sm.forward.z);
    local.speed = 46;
    local.s = preS;
    local.sampleIdx = sm.idx;
    logger.info('SANDBOX', 'Warped local player to glider ramp approach');
  }

  public jumpToFinalLap(): void {
    const local = this.racers.find((r) => r.isLocal);
    if (!local) return;
    local.lap = Math.max(0, this.spline.track.laps - 1);
    this.audio.setFinalLap(true);
    this.audio.playLap(true);
    this.showBanner('FINAL LAP!', '#ff4d6d', 2.0);
  }

  public finishNow(): void {
    const local = this.racers.find((r) => r.isLocal);
    if (!local || local.finished) return;
    local.lap = this.spline.track.laps;
    local.finished = true;
    local.finishTimeMs = Math.max(1000, this.raceTimeMs);
    this.emitResults();
  }

  public getDebugSnapshot(): string {
    const local = this.racers.find((r) => r.isLocal);
    if (!local) return 'No active race';
    const t = bugSnap.telemetry;
    return [
      `Track: ${this.spline.track.id} (${this.config.cc}cc) · Bot: ${this.botMode ? 'ON' : 'OFF'}`,
      `Pos: (${local.pos.x.toFixed(1)}, ${local.pos.y.toFixed(1)}, ${local.pos.z.toFixed(1)})`,
      `Speed: ${local.speed.toFixed(1)} | Max: ${t.maxSpeed.toFixed(1)} | Dist: ${t.distanceTraveled.toFixed(0)}`,
      `Surface: ${local.lastProjection.surface} | DriftT: ${local.driftTier} | Glide: ${local.gliding}`,
      `Susp: ${local.suspOffset.toFixed(3)} | Slip: ${local.slipTimer.toFixed(2)}s`,
      `FPS: ${t.avgFps} | P95: ${t.p95Ms}ms | NaNs: ${t.nanCount}`,
    ].join('\n');
  }

  private showBanner(text: string, color: string, duration: number): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerCompact = false;
    this.bannerTimer = duration;
  }

  private emitResults(): void {
    this.resultsEmitted = true;
    const local = this.racers.find((r) => r.isLocal)!;

    // Estimate finish times for unfinished AI so podium populates immediately
    const sorted = [...this.racers].sort((a, b) => b.totalProgress - a.totalProgress);
    const rows: RacerFinishRow[] = sorted.map((r, idx) => {
      let timeMs = r.finished ? r.finishTimeMs : local.finishTimeMs + (idx - (local.rank - 1)) * 2350 + Math.round(Math.random() * 800);
      if (timeMs < local.finishTimeMs && !r.finished) timeMs = local.finishTimeMs + 400 + idx * 600;
      const bestLap = r.bestLapMs > 0 ? r.bestLapMs : Math.round(timeMs / this.spline.track.laps);
      return {
        id: r.id,
        name: r.name,
        loadout: r.loadout,
        rank: idx + 1,
        timeMs: Math.round(timeMs),
        bestLapMs: Math.round(bestLap),
        isLocal: r.isLocal,
        isRemote: r.isRemote,
        isAI: r.isAI,
        lapTimesMs: r.lapTimesMs,
      };
    });

    const lbRes = this.leaderboards.submitResult({
      trackId: this.config.trackId,
      playerName: this.config.localName,
      timeMs: local.finishTimeMs,
      bestLapMs: local.bestLapMs || Math.round(local.finishTimeMs / this.spline.track.laps),
      loadout: this.config.localLoadout,
      cc: this.config.cc,
      mode: this.config.mode === 'SPLIT' ? 'VS' : this.config.mode,
    });

    if (this.config.mode === 'TT' && this.ghostRecordSamples.length > 10) {
      this.leaderboards.saveGhostIfBest({
        trackId: this.config.trackId,
        cc: this.config.cc,
        playerName: this.config.localName,
        timeMs: Math.round(local.finishTimeMs),
        loadout: this.config.localLoadout,
        samples: this.ghostRecordSamples,
      });
    }

    this.config.onFinishRace({
      trackId: this.config.trackId,
      cc: this.config.cc,
      mode: this.config.mode === 'SPLIT' ? 'VS' : this.config.mode,
      rows,
      isNewBest: lbRes.isNewBest,
      leaderboardRank: lbRes.rank,
    });
  }

  private emitHUD(): void {
    const local = this.racers.find((r) => r.isLocal)!;
    const s = this.settings.get();
    let countdownLabel = '';
    if (this.countdownTimer > 2.4) countdownLabel = '3';
    else if (this.countdownTimer > 1.4) countdownLabel = '2';
    else if (this.countdownTimer > 0.4) countdownLabel = '1';
    else if (this.countdownTimer > 0) countdownLabel = 'GO!';

    let predatorHud: HUDState['predator'] = null;
    if (this.predator?.active && !this.predator.exploded) {
      const targets: PredatorTargetBox[] = [];
      for (const r of this.racers) {
        if (r.isLocal) continue;
        const v = r.pos.clone().project(this.camera);
        if (v.z >= -1 && v.z <= 1) {
          targets.push({
            xPct: (v.x * 0.5 + 0.5) * 100,
            yPct: (-v.y * 0.5 + 0.5) * 100,
            name: r.name,
          });
        }
      }
      const proj = this.spline.projectPoint(this.predator.pos);
      const alt = Math.max(0, Math.round(this.predator.pos.y - proj.center.y));
      predatorHud = {
        active: true,
        altitudeM: alt,
        afterburner: this.predator.afterburner,
        targets,
      };
    }

    // First-60-seconds smart micro-prompt queue (08_02)
    let tipText = '';
    if (s.showHints && !this.botMode && this.config.mode !== 'SPLIT' && !this.predator?.active && !this.photoModeActive) {
      const tryTip = (key: string, text: string, dur = 3.6) => {
        if (this.shownTips.has(key)) return;
        this.shownTips.add(key);
        this.activeTipText = text;
        this.activeTipTimer = dur;
      };
      if (this.countdownTimer > 0.8 && this.countdownTimer < 2.9) {
        tryTip('rocket_start', '🚀 ROCKET START: Hold W right as "2" fades!', 2.4);
      } else if (this.raceTimeMs > 2500 && this.raceTimeMs < 9000) {
        tryTip('drift_boost', '🔥 DRIFT BOOST: Hold SPACE while turning — release on sparks!', 3.8);
      } else if (local.heldItem && ITEMS[local.heldItem]?.canTrail) {
        tryTip('rear_shield', '🛡 REAR SHIELD: Hold E to trail behind your kart & block shells!', 3.8);
      } else if (local.gliding) {
        tryTip('glider_pitch', '🪂 GLIDER PITCH: Hold S to float higher, W to dive faster!', 3.6);
      } else if (local.antiGrav) {
        tryTip('anti_grav', '⚡ ANTI-GRAVITY: Bump rivals for a SPIN BOOST!', 3.4);
      }
      if (this.activeTipTimer > 0) {
        this.activeTipTimer = Math.max(0, this.activeTipTimer - 1 / 60);
        tipText = this.activeTipText;
      }
    }

    const local2 = this.racers.find((r) => r.id === 'local2');
    this.config.onHUDUpdate?.({
      track: this.spline.track,
      spline: this.spline,
      racers: this.racers,
      local,
      local2,
      splitScreen: this.config.mode === 'SPLIT',
      speedKmh2: local2 ? Math.round(Math.abs(local2.speed) * 3.15) : undefined,
      mirrorEnabled: this.mirrorEnabled && this.config.mode !== 'SPLIT' && !this.predator?.active,
      raceTimeMs: this.raceTimeMs,
      countdownLabel,
      bannerText: this.bannerText,
      bannerColor: this.bannerColor,
      bannerCompact: this.bannerCompact,
      speedKmh: Math.round(Math.abs(local.speed) * 3.15),
      boosting: local.boostTimer > 0 || local.starTimer > 0,
      incomingShell: this.itemSystem.isShellIncomingFor(local),
      inkAlpha: Math.min(1, local.inkTimer / 1.5),
      lightningFlash: this.lightningFlash,
      paused: this.paused,
      muted: s.muted,
      showMinimap: s.showMinimap,
      showSpeedometer: s.showSpeedometer,
      predator: predatorHud,
      tipText,
      photoMode: this.photoModeActive,
      reduceFlashes: s.reduceFlashes,
      inputDevice: this.input.lastDevice,
      netHealth: this.config.getNetHealth?.(),
    });
  }

  public dispose(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onToolKeyDown);
    window.removeEventListener('keyup', this.onToolKeyUp);
    document.body.classList.remove('photo-mode');
    this.scene.overrideMaterial = null;
    if (this.debugGizmoGroup) {
      this.scene.remove(this.debugGizmoGroup);
      this.debugGizmoGroup = null;
    }
    this.normalOverrideMat?.dispose();
    this.wireOverrideMat?.dispose();
    this.audio.stopEngine();
    this.audio.setMusicOverride(null);
    this.audio.setFinalLap(false);
    this.events.clear();
    this.input.dispose();
    this.itemSystem.clear();
    this.builtTrack.dispose();
    this.particles.dispose();
    this.skidMarks.dispose();
    this.weather?.dispose();
    this.weather = null;
    this.postFx?.dispose();
    this.postFx = null;
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
