import { RacerInput } from './InputManager';
import { RacerState, normalizeAngle } from './KartPhysics';
import { TrackSpline } from './TrackSpline';
import { WorldItemBox } from '../rendering/TrackBuilder';

export class AIController {
  public computeInput(
    r: RacerState,
    spline: TrackSpline,
    allRacers: RacerState[],
    itemBoxes: WorldItemBox[],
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

    // Look ahead along spline
    const lookDistS = 24 / spline.totalLength;
    const targetSample = spline.sampleAtS((r.s + lookDistS) % 1);
    let lane = r.aiLaneOffset;

    // Slight attraction to nearby active item box if holding nothing
    if (!r.heldItem && r.rouletteTimer <= 0) {
      for (const ib of itemBoxes) {
        if (!ib.active) continue;
        let ds = ib.s - r.s;
        if (ds < 0) ds += 1;
        if (ds > 0.005 && ds < 0.05) {
          lane = ib.lateral;
          break;
        }
      }
    }

    // Clamp lane safely inside road
    lane = Math.max(-targetSample.halfWidth * 0.72, Math.min(targetSample.halfWidth * 0.72, lane));
    const targetPos = targetSample.pos.clone().addScaledVector(targetSample.left, lane);

    const dx = targetPos.x - r.pos.x;
    const dz = targetPos.z - r.pos.z;
    const targetYaw = Math.atan2(dx, dz);
    const angleDiff = normalizeAngle(targetYaw - r.yaw);

    const steer = Math.max(-1, Math.min(1, angleDiff * 2.4));
    const sharpTurn = Math.abs(angleDiff) > 0.34;
    const driftHeld = sharpTurn && r.speed > 26 && r.grounded && !r.gliding;
    const driftJustPressed = driftHeld && !r.drifting;

    // Gentle rubber-banding so packs remain exciting
    const gapBehind = leaderProgress - r.totalProgress;
    let throttle = r.aiSkill;
    if (gapBehind > 0.14) throttle = Math.min(1.06, throttle + 0.14);
    else if (gapBehind < -0.18 && r.rank === 1) throttle = Math.max(0.76, throttle - 0.12);
    if (Math.abs(angleDiff) > 0.9) throttle *= 0.65;

    // Decide whether to use held item
    let itemJustPressed = false;
    if (r.heldItem && r.rouletteTimer <= 0) {
      if (r.heldItem === 'mushroom' || r.heldItem === 'triple_mushroom' || r.heldItem === 'star' || r.heldItem === 'lightning' || r.heldItem === 'ink') {
        itemJustPressed = Math.random() < 0.03;
      } else if (r.heldItem === 'banana') {
        itemJustPressed = Math.random() < 0.015;
      } else if (r.heldItem === 'red_shell' || r.heldItem === 'blue_shell' || r.heldItem === 'green_shell' || r.heldItem === 'bomb') {
        // Fire when reasonably lined up
        itemJustPressed = Math.random() < 0.025 && allRacers.some((o) => o.id !== r.id && o.rank < r.rank);
      }
    }

    return {
      throttle: Math.min(1, throttle),
      brake: 0,
      steer,
      driftHeld,
      driftJustPressed,
      itemJustPressed,
      lookBack: false,
      pauseJustPressed: false,
    };
  }
}
