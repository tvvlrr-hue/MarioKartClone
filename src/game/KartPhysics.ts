import * as THREE from 'three';
import { Loadout, Stats, computeComboStats } from '../data/roster';
import { CCClass, CC_MULTIPLIERS } from '../data/tracks';
import { ItemId } from '../data/items';
import { TrackProjection, TrackSpline } from './TrackSpline';
import { RacerInput } from './InputManager';

export interface RacerState {
  id: string;
  name: string;
  isLocal: boolean;
  localPlayerIndex?: 0 | 1;
  isAI: boolean;
  isRemote: boolean;
  loadout: Loadout;
  stats: Stats;

  // Spatial transform
  pos: THREE.Vector3;
  yaw: number; // world Y rotation where +Z forward = (sin(yaw), 0, cos(yaw))
  pitch: number;
  roll: number;
  velY: number;
  speed: number; // signed forward speed
  visualSteer: number;
  wheelSpin: number;

  // Grounding & Air
  grounded: boolean;
  gliding: boolean;
  gliderOpenAmt: number;
  trickTimer: number;
  onOffroad: boolean;
  coyoteTimer: number;

  // Suspension & Drift Feel
  suspOffset: number;
  suspVel: number;
  driftVisualAngle: number;
  prevSpeed: number;
  stuckTimer: number;
  distanceTraveled: number;

  // Drift
  drifting: boolean;
  driftDir: number; // +1 left, -1 right, 0 none
  driftCharge: number;
  driftTier: 0 | 1 | 2 | 3;

  // Boosts & status
  boostTimer: number;
  boostPower: number;
  boostColor: number;
  starTimer: number;
  bulletBillTimer: number;
  shrunkTimer: number;
  inkTimer: number;
  spinoutTimer: number;
  hitSpinTotal: number;
  stallTimer: number;
  respawnTimer: number;
  invulnTimer: number;
  antiGrav: boolean;
  antiGravAmt: number;
  spinBoostCooldown: number;

  // Slipstream
  slipTimer: number;

  // Items
  heldItem: ItemId | null;
  itemCharges: number;
  trailingShield: boolean;
  rouletteTimer: number;
  coins: number;

  // Progress & timing
  sampleIdx: number;
  s: number;
  lap: number; // 0-indexed during race (displays lap + 1)
  maxCheckpoint: number; // 0..4
  totalProgress: number;
  rank: number; // 1..8
  wrongWay: boolean;
  finished: boolean;
  finishTimeMs: number;
  lapStartMs: number;
  lapTimesMs: number[];
  bestLapMs: number;

  // Countdown rocket-start helper
  countdownRevTime: number;
  aiLaneOffset: number;
  aiSkill: number;
  lastProjection: TrackProjection;

  // Networking interpolation target (for remote players)
  netTarget?: {
    x: number; y: number; z: number;
    yaw: number; pitch: number; roll: number;
    speed: number; steer: number; driftTier: number;
    gliding: boolean; star: boolean; shrunk: boolean; spinout: boolean;
    lap: number; s: number; coins: number;
    receivedAt: number;
  };
}

export interface PhysicsCallbacks {
  onHop?: (r: RacerState) => void;
  onDriftTier?: (r: RacerState, tier: 1 | 2 | 3) => void;
  onBoost?: (r: RacerState, kind: 'mini' | 'pad' | 'mushroom' | 'rocket') => void;
  onGliderOpen?: (r: RacerState) => void;
  onLap?: (r: RacerState, newLap: number, isFinal: boolean) => void;
  onFinish?: (r: RacerState) => void;
  onRespawn?: (r: RacerState) => void;
  onStall?: (r: RacerState) => void;
  onSpark?: (r: RacerState, color: number) => void;
  onLandingImpact?: (r: RacerState, impactSpeed: number) => void;
  onDriftConsumed?: () => void;
}

export function createRacerState(params: {
  id: string;
  name: string;
  isLocal: boolean;
  localPlayerIndex?: 0 | 1;
  isAI: boolean;
  isRemote: boolean;
  loadout: Loadout;
  gridSlot: number; // 0 = front pole
  spline: TrackSpline;
}): RacerState {
  const { id, name, isLocal, isAI, isRemote, loadout, gridSlot, spline } = params;
  const stats = computeComboStats(loadout);

  // Staggered 2-column starting grid behind s=0
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2 === 0 ? 1 : -1;
  const startS = (1 - (10 + row * 7.5) / spline.totalLength) % 1;
  const sm = spline.sampleAtS(startS);
  const lat = col * 4.2;
  const pos = sm.pos.clone().addScaledVector(sm.left, lat).addScaledVector(sm.up, 0.25);
  const yaw = Math.atan2(sm.forward.x, sm.forward.z);
  const proj = spline.projectPoint(pos, sm.idx);

  return {
    id,
    name,
    isLocal,
    isAI,
    isRemote,
    loadout,
    stats,
    pos,
    yaw,
    pitch: 0,
    roll: 0,
    velY: 0,
    speed: 0,
    visualSteer: 0,
    wheelSpin: 0,
    grounded: true,
    gliding: false,
    gliderOpenAmt: 0,
    trickTimer: 0,
    onOffroad: false,
    coyoteTimer: 0,
    suspOffset: 0,
    suspVel: 0,
    driftVisualAngle: 0,
    prevSpeed: 0,
    stuckTimer: 0,
    distanceTraveled: 0,
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    driftTier: 0,
    boostTimer: 0,
    boostPower: 0,
    boostColor: 0xffaa00,
    starTimer: 0,
    bulletBillTimer: 0,
    shrunkTimer: 0,
    inkTimer: 0,
    spinoutTimer: 0,
    hitSpinTotal: Math.PI * 4,
    stallTimer: 0,
    respawnTimer: 0,
    invulnTimer: 0,
    antiGrav: false,
    antiGravAmt: 0,
    spinBoostCooldown: 0,
    slipTimer: 0,
    heldItem: null,
    itemCharges: 0,
    trailingShield: false,
    rouletteTimer: 0,
    coins: 0,
    sampleIdx: sm.idx,
    s: startS,
    lap: 0,
    maxCheckpoint: 0,
    totalProgress: -0.02 - gridSlot * 0.002,
    rank: gridSlot + 1,
    wrongWay: false,
    finished: false,
    finishTimeMs: 0,
    lapStartMs: 0,
    lapTimesMs: [],
    bestLapMs: 0,
    countdownRevTime: 0,
    aiLaneOffset: (Math.random() - 0.5) * 9,
    aiSkill: 0.88 + Math.random() * 0.14,
    lastProjection: proj,
  };
}

export function triggerBoost(r: RacerState, duration: number, power: number, color = 0xffaa00, cb?: PhysicsCallbacks, kind: 'mini' | 'pad' | 'mushroom' | 'rocket' = 'mini'): void {
  if (duration > r.boostTimer || power > r.boostPower) {
    r.boostTimer = Math.max(r.boostTimer, duration);
    r.boostPower = Math.max(r.boostPower, power);
    r.boostColor = color;
    // Boosts clear ink slightly faster
    if (r.inkTimer > 0) r.inkTimer = Math.max(0, r.inkTimer - 1.5);
    cb?.onBoost?.(r, kind);
  }
}

export function triggerHit(r: RacerState, duration = 1.25, spinCount = 2): boolean {
  if (r.starTimer > 0 || r.bulletBillTimer > 0 || r.invulnTimer > 0 || r.finished) return false;
  r.spinoutTimer = Math.max(r.spinoutTimer, duration);
  r.hitSpinTotal = Math.max(1, spinCount) * Math.PI * 2; // 720 deg when spinCount = 2
  r.invulnTimer = duration + 0.9;
  r.velY = Math.max(r.velY, 7.8);
  r.grounded = false;
  r.speed *= 0.28;
  r.drifting = false;
  r.driftDir = 0;
  r.driftCharge = 0;
  r.driftTier = 0;
  r.boostTimer = 0;
  return true;
}

export function stepRacerPhysics(
  r: RacerState,
  input: RacerInput,
  spline: TrackSpline,
  cc: CCClass,
  dt: number,
  raceTimeMs: number,
  countdownActive: boolean,
  cb?: PhysicsCallbacks,
  env?: { wetness?: number; trackTheme?: string }
): void {
  // Decay timers
  if (r.invulnTimer > 0) r.invulnTimer = Math.max(0, r.invulnTimer - dt);
  if (r.starTimer > 0) r.starTimer = Math.max(0, r.starTimer - dt);
  if (r.shrunkTimer > 0) r.shrunkTimer = Math.max(0, r.shrunkTimer - dt);
  if (r.inkTimer > 0) r.inkTimer = Math.max(0, r.inkTimer - dt);
  if (r.trickTimer > 0) r.trickTimer = Math.max(0, r.trickTimer - dt);
  if (r.spinBoostCooldown > 0) r.spinBoostCooldown = Math.max(0, r.spinBoostCooldown - dt);

  // Smooth anti-gravity hover-wheel tilt animation
  const agTarget = r.antiGrav ? 1 : 0;
  r.antiGravAmt += (agTarget - r.antiGravAmt) * Math.min(1, dt * 7);

  // Smooth glider animation amount
  const gTarget = r.gliding ? 1 : 0;
  r.gliderOpenAmt += (gTarget - r.gliderOpenAmt) * Math.min(1, dt * 8);

  // Countdown phase: track rocket-start revving
  if (countdownActive) {
    if (input.throttle > 0.2) {
      r.countdownRevTime += dt;
    } else {
      r.countdownRevTime = Math.max(0, r.countdownRevTime - dt * 1.4);
    }
    r.visualSteer += (input.steer * 0.45 - r.visualSteer) * Math.min(1, dt * 12);
    return;
  }

  // Respawn lift-back
  if (r.respawnTimer > 0) {
    r.respawnTimer -= dt;
    if (r.respawnTimer <= 0) {
      const sm = spline.sampleAtS(r.s);
      r.pos.copy(sm.pos).addScaledVector(sm.up, 1.5);
      r.yaw = Math.atan2(sm.forward.x, sm.forward.z);
      r.velY = 0;
      r.speed = 0;
      r.gliding = false;
      r.drifting = false;
      r.invulnTimer = 1.6;
      r.lastProjection = spline.projectPoint(r.pos, sm.idx);
      cb?.onRespawn?.(r);
    }
    return;
  }

  // Stall from early rocket start
  if (r.stallTimer > 0) {
    r.stallTimer -= dt;
    r.speed *= Math.max(0, 1 - dt * 4);
    return;
  }

  // Compute physical limits from combo stats + CC + surface wetness grip (CONTRACTS.json -> surface_mu)
  const ccMult = CC_MULTIPLIERS[cc];
  const wetness = env?.wetness ?? 0;
  const gripMult = env?.trackTheme === 'snow' ? 0.80 : wetness > 0.30 ? 0.84 : wetness > 0.05 ? 0.91 : 1.0;
  const baseMaxSpeed = (44 + (r.stats.speed - 5) * 1.55) * ccMult;
  const coinBonus = 1 + Math.min(10, r.coins) * 0.012;
  const accelRate = (26 + (r.stats.acceleration - 5) * 2.1) * ccMult * (0.9 + 0.1 * gripMult);
  const handlingRate = (1.75 + (r.stats.handling - 5) * 0.11) * (0.84 + 0.16 * gripMult);
  const offroadPenalty = 0.56 + (r.stats.traction - 5) * 0.032; // higher traction loses less speed
  const miniTurboRate = (0.85 + (r.stats.miniTurbo - 5) * 0.08) * (1 + (1 - gripMult) * 0.45);

  const isStar = r.starTimer > 0;
  const isBullet = r.bulletBillTimer > 0;
  const isShrunk = r.shrunkTimer > 0;
  const isSpinning = r.spinoutTimer > 0 && !isBullet;
  if (isSpinning) r.spinoutTimer = Math.max(0, r.spinoutTimer - dt);

  // Bullet Bill supersonic center-spline autopilot (1.8x max speed, invulnerable!)
  if (isBullet) {
    r.bulletBillTimer = Math.max(0, r.bulletBillTimer - dt);
    r.invulnTimer = Math.max(r.invulnTimer, 0.25);
    r.drifting = false;
    r.driftTier = 0;
    r.gliding = false;
    r.onOffroad = false;
    r.shrunkTimer = 0;
    const bulletSpeed = baseMaxSpeed * 1.8;
    r.speed += (bulletSpeed - r.speed) * Math.min(1, dt * 6);
    const ahead = spline.sampleAtS((r.s + 22 / spline.totalLength) % 1);
    const targetYaw = Math.atan2(ahead.pos.x - r.pos.x, ahead.pos.z - r.pos.z);
    r.yaw += normalizeAngle(targetYaw - r.yaw) * Math.min(1, dt * 11);
    r.visualSteer = 0;
    r.wheelSpin = r.speed * dt * 2.2;
    r.distanceTraveled += Math.abs(r.speed) * dt;
    r.stuckTimer = 0;

    const prevS = r.s;
    r.pos.x += Math.sin(r.yaw) * r.speed * dt;
    r.pos.z += Math.cos(r.yaw) * r.speed * dt;
    const proj = spline.projectPoint(r.pos, r.sampleIdx);
    r.lastProjection = proj;
    r.sampleIdx = proj.sampleIdx;
    r.s = proj.s;
    r.antiGrav = proj.antiGrav;
    const roadY = proj.center.y + proj.left.y * proj.lateral;
    r.pos.y += (roadY + 0.85 - r.pos.y) * Math.min(1, dt * 12);
    r.velY = 0;
    r.grounded = true;
    r.pitch += (-Math.asin(Math.max(-0.5, Math.min(0.5, proj.forward.y))) - r.pitch) * Math.min(1, dt * 10);
    r.roll += (proj.bankRad * 0.65 - r.roll) * Math.min(1, dt * 10);

    if (proj.s > 0.20 && proj.s < 0.35 && r.maxCheckpoint === 0) r.maxCheckpoint = 1;
    else if (proj.s > 0.45 && proj.s < 0.60 && r.maxCheckpoint === 1) r.maxCheckpoint = 2;
    else if (proj.s > 0.70 && proj.s < 0.85 && r.maxCheckpoint === 2) r.maxCheckpoint = 3;
    else if (proj.s > 0.90 && proj.s < 0.99 && r.maxCheckpoint === 3) r.maxCheckpoint = 4;

    if (prevS > 0.85 && proj.s < 0.15 && r.maxCheckpoint >= 3 && !r.finished) {
      const lapTime = Math.max(1000, raceTimeMs - r.lapStartMs);
      r.lapTimesMs.push(lapTime);
      if (r.bestLapMs === 0 || lapTime < r.bestLapMs) r.bestLapMs = lapTime;
      r.lapStartMs = raceTimeMs;
      r.lap += 1;
      r.maxCheckpoint = 0;
      if (r.lap >= spline.track.laps) {
        r.finished = true;
        r.finishTimeMs = raceTimeMs;
        r.bulletBillTimer = 0;
        cb?.onFinish?.(r);
      } else {
        cb?.onLap?.(r, r.lap + 1, r.lap === spline.track.laps - 1);
      }
    }
    r.totalProgress = r.finished ? 100 - r.finishTimeMs * 1e-6 : r.lap + r.s;
    return;
  }

  let effectiveMax = baseMaxSpeed * coinBonus;
  if (isStar) effectiveMax *= 1.25;
  if (isShrunk && !isStar) effectiveMax *= 0.70;

  let boosting = false;
  if (r.boostTimer > 0) {
    r.boostTimer = Math.max(0, r.boostTimer - dt);
    effectiveMax *= 1 + r.boostPower;
    boosting = true;
    if (r.boostTimer <= 0) r.boostPower = 0;
  }

  if (r.onOffroad && !boosting && !isStar && !r.gliding) {
    effectiveMax *= offroadPenalty;
  }

  // Longitudinal speed update
  if (isSpinning) {
    r.speed *= Math.max(0, 1 - dt * 2.4);
  } else if (boosting) {
    r.speed += (effectiveMax - r.speed) * Math.min(1, dt * 8.5);
  } else if (input.throttle > 0.05) {
    const t = input.throttle;
    if (r.speed < effectiveMax) {
      r.speed = Math.min(effectiveMax, r.speed + accelRate * t * dt);
    } else {
      r.speed += (effectiveMax - r.speed) * Math.min(1, dt * 3.0);
    }
  } else if (input.brake > 0.05) {
    if (r.speed > 1) {
      const brakeDecel = 48 * (gripMult < 0.9 ? 0.78 : 1.0);
      r.speed = Math.max(0, r.speed - brakeDecel * input.brake * dt);
    } else {
      r.speed = Math.max(-18 * ccMult, r.speed - 22 * input.brake * dt);
    }
  } else {
    // Natural drag
    const drag = r.onOffroad ? 28 : 16;
    if (r.speed > 0) r.speed = Math.max(0, r.speed - drag * dt);
    else if (r.speed < 0) r.speed = Math.min(0, r.speed + drag * dt);
  }

  // Hop & Drift logic (with 120ms coyote window for ramps/edges!)
  if (r.grounded) r.coyoteTimer = 0.12;
  else r.coyoteTimer = Math.max(0, r.coyoteTimer - dt);

  const speedRatio = Math.abs(r.speed) / Math.max(1, baseMaxSpeed);
  if (input.driftJustPressed && (r.grounded || r.coyoteTimer > 0) && !isSpinning) {
    r.velY = 9.5;
    r.grounded = false;
    r.coyoteTimer = 0;
    r.suspVel += 4.2; // spring unload pop
    cb?.onHop?.(r);
    cb?.onDriftConsumed?.();

    // If riding over ramp edge, grant trick spin boost!
    if (r.lastProjection.onGliderRamp) {
      r.trickTimer = 0.65;
      triggerBoost(r, 0.85, 0.25, 0x38bdf8, cb, 'pad');
    }

    if (Math.abs(input.steer) > 0.15 && r.speed > baseMaxSpeed * 0.42) {
      r.drifting = true;
      r.driftDir = input.steer > 0 ? 1 : -1;
      r.driftCharge = 0;
      r.driftTier = 0;
    }
  }

  if (r.drifting) {
    if (!input.driftHeld || r.speed < baseMaxSpeed * 0.3 || isSpinning || r.gliding) {
      // Release drift -> mini-turbo!
      if (r.driftTier === 1) triggerBoost(r, 0.65 + (r.stats.miniTurbo * 0.03), 0.22, 0x38bdf8, cb, 'mini');
      else if (r.driftTier === 2) triggerBoost(r, 1.15 + (r.stats.miniTurbo * 0.04), 0.30, 0xff8800, cb, 'mini');
      else if (r.driftTier === 3) triggerBoost(r, 1.75 + (r.stats.miniTurbo * 0.05), 0.38, 0xc026d3, cb, 'mini');

      r.drifting = false;
      r.driftDir = 0;
      r.driftCharge = 0;
      r.driftTier = 0;
    } else if (r.grounded) {
      // Charge drift faster when steering into the drift direction
      const sameDir = input.steer * r.driftDir > 0 ? 1.45 : input.steer * r.driftDir < 0 ? 0.65 : 1.0;
      r.driftCharge += dt * miniTurboRate * sameDir;
      const oldTier = r.driftTier;
      if (r.driftCharge >= 2.15) r.driftTier = 3;
      else if (r.driftCharge >= 1.25) r.driftTier = 2;
      else if (r.driftCharge >= 0.55) r.driftTier = 1;
      if (r.driftTier > oldTier) {
        cb?.onDriftTier?.(r, r.driftTier as 1 | 2 | 3);
      }
      if (r.driftTier > 0) {
        const sparkColor = r.driftTier === 1 ? 0x38bdf8 : r.driftTier === 2 ? 0xff8800 : 0xd946ef;
        cb?.onSpark?.(r, sparkColor);
      }
    }
  }

  // Steering angular rate
  let turnInput = input.steer;
  if (r.drifting) {
    // Base drift turn + ability to widen or tighten arc
    turnInput = r.driftDir * 0.72 + input.steer * 0.52;
  }
  const reverseSign = r.speed < -0.5 ? -1 : 1;
  const steerFactor = Math.min(1, speedRatio * 1.65) * (r.gliding ? 0.68 : 1.0);
  if (!isSpinning) {
    r.yaw += turnInput * handlingRate * steerFactor * reverseSign * dt;
  }

  // Smooth visual wheel & lean
  r.visualSteer += (input.steer * 0.45 - r.visualSteer) * Math.min(1, dt * 14);
  r.wheelSpin = r.speed * dt * 2.2;

  // Track distance & stuck timer (for telemetry + AI recovery)
  const stepDist = Math.abs(r.speed) * dt;
  r.distanceTraveled += stepDist;
  if (!countdownActive && !r.finished && input.throttle > 0.3 && Math.abs(r.speed) < 3.5) {
    r.stuckTimer += dt;
  } else {
    r.stuckTimer = 0;
  }

  // Spring-damper suspension physics (squat on accel, dive on brake, bounce on landing)
  const accelDelta = (r.speed - r.prevSpeed) / Math.max(0.001, dt);
  r.prevSpeed = r.speed;
  const springK = 140;
  const dampingC = 15;
  r.suspVel += (-springK * r.suspOffset - dampingC * r.suspVel) * dt;
  r.suspOffset = Math.max(-0.28, Math.min(0.28, r.suspOffset + r.suspVel * dt));

  // Visual drift slip angle (kicks tail out smoothly during drifts!)
  const targetSlip = r.drifting ? r.driftDir * (0.28 + r.driftTier * 0.04) : input.steer * 0.05 * speedRatio;
  r.driftVisualAngle += (targetSlip - r.driftVisualAngle) * Math.min(1, dt * 11);

  // Move horizontally along facing vector (+Z forward)
  const fx = Math.sin(r.yaw);
  const fz = Math.cos(r.yaw);
  r.pos.x += fx * r.speed * dt;
  r.pos.z += fz * r.speed * dt;

  // Slight sideways drift slip visual & physics
  if (r.drifting) {
    const lx = Math.cos(r.yaw);
    const lz = -Math.sin(r.yaw);
    // Slide slightly toward outside of corner
    r.pos.x -= lx * r.driftDir * r.speed * 0.08 * dt;
    r.pos.z -= lz * r.driftDir * r.speed * 0.08 * dt;
  }

  // Gravity (with interactive Glider pitch control: brake = float higher, throttle = dive faster!)
  let grav = -36.0;
  if (r.gliding) {
    if (input.brake > 0.1) {
      grav = -3.8;
      r.speed *= Math.max(0.85, 1 - dt * 0.25);
    } else if (input.throttle > 0.1) {
      grav = -11.5;
      r.speed = Math.min(baseMaxSpeed * 1.18, r.speed + 8 * dt);
    } else {
      grav = -7.2;
    }
  }
  r.velY += grav * dt;
  r.pos.y += r.velY * dt;

  // Project onto track spline
  const prevS = r.s;
  const proj = spline.projectPoint(r.pos, r.sampleIdx);
  r.lastProjection = proj;
  r.sampleIdx = proj.sampleIdx;
  r.s = proj.s;
  r.antiGrav = proj.antiGrav;

  // Ground snap / landing
  const groundY = proj.center.y + proj.heightOffset * 0 + (proj.surface === 'void' ? -999 : 0);
  // Accurate road plane height accounting for banking
  const roadSurfaceY = proj.center.y + proj.left.y * proj.lateral;

  if (proj.surface !== 'void' && r.pos.y <= roadSurfaceY + 0.15 && r.velY <= 2.0) {
    if (r.pos.y >= roadSurfaceY - 5.5) {
      const wasAir = !r.grounded;
      const impact = -r.velY;
      r.pos.y = roadSurfaceY;
      r.velY = 0;
      r.grounded = true;
      if (wasAir && impact > 4.5) {
        r.suspVel -= Math.min(7, impact * 0.32);
        cb?.onLandingImpact?.(r, impact);
      }
      if (r.gliding) {
        r.gliding = false;
      }
      r.onOffroad = proj.surface === 'offroad';
    }
  } else if (proj.surface !== 'void' && r.pos.y > roadSurfaceY + 0.5) {
    r.grounded = false;
    r.onOffroad = false;
  }

  // Boost Pad trigger
  if (proj.onBoostPad && r.grounded) {
    triggerBoost(r, 1.0, 0.34, 0x00f5d4, cb, 'pad');
  }

  // Glider Ramp launch
  if (proj.onGliderRamp && !r.gliding && r.speed > 14) {
    r.gliding = true;
    r.grounded = false;
    r.velY = 20.5;
    r.drifting = false;
    r.driftTier = 0;
    triggerBoost(r, 0.7, 0.22, 0x38bdf8, cb, 'pad');
    cb?.onGliderOpen?.(r);
  }

  // Guardrail soft bounce OR Void fall rescue
  const wallLimit = proj.halfWidth + (proj.hasGuardrail ? 0.5 : spline.track.offRoadWidth + 2.5);
  if (proj.hasGuardrail && Math.abs(proj.lateral) > wallLimit && !r.gliding) {
    const sign = Math.sign(proj.lateral);
    const pushBack = Math.abs(proj.lateral) - wallLimit;
    r.pos.addScaledVector(proj.left, -sign * pushBack);
    // Slightly realign yaw toward track forward so player slides smoothly off rail
    const railYaw = Math.atan2(proj.forward.x, proj.forward.z);
    const diff = normalizeAngle(railYaw - r.yaw);
    r.yaw += diff * Math.min(1, dt * 6);
    r.speed *= 0.92;
  } else if (r.pos.y < spline.bounds.minY - 26 || (!proj.hasGuardrail && proj.surface === 'void' && r.pos.y < roadSurfaceY - 12)) {
    // Fell into abyss/lava -> drone rescue back onto road
    r.respawnTimer = 0.75;
    r.gliding = false;
    r.speed = 0;
  }

  // Align chassis pitch & roll smoothly to track normal + anti-gravity bank + accel squat/brake dive
  const accelPitch = Math.max(-0.08, Math.min(0.08, -accelDelta * 0.0018));
  const gliderPitch = r.gliding ? (input.brake > 0.1 ? -0.26 : input.throttle > 0.1 ? 0.16 : -0.14) : 0;
  const targetPitch = r.gliding ? gliderPitch : -Math.asin(Math.max(-0.5, Math.min(0.5, proj.forward.y))) + accelPitch;
  const bankTilt = proj.bankRad * (r.antiGrav ? 0.9 : 0.45);
  // Dynamic longitudinal weight transfer (squat on accel/boost, dive on braking)
  const longAccel = (r.speed - r.prevSpeed) / Math.max(0.004, dt);
  const weightPitch = r.grounded ? Math.max(-0.075, Math.min(0.085, -longAccel * 0.0022)) : 0;
  const targetRoll = r.gliding
    ? -input.steer * 0.34
    : bankTilt + (r.drifting ? r.driftDir * 0.17 : 0) + input.steer * 0.10 * speedRatio;
  r.pitch += (targetPitch + weightPitch - r.pitch) * Math.min(1, dt * 10);
  r.roll += (targetRoll - r.roll) * Math.min(1, dt * 10);

  // Wrong-way detection
  const headingDot = fx * proj.forward.x + fz * proj.forward.z;
  r.wrongWay = headingDot < -0.35 && r.speed > 5 && !r.finished;

  // Ordered checkpoint progression (prevents lap cheating)
  if (proj.s > 0.20 && proj.s < 0.35 && r.maxCheckpoint === 0) r.maxCheckpoint = 1;
  else if (proj.s > 0.45 && proj.s < 0.60 && r.maxCheckpoint === 1) r.maxCheckpoint = 2;
  else if (proj.s > 0.70 && proj.s < 0.85 && r.maxCheckpoint === 2) r.maxCheckpoint = 3;
  else if (proj.s > 0.90 && r.maxCheckpoint === 3) r.maxCheckpoint = 4;

  // Crossing finish line forward (s wraps from >0.85 to <0.15)
  if (prevS > 0.85 && proj.s < 0.15 && r.maxCheckpoint >= 3 && !r.finished) {
    const lapTime = Math.max(1000, raceTimeMs - r.lapStartMs);
    r.lapTimesMs.push(lapTime);
    if (r.bestLapMs === 0 || lapTime < r.bestLapMs) r.bestLapMs = lapTime;
    r.lapStartMs = raceTimeMs;
    r.lap += 1;
    r.maxCheckpoint = 0;

    if (r.lap >= spline.track.laps) {
      r.finished = true;
      r.finishTimeMs = raceTimeMs;
      cb?.onFinish?.(r);
    } else {
      cb?.onLap?.(r, r.lap + 1, r.lap === spline.track.laps - 1);
    }
  }

  // Smooth total progress for live race standings
  let progressS = r.s;
  // Before crossing start line on Lap 0, s near 0.95 is actually slightly negative
  if (r.lap === 0 && r.maxCheckpoint === 0 && r.s > 0.75) {
    progressS = r.s - 1;
  }
  r.totalProgress = r.finished ? 100 - r.finishTimeMs * 1e-6 : r.lap + progressS;
}

export function applyRocketStart(r: RacerState, cb?: PhysicsCallbacks): void {
  // Ideal window: held for 0.6s..1.9s right as GO hits
  if (r.countdownRevTime >= 0.55 && r.countdownRevTime <= 1.85) {
    triggerBoost(r, 1.25, 0.36, 0xffaa00, cb, 'rocket');
  } else if (r.countdownRevTime > 2.35) {
    r.stallTimer = 0.85;
    cb?.onStall?.(r);
  }
  r.countdownRevTime = 0;
}

export function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}
