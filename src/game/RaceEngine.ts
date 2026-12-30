import * as THREE from 'three';
import { CCClass, TrackDef, getTrack } from '../data/tracks';
import { Loadout, buildAIRivalLoadouts, getCharacter } from '../data/roster';
import { AudioEngine } from '../audio/AudioEngine';
import { logger } from '../debug/Logger';
import { SettingsStore } from '../storage/SettingsStore';
import { GhostRecording, GhostSample, LeaderboardStore } from '../storage/LeaderboardStore';
import { TrackSpline } from './TrackSpline';
import { BuiltTrack, buildTrackScene } from '../rendering/TrackBuilder';
import { BuiltKart, buildKartMesh } from '../rendering/KartBuilder';
import { ParticleSystem } from '../rendering/ParticleSystem';
import { createSafeWebGLRenderer } from '../rendering/WebGLUtils';
import { InputManager } from './InputManager';
import {
  RacerState,
  applyRocketStart,
  createRacerState,
  normalizeAngle,
  stepRacerPhysics,
} from './KartPhysics';
import { AIController } from './AIController';
import { ItemNetworkAction, ItemSystem } from './ItemSystem';

export type RaceMode = 'GP' | 'VS' | 'TT' | 'ONLINE';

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
  onFinishRace: (results: RaceResultSummary) => void;
  onPauseToggle?: (paused: boolean) => void;
  onHUDUpdate?: (hud: HUDState) => void;
  onSendNetState?: (state: NetRacerState) => void;
  onSendNetItem?: (action: ItemNetworkAction) => void;
  onFatalError?: (message: string) => void;
}

export interface NetRacerState {
  id: string;
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  speed: number; steer: number; driftTier: number;
  gliding: boolean; star: boolean; shrunk: boolean; spinout: boolean;
  lap: number; s: number; coins: number;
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
}

export interface RaceResultSummary {
  trackId: string;
  cc: CCClass;
  mode: RaceMode;
  rows: RacerFinishRow[];
  isNewBest: boolean;
  leaderboardRank: number;
}

export interface HUDState {
  track: TrackDef;
  spline: TrackSpline;
  racers: RacerState[];
  local: RacerState;
  raceTimeMs: number;
  countdownLabel: string;
  bannerText: string;
  bannerColor: string;
  speedKmh: number;
  boosting: boolean;
  incomingShell: boolean;
  inkAlpha: number;
  lightningFlash: number;
  paused: boolean;
  muted: boolean;
  showMinimap: boolean;
  showSpeedometer: boolean;
}

export class RaceEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private spline: TrackSpline;
  private builtTrack: BuiltTrack;
  private particles: ParticleSystem;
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
  private lightningFlash = 0;
  private finishHoldTimer = 0;
  private resultsEmitted = false;
  private lastNetSendMs = 0;

  // Camera smoothing
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camInitialized = false;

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
    this.renderer.setPixelRatio(
      s.graphicsQuality === 'low' ? 1 : s.graphicsQuality === 'medium' ? Math.min(1.5, window.devicePixelRatio || 1) : Math.min(2, window.devicePixelRatio || 1)
    );
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = s.shadows && s.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(trackDef.fogColor, trackDef.fogDensity);

    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      1400
    );

    // Lighting tailored to theme
    const hemiSky = trackDef.theme === 'sunburst' ? 0xdbeafe : trackDef.theme === 'magma' ? 0xfb923c : 0x6366f1;
    const hemiGround = trackDef.theme === 'sunburst' ? 0x166534 : trackDef.theme === 'magma' ? 0x451a03 : 0x090420;
    this.scene.add(new THREE.HemisphereLight(hemiSky, hemiGround, trackDef.theme === 'sunburst' ? 1.1 : 0.85));

    const sun = new THREE.DirectionalLight(
      trackDef.theme === 'sunburst' ? 0xfff7ed : trackDef.theme === 'magma' ? 0xffedd5 : 0xe0f2fe,
      trackDef.theme === 'sunburst' ? 1.95 : 1.35
    );
    sun.position.set(160, 260, 120);
    if (this.renderer.shadowMap.enabled) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 40;
      sun.shadow.camera.far = 750;
      const d = 240;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
    }
    this.scene.add(sun);

    this.spline = new TrackSpline(trackDef);
    this.builtTrack = buildTrackScene(this.spline);
    this.scene.add(this.builtTrack.group);

    this.particles = new ParticleSystem(320);
    this.particles.setEnabled(s.particles);
    this.scene.add(this.particles.mesh);

    this.itemSystem = new ItemSystem(this.spline, this.particles, {
      onCoin: () => this.audio.playCoin(),
      onItemBox: () => {},
      onRouletteTick: () => this.audio.playItemTick(),
      onRouletteLock: () => this.audio.playItemLock(),
      onShellFire: () => this.audio.playShellFire(),
      onBounce: () => this.audio.playBounce(),
      onHit: (r) => {
        if (r.isLocal) this.audio.playHit();
      },
      onExplosion: () => this.audio.playExplosion(),
      onLightning: () => {
        this.lightningFlash = 1.0;
        this.audio.playLightning();
      },
      onInk: () => this.audio.playInk(),
      onBoost: () => this.audio.playBoost('mushroom'),
      onRemoteItemAction: (a) => this.config.onSendNetItem?.(a),
    });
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

    window.addEventListener('resize', this.onResize);
    this.audio.playMusic(trackDef.musicThemeId, false);
    this.audio.startEngine();
    logger.info('RACE', `Track built (${this.spline.sampleCount} spline samples, ${this.racers.length} racers)`);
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
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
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
  }

  public applyRemoteItemAction(action: ItemNetworkAction): void {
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
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private loop = (now: number) => {
    if (!this.running) return;
    try {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      const localInput = this.input.poll();
      if (localInput.pauseJustPressed) {
        this.togglePause();
      }

      if (!this.paused) {
        this.elapsedClock += dt;
        this.stepSimulation(dt, localInput);
      } else {
        this.audio.updateEngine(0, false, false, true);
      }

      this.updateCamera(dt, localInput.lookBack);
      this.renderer.render(this.scene, this.camera);
      this.emitHUD();

      this.rafId = requestAnimationFrame(this.loop);
    } catch (err) {
      this.running = false;
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('RACE', 'Race loop crashed', err);
      this.config.onFatalError?.(msg);
    }
  };

  private stepSimulation(dt: number, localInput: ReturnType<InputManager['poll']>): void {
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
      if (this.bannerTimer <= 0) this.bannerText = '';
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
          r.totalProgress = r.finished ? 100 - r.finishTimeMs * 1e-6 : r.lap + r.s;
        }
        continue;
      }

      const inp = r.finished
        ? this.ai.computeInput(r, this.spline, this.racers, this.builtTrack.itemBoxes, leaderProgress, false)
        : r.isLocal
          ? localInput
          : this.ai.computeInput(r, this.spline, this.racers, this.builtTrack.itemBoxes, leaderProgress, countdownActive);

      if (!countdownActive && inp.itemJustPressed && !r.finished) {
        this.itemSystem.useItem(r, this.racers, inp.lookBack);
      }

      stepRacerPhysics(r, inp, this.spline, this.config.cc, dt, this.raceTimeMs, countdownActive, {
        onHop: (rx) => rx.isLocal && this.audio.playHop(),
        onDriftTier: (rx, tier) => rx.isLocal && this.audio.playDriftTier(tier),
        onBoost: (rx, kind) => rx.isLocal && this.audio.playBoost(kind),
        onGliderOpen: (rx) => rx.isLocal && this.audio.playGliderOpen(),
        onLap: (rx, newLap, isFinal) => {
          if (rx.isLocal) {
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
      });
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

          if (a.starTimer > 0 && b.starTimer <= 0 && b.invulnTimer <= 0) {
            b.spinoutTimer = 1.0;
            b.invulnTimer = 1.4;
            b.speed *= 0.3;
          } else if (b.starTimer > 0 && a.starTimer <= 0 && a.invulnTimer <= 0) {
            a.spinoutTimer = 1.0;
            a.invulnTimer = 1.4;
            a.speed *= 0.3;
          }
        }
      }
    }

    // Update live rankings (1..N)
    const sorted = [...this.racers].sort((a, b) => b.totalProgress - a.totalProgress);
    sorted.forEach((r, idx) => (r.rank = idx + 1));

    // Update world pickups, hazards, track animations & particles
    this.builtTrack.update(this.elapsedClock, dt);
    this.itemSystem.checkPickups(this.racers, this.builtTrack.itemBoxes, this.builtTrack.coins, dt, this.config.mode === 'TT');
    this.itemSystem.update(dt, this.racers);
    this.particles.update(dt);

    // Sync 3D kart meshes
    for (const r of this.racers) {
      const km = this.kartMeshes.get(r.id);
      if (!km) continue;
      km.root.position.copy(r.pos);
      km.root.rotation.set(0, r.yaw, 0);

      const scale = r.shrunkTimer > 0 && r.starTimer <= 0 ? 0.56 : 1.0;
      km.root.scale.setScalar(scale);

      const spinVisual = r.spinoutTimer > 0 ? r.spinoutTimer * 12 : r.trickTimer > 0 ? r.trickTimer * Math.PI * 3 : 0;
      km.bodyPivot.rotation.set(r.pitch, spinVisual, r.roll);
      km.setWheelAnim(r.visualSteer, r.wheelSpin);
      km.setGliderOpen(r.gliderOpenAmt);
      km.setBoostFlame(r.boostTimer > 0 ? 1.0 : 0, r.boostColor);
      km.setStarEffect(r.starTimer > 0, this.elapsedClock);

      if (r.boostTimer > 0 && Math.random() < 0.5) {
        const back = new THREE.Vector3(-Math.sin(r.yaw) * 1.9, 0.7, -Math.cos(r.yaw) * 1.9).add(r.pos);
        this.particles.spawn({ pos: back, color: r.boostColor, size: 0.65, maxAge: 0.25, gravity: 1 });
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

    // Online state broadcast at 20 Hz
    if (this.config.mode === 'ONLINE' && this.config.onSendNetState) {
      const nowMs = performance.now();
      if (nowMs - this.lastNetSendMs >= 50) {
        this.lastNetSendMs = nowMs;
        this.config.onSendNetState({
          id: local.id,
          x: local.pos.x,
          y: local.pos.y,
          z: local.pos.z,
          yaw: local.yaw,
          pitch: local.pitch,
          roll: local.roll,
          speed: local.speed,
          steer: local.visualSteer,
          driftTier: local.driftTier,
          gliding: local.gliding,
          star: local.starTimer > 0,
          shrunk: local.shrunkTimer > 0,
          spinout: local.spinoutTimer > 0,
          lap: local.lap,
          s: local.s,
          coins: local.coins,
        });
      }
    }

    // After local finishes, hold briefly with victory orbit cam then show results
    if (local.finished && !this.resultsEmitted) {
      this.finishHoldTimer -= dt;
      if (this.finishHoldTimer <= 0) {
        this.emitResults();
      }
    }
  }

  private updateCamera(dt: number, lookBack: boolean): void {
    const local = this.racers.find((r) => r.isLocal)!;
    const dyn = this.settings.get().dynamicCamera;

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
    const dist = dyn ? (local.gliding ? 11.8 : 9.4) : 9.6;
    const height = dyn ? (local.gliding ? 5.6 : 4.4) : 4.6;
    const backX = -Math.sin(local.yaw) * dist * dirSign;
    const backZ = -Math.cos(local.yaw) * dist * dirSign;

    const desiredPos = new THREE.Vector3(local.pos.x + backX, local.pos.y + height, local.pos.z + backZ);
    const desiredLook = new THREE.Vector3(
      local.pos.x + Math.sin(local.yaw) * 6.5 * dirSign,
      local.pos.y + 1.85,
      local.pos.z + Math.cos(local.yaw) * 6.5 * dirSign
    );

    if (!this.camInitialized) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.camInitialized = true;
    } else {
      const follow = Math.min(1, dt * (lookBack ? 18 : 8.5));
      this.camPos.lerp(desiredPos, follow);
      this.camLook.lerp(desiredLook, Math.min(1, dt * 14));
    }

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Dynamic FOV boost kick
    const targetFov = dyn && local.boostTimer > 0 ? 74 : dyn && local.gliding ? 68 : 62;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.updateProjectionMatrix();
  }

  private showBanner(text: string, color: string, duration: number): void {
    this.bannerText = text;
    this.bannerColor = color;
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
      mode: this.config.mode,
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
      mode: this.config.mode,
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

    this.config.onHUDUpdate?.({
      track: this.spline.track,
      spline: this.spline,
      racers: this.racers,
      local,
      raceTimeMs: this.raceTimeMs,
      countdownLabel,
      bannerText: this.bannerText,
      bannerColor: this.bannerColor,
      speedKmh: Math.round(Math.abs(local.speed) * 3.15),
      boosting: local.boostTimer > 0 || local.starTimer > 0,
      incomingShell: this.itemSystem.isShellIncomingFor(local),
      inkAlpha: Math.min(1, local.inkTimer / 1.5),
      lightningFlash: this.lightningFlash,
      paused: this.paused,
      muted: s.muted,
      showMinimap: s.showMinimap,
      showSpeedometer: s.showSpeedometer,
    });
  }

  public dispose(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.onResize);
    this.audio.stopEngine();
    this.audio.setMusicOverride(null);
    this.audio.setFinalLap(false);
    this.input.dispose();
    this.itemSystem.clear();
    this.builtTrack.dispose();
    this.particles.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
