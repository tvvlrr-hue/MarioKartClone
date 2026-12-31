import { RacerInput } from './InputManager';
import { RacerState, normalizeAngle } from './KartPhysics';
import { TrackSpline, sDiff } from './TrackSpline';
import { WorldItemBox } from '../rendering/TrackBuilder';
import { ActiveHazard } from './ItemSystem';

export class AIController {
  public computeInput(
    r: RacerState,
    spline: TrackSpline,
    allRacers: RacerState[],
    itemBoxes: WorldItemBox[],
    hazards: ActiveHazard[],
    leaderProgress: number,
    countdownActive: boolean
  ): RacerInput {
    if (countdownActive) {
      return {
        throttle: r.aiSkill > 0.96 ? 0.8 : 0.0,
        brake: 0,
        steer: 0,
        driftHeld: false,
        driftJustPressed: false,
        itemJustPressed: false,
        lookBack: false,
        pauseJustPressed: false,
      };
    }

    // ===== OUTER BEHAVIOR TREE: SAFETY GUARDRAILS =====
    // 1. StuckRecovery
    if (r.stuckTimer > 1.45) {
      const center = r.lastProjection.center;
      const toCenterYaw = Math.atan2(center.x - r.pos.x, center.z - r.pos.z);
      const diff = normalizeAngle(toCenterYaw - r.yaw);
      return {
        throttle: 0,
        brake: 0.9,
        steer: diff > 0 ? -1 : 1,
        driftHeld: false,
        driftJustPressed: false,
        itemJustPressed: false,
        lookBack: false,
        pauseJustPressed: false,
      };
    }

    const lookDistS = 24 / spline.totalLength;
    const targetSample = spline.sampleAtS((r.s + lookDistS) % 1);
    const maxSafeLat = targetSample.halfWidth * 0.72;

    // ===== INNER UTILITY AI SCORER =====
    // Start with preferred lane blended smoothly toward the corner apex!
    let lane = r.aiLaneOffset;
    if (Math.abs(targetSample.curvature) > 0.03) {
      // Positive curvature = turning left (+X left) -> hug inside apex
      lane = Math.sign(targetSample.curvature) * maxSafeLat * 0.75;
    }

    // Utility: seek active boost pads within ~38 units ahead
    let bestBoostScore = 0;
    for (const f of spline.features) {
      if (f.kind !== 'boost' && f.kind !== 'glider') continue;
      const ds = f.s - r.s < 0 ? f.s - r.s + 1 : f.s - r.s;
      if (ds > 0.004 && ds < 0.045) {
        const score = f.kind === 'glider' ? 0.95 : 0.78 - Math.abs(f.lateral - r.lastProjection.lateral) * 0.025;
        if (score > bestBoostScore) {
          bestBoostScore = score;
          lane = f.lateral;
        }
      }
    }

    // Utility: seek active item box if holding nothing (and not already on a glider ramp)
    if (!r.heldItem && r.rouletteTimer <= 0 && bestBoostScore < 0.85) {
      for (const ib of itemBoxes) {
        if (!ib.active) continue;
        const ds = ib.s - r.s < 0 ? ib.s - r.s + 1 : ib.s - r.s;
        if (ds > 0.005 && ds < 0.05) {
          lane = ib.lateral;
          break;
        }
      }
    }

    // Utility: gentle slipstream draft when a rival is directly ahead on a straight
    if (Math.abs(targetSample.curvature) < 0.035 && bestBoostScore < 0.6) {
      for (const o of allRacers) {
        if (o.id === r.id) continue;
        const ds = o.s - r.s < 0 ? o.s - r.s + 1 : o.s - r.s;
        if (ds > 0.008 && ds < 0.032) {
          const latDiff = Math.abs(o.lastProjection.lateral - r.lastProjection.lateral);
          if (latDiff < 5.5) {
            lane = o.lastProjection.lateral;
            break;
          }
        }
      }
    }

    // 2. CriticalHazardAvoidance (bananas, bombs, shells directly ahead)
    for (const h of hazards) {
      if (h.ownerId === r.id && h.age < 0.5) continue;
      const ds = sDiff(h.s, r.s);
      if (ds > 0.002 && ds < 0.032) {
        const hLat = h.pos.clone().sub(r.lastProjection.center).dot(r.lastProjection.left);
        if (Math.abs(hLat - lane) < 4.5) {
          // Swerve toward the wider open side of the road
          lane = hLat >= 0 ? Math.max(-maxSafeLat, hLat - 6.5) : Math.min(maxSafeLat, hLat + 6.5);
          break;
        }
      }
    }

    // Clamp lane safely inside road
    lane = Math.max(-maxSafeLat, Math.min(maxSafeLat, lane));
    const targetPos = targetSample.pos.clone().addScaledVector(targetSample.left, lane);

    const dx = targetPos.x - r.pos.x;
    const dz = targetPos.z - r.pos.z;
    const targetYaw = Math.atan2(dx, dz);
    const angleDiff = normalizeAngle(targetYaw - r.yaw);

    const steer = Math.max(-1, Math.min(1, angleDiff * 2.45));
    const sharpTurn = Math.abs(angleDiff) > 0.32 || Math.abs(targetSample.curvature) > 0.055;
    const driftHeld = sharpTurn && r.speed > 26 && r.grounded && !r.gliding;
    const driftJustPressed = driftHeld && !r.drifting;

    // Gentle rubber-banding so packs remain exciting
    const gapBehind = leaderProgress - r.totalProgress;
    let throttle = r.aiSkill;
    if (gapBehind > 0.14) throttle = Math.min(1.06, throttle + 0.14);
    else if (gapBehind < -0.18 && r.rank === 1) throttle = Math.max(0.76, throttle - 0.12);
    if (Math.abs(angleDiff) > 0.9) throttle *= 0.65;

    // Smart item deployment
    let itemJustPressed = false;
    let lookBack = false;
    if (r.heldItem && r.rouletteTimer <= 0) {
      if (r.heldItem === 'mushroom' || r.heldItem === 'triple_mushroom') {
        itemJustPressed = r.onOffroad || (Math.abs(targetSample.curvature) < 0.035 && Math.random() < 0.045);
      } else if (r.heldItem === 'star' || r.heldItem === 'lightning' || r.heldItem === 'ink') {
        itemJustPressed = Math.random() < 0.04;
      } else if (r.heldItem === 'banana') {
        const chased = allRacers.some((o) => {
          if (o.id === r.id) return false;
          const ds = sDiff(r.s, o.s);
          return ds > 0 && ds < 0.025 && o.pos.distanceToSquared(r.pos) < 220;
        });
        itemJustPressed = chased || Math.random() < 0.012;
      } else if (r.heldItem === 'red_shell' || r.heldItem === 'blue_shell' || r.heldItem === 'green_shell' || r.heldItem === 'bomb') {
        const hasTargetAhead = allRacers.some((o) => o.id !== r.id && o.rank < r.rank);
        if (hasTargetAhead && Math.abs(angleDiff) < 0.35 && Math.random() < 0.035) {
          itemJustPressed = true;
        }
      }
    }

    return {
      throttle: Math.min(1, throttle),
      brake: 0,
      steer,
      driftHeld,
      driftJustPressed,
      itemJustPressed,
      lookBack,
      pauseJustPressed: false,
    };
  }
}
