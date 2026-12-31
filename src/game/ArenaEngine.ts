import * as THREE from 'three';
import { Loadout, buildAIRivalLoadouts, getCharacter } from '../data/roster';
import { AudioEngine } from '../audio/AudioEngine';
import { logger } from '../debug/Logger';
import { bugSnap } from '../debug/BugSnap';
import { SettingsStore } from '../storage/SettingsStore';
import {
  ARENA_HALF_L,
  ARENA_HALF_W,
  ARENA_HEIGHT,
  ARENA_THEMES,
  ArenaThemeId,
  BALL_RADIUS,
  BuiltArena,
  CORNER_BEVEL,
  GOAL_DEPTH,
  GOAL_H,
  GOAL_HALF_W,
  WALL_CURVE_R,
  buildArenaScene,
  getArenaTheme,
} from '../rendering/ArenaBuilder';
import type { NetArenaCarState, NetArenaState, NetHealth } from '../net/MultiplayerManager';
import { applyRadialDeadzone } from './InputManager';
import { BuiltKart, buildKartMesh } from '../rendering/KartBuilder';
import { ParticleSystem } from '../rendering/ParticleSystem';
import { PostFXPipeline } from '../rendering/PostFX';
import { createSafeWebGLRenderer } from '../rendering/WebGLUtils';
import { applyProceduralEnvironment } from '../rendering/MaterialLibrary';

/** Fixed-size additive ribbon trail (zero per-frame geometry allocations). */
class RibbonTrail {
  public readonly mesh: THREE.Mesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly maxPts: number;
  private readonly halfWidth: number;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly pts: THREE.Vector3[] = [];
  private readonly baseColor = new THREE.Color(0xffffff);
  private readonly tmpSide = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly camUp = new THREE.Vector3();

  constructor(maxPts = 18, halfWidth = 0.75, colorHex = 0xffffff, opacity = 0.7) {
    this.maxPts = maxPts;
    this.halfWidth = halfWidth;
    this.baseColor.setHex(colorHex);
    this.positions = new Float32Array(maxPts * 2 * 3);
    this.colors = new Float32Array(maxPts * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < maxPts - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geo.setIndex(indices);
    this.mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  public setColor(hex: number): void {
    this.baseColor.setHex(hex);
  }

  public reset(): void {
    this.pts.length = 0;
    this.mesh.visible = false;
  }

  public push(pos: THREE.Vector3, active: boolean, camPos?: THREE.Vector3): void {
    if (active) {
      this.pts.unshift(pos.clone());
      if (this.pts.length > this.maxPts) this.pts.pop();
    } else if (this.pts.length > 0) {
      this.pts.pop();
    }
    const n = this.pts.length;
    if (n < 2) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    for (let i = 0; i < this.maxPts; i++) {
      const idx = Math.min(i, n - 1);
      const p = this.pts[idx];
      const next = this.pts[Math.min(idx + 1, n - 1)];
      const prev = this.pts[Math.max(idx - 1, 0)];
      this.tmpDir.subVectors(prev, next);
      if (this.tmpDir.lengthSq() < 0.0001) this.tmpDir.set(0, 0, 1);
      else this.tmpDir.normalize();

      if (camPos) {
        this.camUp.subVectors(camPos, p).normalize();
        this.tmpSide.crossVectors(this.tmpDir, this.camUp);
      } else {
        this.tmpSide.crossVectors(this.tmpDir, this.tmpUp);
      }
      if (this.tmpSide.lengthSq() < 0.0001) this.tmpSide.set(1, 0, 0);
      else this.tmpSide.normalize();

      const t = 1 - i / Math.max(1, n - 1);
      const w = this.halfWidth * t;
      const v0 = i * 6;
      this.positions[v0] = p.x + this.tmpSide.x * w;
      this.positions[v0 + 1] = p.y + this.tmpSide.y * w;
      this.positions[v0 + 2] = p.z + this.tmpSide.z * w;
      this.positions[v0 + 3] = p.x - this.tmpSide.x * w;
      this.positions[v0 + 4] = p.y - this.tmpSide.y * w;
      this.positions[v0 + 5] = p.z - this.tmpSide.z * w;

      const fade = i < n ? t * t : 0;
      const cr = this.baseColor.r * fade;
      const cg = this.baseColor.g * fade;
      const cb = this.baseColor.b * fade;
      this.colors[v0] = cr;
      this.colors[v0 + 1] = cg;
      this.colors[v0 + 2] = cb;
      this.colors[v0 + 3] = cr;
      this.colors[v0 + 4] = cg;
      this.colors[v0 + 5] = cb;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}

export type ArenaDifficulty = 'rookie' | 'pro' | 'allstar';
export type ArenaTeam = 'blue' | 'orange';

export interface ArenaOnlineParticipant {
  id: string;
  name: string;
  team: ArenaTeam;
  loadout: Loadout;
  isLocal: boolean;
  isAI: boolean;
  isRemote: boolean;
}

export interface ArenaOnlineConfig {
  localId: string;
  isHost: boolean;
  participants: ArenaOnlineParticipant[];
  onSendArenaState?: (s: NetArenaState) => void;
  onSendArenaCar?: (c: NetArenaCarState) => void;
  onSendArenaFinish?: (res: ArenaMatchResult) => void;
}

export interface ArenaConfig {
  teamSize: 0 | 1 | 2 | 3; // 0 = Free Play
  matchSeconds: number;
  difficulty: ArenaDifficulty;
  localLoadout: Loadout;
  localName: string;
  themeId?: ArenaThemeId;
  online?: ArenaOnlineConfig;
  botMode?: boolean;
  skipCountdown?: boolean;
  getNetHealth?: () => NetHealth;
  onHUDUpdate?: (hud: ArenaHUDState) => void;
  onMatchEnd?: (result: ArenaMatchResult) => void;
  onFatalError?: (msg: string) => void;
}

export interface ArenaMatchResult {
  blueScore: number;
  orangeScore: number;
  playerGoals: number;
  playerShots: number;
  playerSaves: number;
  overtime: boolean;
  won: boolean;
}

export interface ArenaHUDState {
  blueScore: number;
  orangeScore: number;
  timeRemainingSec: number;
  overtime: boolean;
  boost: number;
  ballCam: boolean;
  countdownLabel: string;
  goalBanner: string;
  goalColor: string;
  goalSub: string;
  speedKmh: number;
  paused: boolean;
  freePlay: boolean;
  themeName?: string;
  inputDevice?: 'keyboard' | 'gamepad';
  netHealth?: NetHealth;
}

interface ArenaCar {
  id: string;
  name: string;
  team: ArenaTeam;
  isLocal: boolean;
  isAI: boolean;
  isRemote?: boolean;
  netTarget?: NetArenaCarState;
  loadout: Loadout;
  mesh: BuiltKart;
  trail: RibbonTrail;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpsLeft: number;
  airTime: number;
  flipTimer: number;
  flipAxisX: number;
  flipAxisZ: number;
  boost: number; // 0..100
  boosting: boolean;
  powersliding: boolean;
  wheelSpin: number;
  visualSteer: number;
  goals: number;
  shots: number;
  saves: number;
}

interface ArenaInputState {
  throttle: number;
  brake: number;
  steer: number; // +1 left, -1 right
  pitchInput: number; // +1 forward/nose-down, -1 back/nose-up (aerials & dodge-flips)
  jumpJust: boolean;
  boostHeld: boolean;
  powerslide: boolean;
}

const BLUE_HEX = 0x38bdf8;
const ORANGE_HEX = 0xfb923c;
const FIXED_DT = 1 / 60;

export class ArenaEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private postFX: PostFXPipeline;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private arena: BuiltArena;
  private particles: ParticleSystem;
  private ballTrail: RibbonTrail;
  private ballArrow: THREE.Mesh;
  private supersonicRing: THREE.Mesh;
  private supersonicRingTimer = 0;
  private wasLocalSupersonic = false;
  private goalShockwave: THREE.Mesh;
  private goalShockwaveTimer = 0;
  private audio: AudioEngine;
  private settings: SettingsStore;
  private config: ArenaConfig;

  private cars: ArenaCar[] = [];
  private ballPos = new THREE.Vector3(0, BALL_RADIUS, 0);
  private ballVel = new THREE.Vector3();
  private ballAngVel = new THREE.Vector3();
  private ballLastTeam: ArenaTeam | null = null;
  private ballLastTouchedBy = '';
  private activeThemeId: ArenaThemeId = 'cyber_dome';
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private pendingBallImpulse: [number, number, number] | null = null;
  private lastNetArenaMs = 0;
  private netBallTarget: { x: number; y: number; z: number; vx: number; vy: number; vz: number } | null = null;

  private blueScore = 0;
  private orangeScore = 0;
  private timeRemaining: number;
  private overtime = false;
  private zeroSecondLive = false;
  private countdownTimer = 3.2;
  private lastCountdownStage = 4;
  private goalPauseTimer = 0;
  private goalBanner = '';
  private goalColor = '#38bdf8';
  private goalSub = '';
  private matchEnded = false;
  private paused = false;
  private ballCam = true;
  private botMode = false;

  private keys = new Set<string>();
  private jumpQueued = false;
  private rmbBoost = false;
  private prevGpButtons = new Set<number>();
  private gpInput = { throttle: 0, brake: 0, steer: 0, pitch: 0, boostHeld: false, powerslide: false };
  private lastDevice: 'keyboard' | 'gamepad' = 'keyboard';

  private running = false;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private simAccumulator = 0;
  private elapsedClock = 0;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camInitialized = false;
  private camTrauma = 0;
  private totalDistance = 0;

  constructor(
    container: HTMLElement,
    audio: AudioEngine,
    settings: SettingsStore,
    config: ArenaConfig
  ) {
    this.container = container;
    this.audio = audio;
    this.settings = settings;
    this.config = config;
    this.timeRemaining = config.matchSeconds;
    this.botMode = Boolean(config.botMode);

    const s = settings.get();
    const glRes = createSafeWebGLRenderer({
      antialias: s.graphicsQuality !== 'low',
      alpha: false,
      label: 'TurboStrikeArena',
    });
    if (!glRes.renderer) {
      const msg = glRes.error ?? 'WebGL unavailable for Turbo Strike Arena';
      config.onFatalError?.(msg);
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
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    this.activeThemeId = config.themeId ?? 'cyber_dome';
    const td = getArenaTheme(this.activeThemeId);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(td.fogColor, 0.0014);
    applyProceduralEnvironment(this.renderer, this.scene, 'arena');

    this.camera = new THREE.PerspectiveCamera(
      70,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      700
    );

    this.postFX = new PostFXPipeline(this.renderer, this.scene, this.camera, {
      bloomStrength: 0.4,
      bloomRadius: 0.52,
      bloomThreshold: 0.84,
      enabled: !isUltra && s.graphicsQuality !== 'low',
    });

    // Theme-matched stadium lighting
    this.hemiLight = new THREE.HemisphereLight(td.hemiSky, td.hemiGround, 1.3);
    this.scene.add(this.hemiLight);
    const key = new THREE.DirectionalLight(td.sunColor, td.sunInt);
    key.position.set(50, 95, 40);
    if (this.renderer.shadowMap.enabled) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      const d = 95;
      key.shadow.camera.left = -d;
      key.shadow.camera.right = d;
      key.shadow.camera.top = d;
      key.shadow.camera.bottom = -d;
    }
    this.scene.add(key);
    this.keyLight = key;

    const blueLight = new THREE.PointLight(td.railBlue, 40, 120);
    blueLight.position.set(0, 18, -ARENA_HALF_L + 10);
    const orangeLight = new THREE.PointLight(td.railOrange, 40, 120);
    orangeLight.position.set(0, 18, ARENA_HALF_L - 10);
    this.scene.add(blueLight, orangeLight);

    this.arena = buildArenaScene(this.activeThemeId);
    this.scene.add(this.arena.group);

    this.particles = new ParticleSystem(360);
    this.particles.setEnabled(s.particles);
    this.scene.add(this.particles.mesh);

    // Volumetric glowing ball ribbon trail
    this.ballTrail = new RibbonTrail(20, 2.2, 0xe0f2fe, 0.58);
    this.scene.add(this.ballTrail.mesh);

    // 3D Floating Ball Direction Chevron (shown when Ball Cam is OFF)
    const arrowShape = new THREE.ConeGeometry(0.65, 1.85, 4);
    arrowShape.rotateX(Math.PI * 0.5);
    this.ballArrow = new THREE.Mesh(
      arrowShape,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 })
    );
    this.ballArrow.visible = false;
    this.scene.add(this.ballArrow);

    // Supersonic shockwave ring pulse
    this.supersonicRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.22, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.supersonicRing.visible = false;
    this.scene.add(this.supersonicRing);

    // Expanding translucent goal explosion shockwave sphere
    this.goalShockwave = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    this.goalShockwave.visible = false;
    this.scene.add(this.goalShockwave);

    this.spawnTeams();
    this.resetKickoff(true);

    if (config.skipCountdown) {
      this.countdownTimer = 0;
      this.lastCountdownStage = 0;
    }

    bugSnap.resetRaceMetrics('turbo_strike_arena', `ARENA_${config.teamSize}v${config.teamSize}`, 150, this.botMode);
    bugSnap.setStateProvider(() => ({
      screen: 'arena',
      trackId: 'turbo_strike_arena',
      mode: 'ARENA',
      cc: 150,
      botMode: this.botMode,
      canvas: this.renderer.domElement,
    }));

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);

    this.audio.playMusic('arena', false);
    this.audio.startEngine();
    logger.info('ARENA', `Turbo Strike started (${config.teamSize === 0 ? 'Free Play' : `${config.teamSize}v${config.teamSize}`}, ${config.matchSeconds}s, ${config.difficulty})`);
  }

  private spawnTeams(): void {
    const rivalPool = buildAIRivalLoadouts(this.config.localLoadout, 7);
    let rIdx = 0;

    const addCar = (id: string, name: string, team: ArenaTeam, isLocal: boolean, isAI: boolean, loadout: Loadout) => {
      const mesh = buildKartMesh(loadout);
      mesh.setTeamRingColor(team === 'blue' ? BLUE_HEX : ORANGE_HEX);
      this.scene.add(mesh.root);
      const trail = new RibbonTrail(16, 0.72, team === 'blue' ? 0x38bdf8 : 0xfb923c, 0.78);
      this.scene.add(trail.mesh);
      this.cars.push({
        id,
        name,
        team,
        isLocal,
        isAI,
        loadout,
        mesh,
        trail,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        yaw: team === 'blue' ? 0 : Math.PI,
        pitch: 0,
        roll: 0,
        grounded: true,
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        jumpsLeft: 2,
        airTime: 0,
        flipTimer: 0,
        flipAxisX: 0,
        flipAxisZ: 0,
        boost: this.config.teamSize === 0 ? 100 : 33,
        boosting: false,
        powersliding: false,
        wheelSpin: 0,
        visualSteer: 0,
        goals: 0,
        shots: 0,
        saves: 0,
      });
    };

    if (this.config.online && this.config.online.participants.length > 0) {
      for (const p of this.config.online.participants) {
        addCar(p.id, p.name, p.team, p.isLocal, p.isAI, p.loadout);
        const added = this.cars[this.cars.length - 1];
        added.isRemote = p.isRemote;
      }
      return;
    }

    // Local player always on Blue team
    addCar('local', this.config.localName, 'blue', true, false, this.config.localLoadout);

    if (this.config.teamSize > 0) {
      // Extra Blue teammates
      for (let i = 1; i < this.config.teamSize; i++) {
        const ld = rivalPool[rIdx++];
        addCar(`blue_${i}`, getCharacter(ld.characterId).name, 'blue', false, true, ld);
      }
      // Orange opponents
      for (let i = 0; i < this.config.teamSize; i++) {
        const ld = rivalPool[rIdx++];
        addCar(`orange_${i}`, getCharacter(ld.characterId).name, 'orange', false, true, ld);
      }
    }
  }

  private resetKickoff(initial = false): void {
    this.ballPos.set(0, BALL_RADIUS, 0);
    this.ballVel.set(0, 0, 0);
    this.ballAngVel.set(0, 0, 0);
    this.ballLastTeam = null;
    this.ballLastTouchedBy = '';
    this.arena.setBallTeamColor(0xe0f2fe);
    this.ballTrail.reset();
    this.ballTrail.setColor(0xe0f2fe);
    this.wasLocalSupersonic = false;

    const blueSlots: Array<[number, number, number]> = [
      [0, -48, 0],
      [-22, -38, 0.25],
      [22, -38, -0.25],
    ];
    const orangeSlots: Array<[number, number, number]> = [
      [0, 48, Math.PI],
      [22, 38, Math.PI + 0.25],
      [-22, 38, Math.PI - 0.25],
    ];

    let bIdx = 0;
    let oIdx = 0;
    for (const c of this.cars) {
      const slot = c.team === 'blue' ? blueSlots[bIdx++ % 3] : orangeSlots[oIdx++ % 3];
      c.pos.set(slot[0], 0.1, slot[1]);
      c.vel.set(0, 0, 0);
      c.yaw = slot[2];
      c.pitch = 0;
      c.roll = 0;
      c.grounded = true;
      c.jumpsLeft = 2;
      c.airTime = 0;
      c.flipTimer = 0;
      c.boost = this.config.teamSize === 0 ? 100 : 33;
      c.boosting = false;
      c.trail.reset();
    }

    if (!initial) {
      this.countdownTimer = 2.6;
      this.lastCountdownStage = 3;
      for (const pad of this.arena.boostPads) {
        pad.active = true;
        pad.respawnTimer = 0;
      }
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Space' && !this.keys.has('Space')) {
      this.jumpQueued = true;
    }
    this.lastDevice = 'keyboard';
    if ((e.code === 'KeyC' || e.code === 'Tab') && !this.keys.has(e.code)) {
      this.ballCam = !this.ballCam;
      this.audio.playUI('click');
    }
    if (e.code === 'KeyB' && !this.keys.has('KeyB')) {
      this.cycleTheme();
    }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !this.keys.has(e.code)) {
      this.togglePause();
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.button === 2) this.rmbBoost = true;
  };
  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 2) this.rmbBoost = false;
  };
  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onBlur = () => {
    this.keys.clear();
    this.rmbBoost = false;
  };

  private getActiveGamepad(): Gamepad | null {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (p && p.connected) return p;
    }
    return pads[0] ?? null;
  }

  private pulseHaptics(strength = 0.5, durationMs = 110): void {
    if (!this.settings.get().haptics) return;
    const pad = this.getActiveGamepad() as (Gamepad & {
      vibrationActuator?: { playEffect?: (type: string, params: Record<string, number>) => Promise<string> };
    }) | null;
    if (pad?.vibrationActuator?.playEffect) {
      pad.vibrationActuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: durationMs,
        weakMagnitude: Math.min(1, strength * 0.7),
        strongMagnitude: Math.min(1, strength),
      }).catch(() => {});
    }
  }

  private pollGamepadFrame(): void {
    const pad = this.getActiveGamepad();
    if (!pad) {
      this.gpInput.throttle = 0;
      this.gpInput.brake = 0;
      this.gpInput.steer = 0;
      this.gpInput.pitch = 0;
      this.gpInput.boostHeld = false;
      this.gpInput.powerslide = false;
      this.prevGpButtons.clear();
      return;
    }

    const btnJust = (idx: number, pressed: boolean): boolean => {
      const prev = this.prevGpButtons.has(idx);
      if (pressed) this.prevGpButtons.add(idx);
      else this.prevGpButtons.delete(idx);
      return pressed && !prev;
    };

    const [stickX, stickY] = applyRadialDeadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, this.settings.get().gamepadDeadzone);

    let steer = stickX !== 0 ? -stickX : 0;
    if (pad.buttons[14]?.pressed) steer = 1;
    if (pad.buttons[15]?.pressed) steer = -1;

    let pitch = stickY !== 0 ? -stickY : 0;
    if (pad.buttons[12]?.pressed) pitch = 1;
    if (pad.buttons[13]?.pressed) pitch = -1;

    const rtBtn = pad.buttons[7];
    const rtVal = rtBtn?.value ?? 0;
    const throttle = rtVal > 0.08 ? rtVal : rtBtn?.pressed ? 1 : 0;

    const ltBtn = pad.buttons[6];
    const ltVal = ltBtn?.value ?? 0;
    const brake = ltVal > 0.08 ? ltVal : ltBtn?.pressed ? 1 : 0;

    if (steer !== 0 || pitch !== 0 || throttle > 0 || brake > 0 || pad.buttons.some((b) => b?.pressed)) {
      this.lastDevice = 'gamepad';
    }

    const aPressed = Boolean(pad.buttons[0]?.pressed); // Jump / Flip
    const bPressed = Boolean(pad.buttons[1]?.pressed); // Boost
    const xPressed = Boolean(pad.buttons[2]?.pressed); // Powerslide / Drift
    const yPressed = Boolean(pad.buttons[3]?.pressed); // Ball Cam
    const lbPressed = Boolean(pad.buttons[4]?.pressed); // Powerslide / Drift
    const rbPressed = Boolean(pad.buttons[5]?.pressed); // Boost
    const backPressed = Boolean(pad.buttons[8]?.pressed); // Cycle Stadium
    const startPressed = Boolean(pad.buttons[9]?.pressed); // Pause / Unpause

    if (btnJust(9, startPressed)) {
      this.togglePause();
    }
    if (!this.paused) {
      if (btnJust(0, aPressed)) {
        this.jumpQueued = true;
      }
      if (btnJust(3, yPressed)) {
        this.ballCam = !this.ballCam;
        this.audio.playUI('click');
      }
      if (btnJust(8, backPressed)) {
        this.cycleTheme();
      }
    } else {
      btnJust(0, aPressed);
      btnJust(3, yPressed);
      btnJust(8, backPressed);
    }

    this.gpInput.throttle = throttle;
    this.gpInput.brake = brake;
    this.gpInput.steer = steer;
    this.gpInput.pitch = pitch;
    this.gpInput.boostHeld = bPressed || rbPressed;
    this.gpInput.powerslide = xPressed || lbPressed;
  }

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postFX.setSize(w, h);
  };

  public cycleTheme(): ArenaThemeId {
    const idx = ARENA_THEMES.findIndex((t) => t.id === this.activeThemeId);
    const next = ARENA_THEMES[(idx + 1) % ARENA_THEMES.length];
    this.activeThemeId = next.id;
    this.scene.remove(this.arena.group);
    this.arena.dispose();
    this.arena = buildArenaScene(next.id);
    this.scene.add(this.arena.group);
    this.scene.fog = new THREE.FogExp2(next.fogColor, 0.0014);
    this.hemiLight.color.setHex(next.hemiSky);
    this.hemiLight.groundColor.setHex(next.hemiGround);
    this.keyLight.color.setHex(next.sunColor);
    this.keyLight.intensity = next.sunInt;
    this.audio.playUI('select');
    return next.id;
  }

  public applyRemoteArenaState(st: NetArenaState): void {
    if (!this.config.online || this.config.online.isHost) return;
    this.netBallTarget = { x: st.bx, y: st.by, z: st.bz, vx: st.bvx, vy: st.bvy, vz: st.bvz };
    this.blueScore = st.blueScore;
    this.orangeScore = st.orangeScore;
    this.timeRemaining = st.timeRemaining;
    this.overtime = st.overtime;
    for (const cs of st.cars) {
      const car = this.cars.find((c) => c.id === cs.id);
      if (!car || car.isLocal) continue;
      car.netTarget = cs;
    }
  }

  public applyRemoteArenaCar(cs: NetArenaCarState): void {
    const car = this.cars.find((c) => c.id === cs.id);
    if (car && !car.isLocal) car.netTarget = cs;
    if (this.config.online?.isHost && cs.ballImpulse) {
      this.ballVel.x += cs.ballImpulse[0];
      this.ballVel.y += cs.ballImpulse[1];
      this.ballVel.z += cs.ballImpulse[2];
      this.ballVel.clampLength(0, 88);
    }
  }

  public togglePause(): void {
    if (this.matchEnded || this.config.online) return;
    this.paused = !this.paused;
  }
  public setPaused(p: boolean): void {
    this.paused = p;
  }
  public toggleBotMode(): boolean {
    this.botMode = !this.botMode;
    bugSnap.telemetry.botMode = this.botMode;
    return this.botMode;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private loop = (now: number) => {
    if (!this.running) return;
    try {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const frameDt = Math.min(0.08, Math.max(0.001, rawDt));

      this.pollGamepadFrame();

      if (!this.paused) {
        const timeScale = this.goalPauseTimer > 0 ? 0.35 : 1.0;
        this.simAccumulator += frameDt * timeScale;
        let steps = 0;
        while (this.simAccumulator >= FIXED_DT && steps < 4) {
          this.elapsedClock += FIXED_DT;
          this.stepSim(FIXED_DT);
          this.simAccumulator -= FIXED_DT;
          steps++;
        }
        if (steps === 4) this.simAccumulator = 0;
      } else {
        this.audio.updateEngine(0, false, false, true);
      }

      const local = this.cars.find((c) => c.isLocal)!;
      bugSnap.recordFrame({
        dtMs: frameDt * 1000,
        screen: 'arena',
        x: local.pos.x,
        y: local.pos.y,
        z: local.pos.z,
        yaw: local.yaw,
        speed: local.vel.length(),
        lap: 1,
        s: 0,
        rank: 1,
        surface: local.grounded ? 'turf' : 'air',
        driftTier: 0,
        gliding: false,
        distanceTraveled: this.totalDistance,
        coins: Math.round(local.boost),
      });

      this.updateCamera(frameDt);
      const isSupersonic = local.vel.length() >= 55;
      this.postFX.setOptics(isSupersonic || this.camTrauma > 0.2 ? 0.0032 : 0.0005, 0.13);
      this.postFX.render();
      this.emitHUD();

      this.rafId = requestAnimationFrame(this.loop);
    } catch (err) {
      this.running = false;
      logger.error('ARENA', 'Turbo Strike render loop crashed', err);
      this.config.onFatalError?.(err instanceof Error ? err.message : String(err));
    }
  };

  private pollLocalInput(): ArenaInputState {
    const k = this.keys;
    const kbThrottle = k.has('KeyW') || k.has('ArrowUp') ? 1 : 0;
    const kbBrake = k.has('KeyS') || k.has('ArrowDown') ? 1 : 0;
    const kbSteer = (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) - (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0);
    const kbBoost = this.rmbBoost || k.has('KeyE') || k.has('KeyX') || k.has('Enter');
    const kbPowerslide = k.has('ShiftLeft') || k.has('ShiftRight');

    let throttle = Math.max(kbThrottle, this.gpInput.throttle);
    const brake = Math.max(kbBrake, this.gpInput.brake);
    if (this.settings.get().autoAccelerate && brake < 0.08) {
      throttle = Math.max(throttle, 1);
    }
    const steer = this.gpInput.steer !== 0 ? this.gpInput.steer : kbSteer;
    const pitchInput = this.gpInput.pitch !== 0 ? this.gpInput.pitch : kbThrottle - kbBrake;
    const boostHeld = kbBoost || this.gpInput.boostHeld;
    const powerslide = kbPowerslide || this.gpInput.powerslide;
    const jumpJust = this.jumpQueued;
    this.jumpQueued = false;
    return { throttle, brake, steer, pitchInput, jumpJust, boostHeld, powerslide };
  }

  private computeAIInput(car: ArenaCar): ArenaInputState {
    if (this.countdownTimer > 0) {
      return { throttle: 0, brake: 0, steer: 0, pitchInput: 0, jumpJust: false, boostHeld: false, powerslide: false };
    }

    const oppGoalZ = car.team === 'blue' ? ARENA_HALF_L : -ARENA_HALF_L;
    const ownGoalZ = -oppGoalZ;
    const skillMult = this.config.difficulty === 'allstar' ? 1.05 : this.config.difficulty === 'pro' ? 0.92 : 0.78;

    // Multi-role assignment among teammates
    const mates = this.cars.filter((c) => c.team === car.team);
    const sortedByDist = [...mates].sort(
      (a, b) => a.pos.distanceToSquared(this.ballPos) - b.pos.distanceToSquared(this.ballPos)
    );
    const roleIdx = sortedByDist.findIndex((c) => c.id === car.id);

    let target = new THREE.Vector3();
    if (roleIdx === 0) {
      // STRIKER: approach behind the ball aligned toward opponent's goal!
      const dirToGoal = new THREE.Vector3(0 - this.ballPos.x, 0, oppGoalZ - this.ballPos.z).normalize();
      target.copy(this.ballPos).addScaledVector(dirToGoal, -6.5);
      // Once lined up behind, drive straight through the ball!
      if (car.pos.distanceTo(this.ballPos) < 12) target.copy(this.ballPos);
    } else if (roleIdx === 1) {
      // DEFENDER: stay between ball & own goal
      target.set(this.ballPos.x * 0.45, 0, (this.ballPos.z + ownGoalZ) * 0.5);
    } else {
      // SUPPORT: hover midfield slightly behind striker
      target.set(this.ballPos.x * 0.65, 0, this.ballPos.z - Math.sign(oppGoalZ) * 24);
    }

    const dx = target.x - car.pos.x;
    const dz = target.z - car.pos.z;
    const desiredYaw = Math.atan2(dx, dz);
    let diff = desiredYaw - car.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const steer = Math.max(-1, Math.min(1, diff * 2.6));
    const closeToBall = car.pos.distanceTo(this.ballPos) < 11.5 && Math.abs(diff) < 0.45;
    const boostHeld = car.boost > 10 && (Math.abs(diff) < 0.35 && car.pos.distanceTo(target) > 16);
    const jumpJust = closeToBall && this.ballPos.y > 4.2 && this.ballPos.y < 14 && car.grounded;

    return {
      throttle: skillMult,
      brake: 0,
      steer,
      pitchInput: skillMult,
      jumpJust,
      boostHeld,
      powerslide: Math.abs(diff) > 1.0,
    };
  }

  private stepSim(dt: number): void {
    if (this.camTrauma > 0) this.camTrauma = Math.max(0, this.camTrauma - dt * 1.8);

    // Goal slow-mo celebration reset
    if (this.goalPauseTimer > 0) {
      this.goalPauseTimer -= dt / 0.35; // real-time decay
      this.particles.update(dt);
      this.arena.update(this.elapsedClock, dt);
      if (this.goalPauseTimer <= 0) {
        this.goalPauseTimer = 0;
        this.goalBanner = '';
        this.goalSub = '';
        if (this.overtime) {
          this.finishMatch();
          return;
        }
        this.resetKickoff(false);
      }
      return;
    }

    // Countdown
    if (this.countdownTimer > 0) {
      this.countdownTimer -= dt;
      const st = this.countdownTimer > 2.2 ? 3 : this.countdownTimer > 1.2 ? 2 : this.countdownTimer > 0.2 ? 1 : 0;
      if (st < this.lastCountdownStage) {
        this.lastCountdownStage = st;
        this.audio.playCountdown(st as 3 | 2 | 1 | 0);
      }
      if (this.countdownTimer < 0) this.countdownTimer = 0;
      this.syncMeshes(dt);
      return;
    }

    // Match Clock (true Rocket League 0:00 rule + Golden Goal Overtime!)
    if (this.config.teamSize > 0 && !this.matchEnded) {
      if (this.overtime) {
        this.timeRemaining += dt;
      } else if (this.timeRemaining > 0) {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        if (this.timeRemaining === 0) {
          this.zeroSecondLive = true;
        }
      }
    }

    // Step Cars
    for (const car of this.cars) {
      if (car.isRemote) {
        if (car.netTarget) {
          const nt = car.netTarget;
          const k = Math.min(1, dt * 15);
          car.pos.x += (nt.x - car.pos.x) * k;
          car.pos.y += (nt.y - car.pos.y) * k;
          car.pos.z += (nt.z - car.pos.z) * k;
          car.vel.set(nt.vx, nt.vy, nt.vz);
          car.yaw += (nt.yaw - car.yaw) * k;
          car.pitch += (nt.pitch - car.pitch) * k;
          car.roll += (nt.roll - car.roll) * k;
          car.boost = nt.boost;
          car.boosting = nt.boosting;
        }
        continue;
      }
      const inp = car.isLocal && !this.botMode ? this.pollLocalInput() : this.computeAIInput(car);
      this.stepCar(car, inp, dt);
    }

    // Car-to-Car bump collisions (re-clamp immediately so bumps can NEVER push a car out of corners!)
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dVec = new THREE.Vector3().subVectors(b.pos, a.pos);
        if (dVec.lengthSq() < 10.5 && dVec.lengthSq() > 0.001) {
          const dist = dVec.length();
          const n = dVec.divideScalar(dist);
          const push = (3.25 - dist) * 0.5;
          a.pos.addScaledVector(n, -push);
          b.pos.addScaledVector(n, push);
          const relV = b.vel.clone().sub(a.vel).dot(n);
          if (relV < 0) {
            a.vel.addScaledVector(n, relV * 0.7);
            b.vel.addScaledVector(n, -relV * 0.7);
          }
          this.clampCarInsideArena(a);
          this.clampCarInsideArena(b);
        }
      }
    }

    // Step Ball Physics (host/offline authoritative; guests smoothly interpolate host snapshot)
    if (this.config.online && !this.config.online.isHost && this.netBallTarget) {
      const k = Math.min(1, dt * 16);
      this.ballPos.x += (this.netBallTarget.x - this.ballPos.x) * k;
      this.ballPos.y += (this.netBallTarget.y - this.ballPos.y) * k;
      this.ballPos.z += (this.netBallTarget.z - this.ballPos.z) * k;
      this.ballVel.set(this.netBallTarget.vx, this.netBallTarget.vy, this.netBallTarget.vz);
      this.arena.ballMesh.position.copy(this.ballPos);
      this.arena.ballRing.position.set(this.ballPos.x, 0.09, this.ballPos.z);
      this.arena.ballShadow.position.set(this.ballPos.x, 0.06, this.ballPos.z);
    } else {
      this.stepBall(dt);
    }

    // Online 20Hz sync
    if (this.config.online) {
      const nowMs = performance.now();
      if (nowMs - this.lastNetArenaMs >= 50) {
        this.lastNetArenaMs = nowMs;
        if (this.config.online.isHost) {
          this.config.online.onSendArenaState?.({
            bx: this.ballPos.x, by: this.ballPos.y, bz: this.ballPos.z,
            bvx: this.ballVel.x, bvy: this.ballVel.y, bvz: this.ballVel.z,
            blueScore: this.blueScore, orangeScore: this.orangeScore,
            timeRemaining: this.timeRemaining, overtime: this.overtime,
            cars: this.cars.map((c) => ({
              id: c.id, x: c.pos.x, y: c.pos.y, z: c.pos.z,
              vx: c.vel.x, vy: c.vel.y, vz: c.vel.z,
              yaw: c.yaw, pitch: c.pitch, roll: c.roll,
              boost: c.boost, boosting: c.boosting,
            })),
          });
        } else {
          const me = this.cars.find((c) => c.isLocal);
          if (me) {
            this.config.online.onSendArenaCar?.({
              id: me.id, x: me.pos.x, y: me.pos.y, z: me.pos.z,
              vx: me.vel.x, vy: me.vel.y, vz: me.vel.z,
              yaw: me.yaw, pitch: me.pitch, roll: me.roll,
              boost: me.boost, boosting: me.boosting,
              ballImpulse: this.pendingBallImpulse ?? undefined,
            });
            this.pendingBallImpulse = null;
          }
        }
      }
    }

    // Sync world pickups, visuals, trails & 3D Jumbotrons
    this.arena.update(this.elapsedClock, dt);
    this.particles.update(dt);
    this.syncMeshes(dt);

    const ballSpeed = this.ballVel.length();
    this.ballTrail.push(this.ballPos, ballSpeed > 20, this.camera.position);

    // Expanding goal explosion shockwave sphere
    if (this.goalShockwaveTimer > 0) {
      this.goalShockwaveTimer = Math.max(0, this.goalShockwaveTimer - dt / 0.35);
      const prog = 1 - this.goalShockwaveTimer / 0.85;
      const sc = 2 + prog * 66;
      this.goalShockwave.scale.setScalar(sc);
      const gm = this.goalShockwave.material as THREE.MeshBasicMaterial;
      gm.opacity = Math.max(0, (1 - prog) * 0.45);
      this.goalShockwave.visible = this.goalShockwaveTimer > 0;
    }

    const sSec = Math.max(0, Math.floor(this.timeRemaining));
    const clockStr = this.config.teamSize === 0
      ? 'FREE PLAY'
      : `${this.overtime ? '+' : ''}${Math.floor(sSec / 60)}:${(sSec % 60).toString().padStart(2, '0')}`;
    this.arena.updateScoreboard(this.blueScore, this.orangeScore, clockStr);

    const local = this.cars.find((c) => c.isLocal)!;
    this.audio.updateEngine(local.vel.length() / 56, local.boosting, local.powersliding, false);
  }

  private stepCar(car: ArenaCar, inp: ArenaInputState, dt: number): void {
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    const fwd = new THREE.Vector3(fx, 0, fz);

    // Boost consumption & supersonic thrust
    const canBoost = inp.boostHeld && (this.config.teamSize === 0 || car.boost > 0);
    car.boosting = canBoost;
    if (canBoost) {
      if (this.config.teamSize > 0) car.boost = Math.max(0, car.boost - 32 * dt);
      const thrustDir = new THREE.Vector3(
        fx * Math.cos(car.pitch),
        -Math.sin(car.pitch),
        fz * Math.cos(car.pitch)
      ).normalize();
      car.vel.addScaledVector(thrustDir, (car.grounded ? 52 : 44) * dt);
      if (Math.random() < 0.7) {
        const tail = car.pos.clone().addScaledVector(fwd, -1.9);
        tail.y += 0.8;
        this.particles.spawn({ pos: tail, color: 0xffaa00, size: 0.72, maxAge: 0.24, gravity: 0 });
      }
    }

    // Steering & powerslide
    car.powersliding = inp.powerslide && car.grounded;
    const horizSpeed = Math.hypot(car.vel.x, car.vel.z);
    const forwardDot = car.vel.x * fx + car.vel.z * fz;
    const revSign = forwardDot < -1 ? -1 : 1;
    const turnRate = (car.powersliding ? 3.4 : 2.35) * (car.grounded ? Math.min(1, horizSpeed / 8 + 0.25) : 0.75);
    car.yaw += inp.steer * turnRate * revSign * dt;

    if (car.grounded) {
      // Acceleration / brake
      if (inp.throttle > 0.05) {
        car.vel.addScaledVector(fwd, 48 * inp.throttle * dt);
      } else if (inp.brake > 0.05) {
        car.vel.addScaledVector(fwd, -42 * inp.brake * dt);
      }

      // Lateral tire grip (tight normally, loose while powersliding!)
      const rx = Math.cos(car.yaw);
      const rz = -Math.sin(car.yaw);
      const latVel = car.vel.x * rx + car.vel.z * rz;
      const grip = car.powersliding ? 2.5 : 10.5;
      car.vel.x -= rx * latVel * Math.min(1, grip * dt);
      car.vel.z -= rz * latVel * Math.min(1, grip * dt);
      car.vel.multiplyScalar(Math.pow(0.92, dt * 10));
      car.pitch += (0 - car.pitch) * Math.min(1, dt * 10);
      car.roll += (inp.steer * 0.08 - car.roll) * Math.min(1, dt * 10);
    } else {
      // Airborne attitude control for aerials!
      car.pitch = Math.max(-1.05, Math.min(1.05, car.pitch + inp.pitchInput * 2.4 * dt));
      car.roll += (inp.steer * 0.25 - car.roll) * Math.min(1, dt * 6);
      car.airTime += dt;
    }

    // Clamp max speed (normal 44, boosting supersonic 68)
    const maxSpd = car.boosting ? 68 : 48;
    if (car.vel.length() > maxSpd) {
      car.vel.setLength(maxSpd);
    }

    // Jump buffer (130ms) + Coyote time (100ms) for snappy Rocket League ground hops & flips!
    if (car.grounded) car.coyoteTimer = 0.10;
    else car.coyoteTimer = Math.max(0, car.coyoteTimer - dt);

    if (inp.jumpJust) car.jumpBufferTimer = 0.13;
    else car.jumpBufferTimer = Math.max(0, car.jumpBufferTimer - dt);

    if (car.jumpBufferTimer > 0) {
      if (car.grounded || car.coyoteTimer > 0) {
        car.vel.y = 18.5;
        car.grounded = false;
        car.coyoteTimer = 0;
        car.jumpBufferTimer = 0;
        car.jumpsLeft = 1;
        car.airTime = 0;
        if (car.isLocal) this.audio.playHop();
      } else if (car.jumpsLeft > 0 && car.airTime < 1.45) {
        car.jumpBufferTimer = 0;
        car.jumpsLeft = 0;
        const hasDir = Math.abs(inp.pitchInput) > 0.1 || Math.abs(inp.steer) > 0.1;
        if (hasDir) {
          // Power dodge-flip burst!
          const right = new THREE.Vector3(Math.cos(car.yaw), 0, -Math.sin(car.yaw));
          const flipDir = new THREE.Vector3()
            .addScaledVector(fwd, inp.pitchInput)
            .addScaledVector(right, inp.steer);
          if (flipDir.lengthSq() > 0.01) {
            flipDir.normalize();
            car.vel.addScaledVector(flipDir, 28);
            car.vel.y = Math.max(car.vel.y, 4.5);
            car.flipTimer = 0.42;
            car.flipAxisX = inp.pitchInput;
            car.flipAxisZ = -inp.steer;
            if (car.isLocal) {
              this.audio.playDodgeFlip();
              this.camTrauma = Math.min(1, this.camTrauma + 0.24);
              this.pulseHaptics(0.35, 80);
            }
          }
        } else {
          // Vertical double jump
          car.vel.y = Math.max(car.vel.y, 0) + 15.5;
          if (car.isLocal) this.audio.playHop();
        }
      }
    }

    if (car.flipTimer > 0) car.flipTimer = Math.max(0, car.flipTimer - dt);

    // Gravity & integrate position
    car.vel.y -= 32 * dt;
    car.pos.addScaledVector(car.vel, dt);
    if (car.isLocal) this.totalDistance += car.vel.length() * dt;

    this.clampCarInsideArena(car);

    // Collect boost orbs & pads
    for (const pad of this.arena.boostPads) {
      if (!pad.active) continue;
      const rad = pad.isFull ? 4.2 : 2.8;
      if (car.pos.distanceToSquared(pad.pos) < rad * rad) {
        pad.active = false;
        pad.respawnTimer = pad.isFull ? 10.0 : 4.0;
        const amt = pad.isFull ? 100 : 15;
        car.boost = Math.min(100, car.boost + amt);
        this.particles.burst(pad.pos, 0xfbbf24, pad.isFull ? 12 : 5, 8, 0.7);
        if (car.isLocal) this.audio.playBoostPad();
      }
    }

    car.visualSteer += (inp.steer * 0.45 - car.visualSteer) * Math.min(1, dt * 14);
    car.wheelSpin = horizSpeed * dt * 2.2;
  }

  private clampCarInsideArena(car: ArenaCar): void {
    // Curved-ramp smooth floor-to-wall climbing (before hermetic clamps!)
    const horizSpeed = Math.hypot(car.vel.x, car.vel.z);
    if (horizSpeed > 18 && car.pos.y < WALL_CURVE_R + 1.5) {
      const rampX = Math.abs(car.pos.x) > ARENA_HALF_W - WALL_CURVE_R;
      const movingOutX = rampX && Math.sign(car.vel.x) === Math.sign(car.pos.x) && Math.abs(car.vel.x) > 8;
      const inGoalMouth = Math.abs(car.pos.x) < GOAL_HALF_W - 1.2 && car.pos.y < GOAL_H;
      const rampZ = !inGoalMouth && Math.abs(car.pos.z) > ARENA_HALF_L - WALL_CURVE_R;
      const movingOutZ = rampZ && Math.sign(car.vel.z) === Math.sign(car.pos.z) && Math.abs(car.vel.z) > 8;

      if (movingOutX) {
        const distIn = Math.abs(car.pos.x) - (ARENA_HALF_W - WALL_CURVE_R);
        const factor = Math.max(0, Math.min(1, distIn / WALL_CURVE_R));
        const lift = Math.abs(car.vel.x) * (0.28 + factor * 0.42);
        car.vel.y = Math.max(car.vel.y, lift);
        car.vel.x *= 0.88;
        car.roll = -Math.sign(car.pos.x) * factor * 0.72;
        car.grounded = false;
      } else if (movingOutZ) {
        const distIn = Math.abs(car.pos.z) - (ARENA_HALF_L - WALL_CURVE_R);
        const factor = Math.max(0, Math.min(1, distIn / WALL_CURVE_R));
        const lift = Math.abs(car.vel.z) * (0.28 + factor * 0.42);
        car.vel.y = Math.max(car.vel.y, lift);
        car.vel.z *= 0.88;
        car.pitch = -Math.sign(car.pos.z) * Math.sign(Math.cos(car.yaw) || 1) * factor * 0.55;
        car.grounded = false;
      }
    }

    // Floor & ceiling
    if (car.pos.y <= 0.1) {
      car.pos.y = 0.1;
      if (car.vel.y < 0) car.vel.y = 0;
      car.grounded = true;
      car.jumpsLeft = 2;
      car.airTime = 0;
    } else if (car.pos.y > ARENA_HEIGHT - 2.0) {
      car.pos.y = ARENA_HEIGHT - 2.0;
      if (car.vel.y > 0) car.vel.y *= -0.3;
    }

    // Hermetic 45° beveled corner walls (prevents corner escapes!)
    const cornerSum = Math.abs(car.pos.x) + Math.abs(car.pos.z);
    const maxCorner = ARENA_HALF_W + ARENA_HALF_L - CORNER_BEVEL - 2.8;
    if (cornerSum > maxCorner) {
      const sx = Math.sign(car.pos.x) || 1;
      const sz = Math.sign(car.pos.z) || 1;
      const nx = -sx * Math.SQRT1_2;
      const nz = -sz * Math.SQRT1_2;
      const pen = (cornerSum - maxCorner) * Math.SQRT1_2;
      car.pos.x += nx * pen;
      car.pos.z += nz * pen;
      const vn = car.vel.x * nx + car.vel.z * nz;
      if (vn < 0) {
        car.vel.x -= 1.35 * vn * nx;
        car.vel.z -= 1.35 * vn * nz;
      }
    }

    // Side walls
    if (Math.abs(car.pos.x) > ARENA_HALF_W - 2.2) {
      car.pos.x = Math.sign(car.pos.x) * (ARENA_HALF_W - 2.2);
      car.vel.x *= -0.35;
    }

    // End walls & hermetic goal pockets
    if (Math.abs(car.pos.z) > ARENA_HALF_L - 2.2) {
      const inGoal = Math.abs(car.pos.x) < GOAL_HALF_W - 1.9 && car.pos.y < GOAL_H - 1.8;
      if (inGoal) {
        if (Math.abs(car.pos.x) > GOAL_HALF_W - 1.9) {
          car.pos.x = Math.sign(car.pos.x) * (GOAL_HALF_W - 1.9);
          car.vel.x *= -0.35;
        }
        if (car.pos.y > GOAL_H - 1.8) {
          car.pos.y = GOAL_H - 1.8;
          if (car.vel.y > 0) car.vel.y *= -0.35;
        }
        if (Math.abs(car.pos.z) > ARENA_HALF_L + GOAL_DEPTH - 2.2) {
          car.pos.z = Math.sign(car.pos.z) * (ARENA_HALF_L + GOAL_DEPTH - 2.2);
          car.vel.z *= -0.35;
        }
      } else {
        car.pos.z = Math.sign(car.pos.z) * (ARENA_HALF_L - 2.2);
        car.vel.z *= -0.35;
      }
    }
  }

  private stepBall(dt: number): void {
    // Aerodynamic Magnus curve force from ball spin
    if (this.ballAngVel.lengthSq() > 0.01) {
      const magnus = new THREE.Vector3().crossVectors(this.ballAngVel, this.ballVel).multiplyScalar(0.012);
      this.ballVel.addScaledVector(magnus, dt);
      this.ballAngVel.multiplyScalar(Math.pow(0.84, dt));
    }
    this.ballVel.y -= 23.5 * dt;
    this.ballVel.multiplyScalar(Math.pow(0.96, dt * 10));
    this.ballPos.addScaledVector(this.ballVel, dt);

    // Roll rotation quaternion
    const rollAxis = new THREE.Vector3(this.ballVel.z, 0, -this.ballVel.x);
    if (rollAxis.lengthSq() > 0.01) {
      const ang = (rollAxis.length() * dt) / BALL_RADIUS;
      rollAxis.normalize();
      this.arena.ballMesh.rotateOnWorldAxis(rollAxis, ang);
    }

    // Floor bounce (checks true Rocket League 0:00 rule!)
    if (this.ballPos.y < BALL_RADIUS) {
      this.ballPos.y = BALL_RADIUS;
      if (this.ballVel.y < -2.5) {
        this.ballVel.y *= -0.68;
      } else {
        this.ballVel.y = 0;
      }
      this.ballVel.x *= 0.985;
      this.ballVel.z *= 0.985;
      if (this.zeroSecondLive) {
        this.resolveZeroSecond();
        return;
      }
    }
    // Ceiling bounce
    if (this.ballPos.y > ARENA_HEIGHT - BALL_RADIUS) {
      this.ballPos.y = ARENA_HEIGHT - BALL_RADIUS;
      this.ballVel.y *= -0.72;
    }

    // 45° beveled corner wall bounces
    const cornerSum = Math.abs(this.ballPos.x) + Math.abs(this.ballPos.z);
    const maxCorner = ARENA_HALF_W + ARENA_HALF_L - CORNER_BEVEL - BALL_RADIUS * 1.4;
    if (cornerSum > maxCorner) {
      const sx = Math.sign(this.ballPos.x) || 1;
      const sz = Math.sign(this.ballPos.z) || 1;
      const nx = -sx * Math.SQRT1_2;
      const nz = -sz * Math.SQRT1_2;
      const pen = (cornerSum - maxCorner) * Math.SQRT1_2;
      this.ballPos.x += nx * pen;
      this.ballPos.z += nz * pen;
      const vn = this.ballVel.x * nx + this.ballVel.z * nz;
      if (vn < 0) {
        this.ballVel.x -= 1.78 * vn * nx;
        this.ballVel.z -= 1.78 * vn * nz;
        this.audio.playBallHit(Math.min(1, Math.abs(vn) / 35));
      }
    }

    // Side walls
    if (Math.abs(this.ballPos.x) > ARENA_HALF_W - BALL_RADIUS) {
      this.ballPos.x = Math.sign(this.ballPos.x) * (ARENA_HALF_W - BALL_RADIUS);
      this.ballVel.x *= -0.78;
      this.audio.playBallHit(Math.min(1, Math.abs(this.ballVel.x) / 35));
    }

    // End walls & GOAL DETECTION!
    const inGoalFrame = Math.abs(this.ballPos.x) < GOAL_HALF_W - BALL_RADIUS * 0.45 && this.ballPos.y < GOAL_H - BALL_RADIUS * 0.45;
    if (!inGoalFrame) {
      if (Math.abs(this.ballPos.z) > ARENA_HALF_L - BALL_RADIUS) {
        this.ballPos.z = Math.sign(this.ballPos.z) * (ARENA_HALF_L - BALL_RADIUS);
        this.ballVel.z *= -0.78;
        this.audio.playBallHit(Math.min(1, Math.abs(this.ballVel.z) / 35));
      }
    } else if (Math.abs(this.ballPos.z) > ARENA_HALF_L + BALL_RADIUS * 0.65) {
      // GOAL SCORED!
      const scoringTeam: ArenaTeam = this.ballPos.z > 0 ? 'blue' : 'orange';
      this.onGoalScored(scoringTeam);
      return;
    }

    // Kart-to-Ball punchy elastic hit detection!
    const hitRadius = BALL_RADIUS + 2.35;
    for (const car of this.cars) {
      const carCenter = car.pos.clone();
      carCenter.y += 1.05;
      const delta = new THREE.Vector3().subVectors(this.ballPos, carCenter);
      const dSq = delta.lengthSq();
      if (dSq < hitRadius * hitRadius && dSq > 0.001) {
        const dist = Math.sqrt(dSq);
        const n = delta.divideScalar(dist);
        this.ballPos.addScaledVector(n, hitRadius - dist);

        const flipBonus = car.flipTimer > 0 ? 22 : car.boosting ? 12 : 0;
        const shotPower = Math.max(20, car.vel.length() * 1.38 + flipBonus);
        this.ballVel.copy(n).multiplyScalar(shotPower);
        // Add satisfying upward loft & realistic Magnus spin on angled strikes
        this.ballVel.y = Math.max(this.ballVel.y, 7.5 + shotPower * 0.16);
        this.ballVel.clampLength(0, 88);
        const crossSpin = new THREE.Vector3().crossVectors(car.vel, n).multiplyScalar(0.18);
        this.ballAngVel.add(crossSpin).clampLength(0, 12);
        if (this.config.online && !this.config.online.isHost && car.isLocal) {
          this.pendingBallImpulse = [n.x * shotPower * 0.45, Math.max(4, shotPower * 0.14), n.z * shotPower * 0.45];
        }

        this.ballLastTeam = car.team;
        this.ballLastTouchedBy = car.name;
        const tCol = car.team === 'blue' ? BLUE_HEX : ORANGE_HEX;
        this.arena.setBallTeamColor(tCol);
        this.ballTrail.setColor(tCol);
        this.particles.burst(this.ballPos, tCol, 12, 14, 0.9);
        this.audio.playBallHit(Math.min(1.2, shotPower / 42));
        if (car.isLocal) {
          this.camTrauma = Math.min(1, this.camTrauma + 0.35);
          this.pulseHaptics(Math.min(0.9, shotPower / 60), 110);
          if (Math.abs(this.ballPos.z) > ARENA_HALF_L - 28) car.shots += 1;
        }
      }
    }

    // Update ball mesh + ground drop-indicator ring
    this.arena.ballMesh.position.copy(this.ballPos);
    this.arena.ballRing.position.set(this.ballPos.x, 0.09, this.ballPos.z);
    this.arena.ballShadow.position.set(this.ballPos.x, 0.06, this.ballPos.z);
    const heightRatio = Math.max(0.35, 1 - (this.ballPos.y - BALL_RADIUS) / 40);
    this.arena.ballRing.scale.setScalar(0.7 + heightRatio * 0.65);
    this.arena.ballShadow.scale.setScalar(heightRatio);
  }

  private onGoalScored(scoringTeam: ArenaTeam): void {
    const shotKmh = Math.round(this.ballVel.length() * 2.4);
    if (this.config.teamSize > 0) {
      if (scoringTeam === 'blue') this.blueScore += 1;
      else this.orangeScore += 1;
    }
    const scorer = this.cars.find((c) => c.name === this.ballLastTouchedBy && c.team === scoringTeam);
    if (scorer) scorer.goals += 1;

    const col = scoringTeam === 'blue' ? BLUE_HEX : ORANGE_HEX;
    this.goalBanner = scoringTeam === 'blue' ? 'BLUE SCORES!' : 'ORANGE SCORES!';
    this.goalColor = scoringTeam === 'blue' ? '#38bdf8' : '#fb923c';
    this.goalSub = `${this.ballLastTouchedBy || (scoringTeam === 'blue' ? 'BLUE' : 'ORANGE')} · ${shotKmh} KM/H`;
    this.goalPauseTimer = 2.4;
    this.camTrauma = 1.0;

    // Expanding goal explosion shockwave sphere & stadium interior LED flash!
    this.arena.triggerGoalFlash(col);
    this.goalShockwave.position.copy(this.ballPos);
    this.goalShockwave.scale.setScalar(2);
    const gm = this.goalShockwave.material as THREE.MeshBasicMaterial;
    gm.color.setHex(col);
    gm.opacity = 0.5;
    this.goalShockwave.visible = true;
    this.goalShockwaveTimer = 0.85;

    // Massive celebratory goal explosion knocking cars away!
    this.particles.burst(this.ballPos, col, 48, 32, 1.9);
    this.particles.burst(this.ballPos, 0xffffff, 24, 24, 1.4);
    for (const car of this.cars) {
      const away = new THREE.Vector3().subVectors(car.pos, this.ballPos);
      if (away.length() < 55) {
        away.y = 0.6;
        away.normalize();
        car.vel.addScaledVector(away, 38);
      }
    }
    this.audio.playGoalHorn();
    this.pulseHaptics(0.95, 260);
    logger.info('ARENA', `GOAL! ${this.goalBanner} (${this.goalSub}) | Score ${this.blueScore}-${this.orangeScore}`);
  }

  private resolveZeroSecond(): void {
    this.zeroSecondLive = false;
    if (this.blueScore === this.orangeScore) {
      this.overtime = true;
      this.timeRemaining = 0;
      this.goalBanner = 'OVERTIME!';
      this.goalColor = '#facc15';
      this.goalSub = 'NEXT GOAL WINS';
      this.goalPauseTimer = 1.6;
      this.audio.playLap(true);
    } else {
      this.finishMatch();
    }
  }

  private finishMatch(): void {
    if (this.matchEnded) return;
    this.matchEnded = true;
    const local = this.cars.find((c) => c.isLocal)!;
    this.audio.playFinish(this.blueScore >= this.orangeScore ? 1 : 2);
    this.audio.setMusicOverride('victory');
    this.config.onMatchEnd?.({
      blueScore: this.blueScore,
      orangeScore: this.orangeScore,
      playerGoals: local.goals,
      playerShots: local.shots,
      playerSaves: local.saves,
      overtime: this.overtime,
      won: this.blueScore > this.orangeScore,
    });
  }

  private syncMeshes(dt: number): void {
    for (const car of this.cars) {
      car.mesh.root.position.copy(car.pos);
      car.mesh.root.rotation.set(0, car.yaw, 0);
      const flipAngle = car.flipTimer > 0 ? ((0.42 - car.flipTimer) / 0.42) * Math.PI * 2 : 0;
      car.mesh.bodyPivot.rotation.set(
        car.pitch + flipAngle * car.flipAxisX,
        0,
        car.roll + flipAngle * car.flipAxisZ
      );
      const spd = car.vel.length();
      const supersonic = spd >= 55;
      car.mesh.setWheelAnim(car.visualSteer, car.wheelSpin);
      car.mesh.setBoostFlame(car.boosting || supersonic ? 1.2 : 0, car.team === 'blue' ? 0x38bdf8 : 0xff8800);
      car.mesh.setWindSpeed(spd, this.elapsedClock);
      car.mesh.shadowDisc.position.y = -car.pos.y + 0.08;
      car.mesh.shadowDisc.scale.setScalar(Math.max(0.35, 1 - car.pos.y * 0.03));
      car.mesh.teamRing.position.y = -car.pos.y + 0.1;

      // Smooth volumetric thruster ribbon trail behind each car
      const tailPos = car.pos.clone();
      tailPos.x -= Math.sin(car.yaw) * 2.15;
      tailPos.z -= Math.cos(car.yaw) * 2.15;
      tailPos.y += 0.72;
      car.trail.push(tailPos, car.boosting || supersonic, this.camera.position);

      // Dual supersonic tire sparks on turf
      if (supersonic && car.grounded && Math.random() < 0.65) {
        const rightX = Math.cos(car.yaw);
        const rightZ = -Math.sin(car.yaw);
        for (const s of [-0.95, 0.95]) {
          const spPos = new THREE.Vector3(
            car.pos.x - Math.sin(car.yaw) * 1.4 + rightX * s,
            0.22,
            car.pos.z - Math.cos(car.yaw) * 1.4 + rightZ * s
          );
          this.particles.spawn({ pos: spPos, color: car.team === 'blue' ? BLUE_HEX : ORANGE_HEX, size: 0.42, maxAge: 0.22, gravity: 4 });
        }
      }

      if (car.isLocal) {
        if (supersonic && !this.wasLocalSupersonic) {
          this.supersonicRingTimer = 0.42;
          this.supersonicRing.position.copy(car.pos).add(new THREE.Vector3(0, 1.0, 0));
          this.supersonicRing.rotation.set(0, car.yaw, 0);
          this.supersonicRing.scale.setScalar(0.8);
          this.supersonicRing.visible = true;
          this.camTrauma = Math.min(1, this.camTrauma + 0.18);
        }
        this.wasLocalSupersonic = supersonic;

        // 3D Floating Ball Direction Chevron (when Ball Cam is OFF)
        if (!this.ballCam) {
          this.ballArrow.visible = true;
          this.ballArrow.position.set(car.pos.x, car.pos.y + 3.6, car.pos.z);
          this.ballArrow.lookAt(this.ballPos);
        } else {
          this.ballArrow.visible = false;
        }
      }
    }

    if (this.supersonicRingTimer > 0) {
      this.supersonicRingTimer = Math.max(0, this.supersonicRingTimer - dt);
      const t = 1 - this.supersonicRingTimer / 0.42;
      this.supersonicRing.scale.setScalar(0.8 + t * 3.8);
      (this.supersonicRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.72;
      if (this.supersonicRingTimer === 0) this.supersonicRing.visible = false;
    }
  }

  private updateCamera(dt: number): void {
    const local = this.cars.find((c) => c.isLocal)!;
    const shakeScale = this.settings.get().cameraShakeScale ?? 1.0;

    let desiredPos: THREE.Vector3;
    let desiredLook: THREE.Vector3;

    if (this.ballCam) {
      const toBall = new THREE.Vector3().subVectors(this.ballPos, local.pos);
      toBall.y = 0;
      if (toBall.lengthSq() < 1) toBall.set(Math.sin(local.yaw), 0, Math.cos(local.yaw));
      toBall.normalize();
      desiredPos = local.pos.clone().addScaledVector(toBall, -15.2);
      desiredPos.y = Math.max(5.0, local.pos.y + 6.0);
      desiredLook = this.ballPos.clone().lerp(local.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 0.22);
    } else {
      const back = new THREE.Vector3(-Math.sin(local.yaw), 0, -Math.cos(local.yaw));
      desiredPos = local.pos.clone().addScaledVector(back, 12.6);
      desiredPos.y = local.pos.y + 5.1;
      desiredLook = local.pos.clone().add(new THREE.Vector3(Math.sin(local.yaw) * 10, 2.2, Math.cos(local.yaw) * 10));
    }

    if (!this.camInitialized) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.camInitialized = true;
    } else {
      this.camPos.lerp(desiredPos, Math.min(1, dt * 8.5));
      this.camLook.lerp(desiredLook, Math.min(1, dt * 11));
    }

    const shake = this.camTrauma * this.camTrauma * 0.85 * shakeScale;
    this.camera.position.copy(this.camPos);
    if (shake > 0.004) {
      this.camera.position.x += Math.sin(this.elapsedClock * 50) * shake;
      this.camera.position.y += Math.cos(this.elapsedClock * 57) * shake;
    }
    this.camera.lookAt(this.camLook);

    const targetFov = local.boosting || local.vel.length() >= 55 ? 80 : 70;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.updateProjectionMatrix();
  }

  private emitHUD(): void {
    const local = this.cars.find((c) => c.isLocal)!;
    let countdownLabel = '';
    if (this.countdownTimer > 2.2) countdownLabel = '3';
    else if (this.countdownTimer > 1.2) countdownLabel = '2';
    else if (this.countdownTimer > 0.2) countdownLabel = '1';
    else if (this.countdownTimer > 0) countdownLabel = 'GO!';

    this.config.onHUDUpdate?.({
      blueScore: this.blueScore,
      orangeScore: this.orangeScore,
      timeRemainingSec: this.timeRemaining,
      overtime: this.overtime,
      boost: Math.round(local.boost),
      ballCam: this.ballCam,
      countdownLabel,
      goalBanner: this.goalBanner,
      goalColor: this.goalColor,
      goalSub: this.goalSub,
      speedKmh: Math.round(local.vel.length() * 2.5),
      paused: this.paused,
      freePlay: this.config.teamSize === 0,
      themeName: `${this.arena.theme.icon} ${this.arena.theme.name}`,
      inputDevice: this.lastDevice,
      netHealth: this.config.getNetHealth?.(),
    });
  }

  public dispose(): void {
    this.running = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    this.audio.stopEngine();
    this.audio.setMusicOverride(null);
    this.ballTrail.dispose();
    for (const c of this.cars) c.trail.dispose();
    this.postFX.dispose();
    this.arena.dispose();
    this.particles.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
