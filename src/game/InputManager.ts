import { SettingsStore } from '../storage/SettingsStore';

export interface RacerInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left) in our +X=left convention!
  driftHeld: boolean;
  driftJustPressed: boolean;
  itemJustPressed: boolean;
  itemHeld?: boolean;
  itemJustReleased?: boolean;
  lookBack: boolean;
  pauseJustPressed: boolean;
  mirrorToggleJustPressed?: boolean;
}

const DRIFT_BUFFER_MS = 140;
const ITEM_BUFFER_MS = 120;

export function applyRadialDeadzone(x: number, y: number, deadzone = 0.12): [number, number] {
  const dz = Math.max(0.02, Math.min(0.45, deadzone));
  const mag = Math.hypot(x, y);
  if (mag <= dz) return [0, 0];
  const scaled = Math.min(1, (mag - dz) / (1 - dz));
  return [(x / mag) * scaled, (y / mag) * scaled];
}

export class InputManager {
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private prevGamepadButtons = new Map<number, Set<number>>();
  private driftBufferedUntil = 0;
  private itemBufferedUntil = 0;
  private prevItemHeld = false;
  private prevP2ItemHeld = false;
  private settings: SettingsStore;
  public lastDevice: 'keyboard' | 'gamepad' = 'keyboard';

  constructor(settings: SettingsStore) {
    this.settings = settings;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (!this.keys.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.keys.add(e.code);
    this.lastDevice = 'keyboard';
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
    this.justPressed.clear();
    this.driftBufferedUntil = 0;
    this.itemBufferedUntil = 0;
    this.prevItemHeld = false;
    this.prevP2ItemHeld = false;
  };

  public pulseHaptics(strength = 0.5, durationMs = 120, padIdx = 0): void {
    if (!this.settings.get().haptics) return;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[padIdx] as (Gamepad & { vibrationActuator?: { playEffect?: (type: string, params: Record<string, number>) => Promise<string> } }) | null;
    if (pad?.vibrationActuator?.playEffect) {
      pad.vibrationActuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: durationMs,
        weakMagnitude: Math.min(1, strength * 0.7),
        strongMagnitude: Math.min(1, strength),
      }).catch(() => {});
    }
  }

  private pollGamepad(padIdx: number) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = pads[padIdx];
    if (!pad && padIdx === 0) {
      for (const p of pads) {
        if (p && p.connected) { pad = p; break; }
      }
    }
    if (!pad) return null;

    let set = this.prevGamepadButtons.get(padIdx);
    if (!set) {
      set = new Set<number>();
      this.prevGamepadButtons.set(padIdx, set);
    }
    const btnJust = (idx: number, pressed: boolean) => {
      const prev = set!.has(idx);
      if (pressed) set!.add(idx);
      else set!.delete(idx);
      return pressed && !prev;
    };

    const [stickX] = applyRadialDeadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, this.settings.get().gamepadDeadzone);
    let steer = stickX !== 0 ? -stickX : 0;
    if (pad.buttons[14]?.pressed) steer = 1;
    if (pad.buttons[15]?.pressed) steer = -1;

    const rt = pad.buttons[7]?.value ?? 0;
    const lt = pad.buttons[6]?.value ?? 0;
    const throttle = Math.max(pad.buttons[0]?.pressed ? 1 : 0, rt > 0.08 ? rt : 0);
    const brake = Math.max(pad.buttons[1]?.pressed ? 1 : 0, lt > 0.08 ? lt : 0);

    const rb = Boolean(pad.buttons[5]?.pressed);
    const lb = Boolean(pad.buttons[4]?.pressed);
    const xBtn = Boolean(pad.buttons[2]?.pressed || pad.buttons[3]?.pressed);
    const startBtn = Boolean(pad.buttons[9]?.pressed);

    if (steer !== 0 || throttle > 0 || brake > 0 || rb || lb || xBtn || startBtn) {
      this.lastDevice = 'gamepad';
    }

    return {
      throttle,
      brake,
      steer,
      driftHeld: rb,
      driftJustPressed: btnJust(5, rb),
      itemHeld: lb || xBtn,
      itemJustPressed: btnJust(4, lb) || btnJust(2, xBtn),
      lookBack: Boolean(pad.buttons[8]?.pressed),
      pauseJustPressed: btnJust(9, startBtn),
    };
  }

  public poll(): RacerInput {
    const now = performance.now();
    const c = this.settings.get().controls;
    const isDown = (code: string) => this.keys.has(code);
    const wasJust = (code: string) => this.justPressed.has(code);

    let throttle = isDown(c.accelerate) || isDown('ArrowUp') ? 1 : 0;
    let brake = isDown(c.brake) || isDown('ArrowDown') ? 1 : 0;
    const leftDown = isDown(c.left) || isDown('ArrowLeft');
    const rightDown = isDown(c.right) || isDown('ArrowRight');
    let steer = (leftDown ? 1 : 0) - (rightDown ? 1 : 0);

    let driftHeld = isDown(c.drift) || isDown('ShiftLeft') || isDown('ShiftRight');
    let rawDriftJust = wasJust(c.drift) || wasJust('ShiftLeft') || wasJust('ShiftRight');
    let itemHeld = isDown(c.item) || isDown('KeyX') || isDown('KeyK') || isDown('Enter');
    let rawItemJust = wasJust(c.item) || wasJust('KeyX') || wasJust('KeyK') || wasJust('Enter');
    let lookBack = isDown(c.lookBack) || isDown('KeyB');
    let pauseJustPressed = wasJust(c.pause) || wasJust('KeyP');
    const mirrorToggleJustPressed = wasJust('KeyM');

    const gp = this.pollGamepad(0);
    if (gp) {
      if (gp.steer !== 0) steer = gp.steer;
      throttle = Math.max(throttle, gp.throttle);
      brake = Math.max(brake, gp.brake);
      if (gp.driftHeld) driftHeld = true;
      if (gp.driftJustPressed) rawDriftJust = true;
      if (gp.itemHeld) itemHeld = true;
      if (gp.itemJustPressed) rawItemJust = true;
      if (gp.lookBack) lookBack = true;
      if (gp.pauseJustPressed) pauseJustPressed = true;
    }

    if (this.settings.get().autoAccelerate && brake < 0.08) {
      throttle = Math.max(throttle, 1);
    }

    const itemJustReleased = this.prevItemHeld && !itemHeld;
    this.prevItemHeld = itemHeld;

    if (rawDriftJust) this.driftBufferedUntil = now + DRIFT_BUFFER_MS;
    if (rawItemJust) this.itemBufferedUntil = now + ITEM_BUFFER_MS;

    const driftJustPressed = rawDriftJust || now <= this.driftBufferedUntil;
    const itemJustPressed = rawItemJust || now <= this.itemBufferedUntil;

    this.justPressed.clear();

    return {
      throttle,
      brake,
      steer,
      driftHeld,
      driftJustPressed,
      itemJustPressed,
      itemHeld,
      itemJustReleased,
      lookBack,
      pauseJustPressed,
      mirrorToggleJustPressed,
    };
  }

  /** Polls dedicated inputs for 2-Player Local Split-Screen (call P0 then P1 — clears justPressed on P1). */
  public pollSplitPair(): [RacerInput, RacerInput] {
    const isDown = (code: string) => this.keys.has(code);
    const wasJust = (code: string) => this.justPressed.has(code);

    // Player 1: WASD + Space/ShiftLeft + E/Q + C + Esc/P (Gamepad 0)
    let p1Throttle = isDown('KeyW') ? 1 : 0;
    let p1Brake = isDown('KeyS') ? 1 : 0;
    let p1Steer = (isDown('KeyA') ? 1 : 0) - (isDown('KeyD') ? 1 : 0);
    let p1DriftHeld = isDown('Space') || isDown('ShiftLeft');
    let p1DriftJust = wasJust('Space') || wasJust('ShiftLeft');
    let p1ItemHeld = isDown('KeyE') || isDown('KeyQ');
    let p1ItemJust = wasJust('KeyE') || wasJust('KeyQ');
    let p1LookBack = isDown('KeyC');
    let pauseJustPressed = wasJust('Escape') || wasJust('KeyP');

    const gp0 = this.pollGamepad(0);
    if (gp0) {
      if (gp0.steer !== 0) p1Steer = gp0.steer;
      p1Throttle = Math.max(p1Throttle, gp0.throttle);
      p1Brake = Math.max(p1Brake, gp0.brake);
      if (gp0.driftHeld) p1DriftHeld = true;
      if (gp0.driftJustPressed) p1DriftJust = true;
      if (gp0.itemHeld) p1ItemHeld = true;
      if (gp0.itemJustPressed) p1ItemJust = true;
      if (gp0.lookBack) p1LookBack = true;
      if (gp0.pauseJustPressed) pauseJustPressed = true;
    }

    const p1ItemReleased = this.prevItemHeld && !p1ItemHeld;
    this.prevItemHeld = p1ItemHeld;

    // Player 2: Arrows + ShiftRight/Numpad0 + Enter/Slash/ControlRight + Period (Gamepad 1)
    let p2Throttle = isDown('ArrowUp') ? 1 : 0;
    let p2Brake = isDown('ArrowDown') ? 1 : 0;
    let p2Steer = (isDown('ArrowLeft') ? 1 : 0) - (isDown('ArrowRight') ? 1 : 0);
    let p2DriftHeld = isDown('ShiftRight') || isDown('Numpad0');
    let p2DriftJust = wasJust('ShiftRight') || wasJust('Numpad0');
    let p2ItemHeld = isDown('Enter') || isDown('Slash') || isDown('ControlRight');
    let p2ItemJust = wasJust('Enter') || wasJust('Slash') || wasJust('ControlRight');
    let p2LookBack = isDown('Period');

    const gp1 = this.pollGamepad(1);
    if (gp1) {
      if (gp1.steer !== 0) p2Steer = gp1.steer;
      p2Throttle = Math.max(p2Throttle, gp1.throttle);
      p2Brake = Math.max(p2Brake, gp1.brake);
      if (gp1.driftHeld) p2DriftHeld = true;
      if (gp1.driftJustPressed) p2DriftJust = true;
      if (gp1.itemHeld) p2ItemHeld = true;
      if (gp1.itemJustPressed) p2ItemJust = true;
      if (gp1.lookBack) p2LookBack = true;
      if (gp1.pauseJustPressed) pauseJustPressed = true;
    }

    const p2ItemReleased = this.prevP2ItemHeld && !p2ItemHeld;
    this.prevP2ItemHeld = p2ItemHeld;

    this.justPressed.clear();

    return [
      {
        throttle: p1Throttle,
        brake: p1Brake,
        steer: p1Steer,
        driftHeld: p1DriftHeld,
        driftJustPressed: p1DriftJust,
        itemJustPressed: p1ItemJust,
        itemHeld: p1ItemHeld,
        itemJustReleased: p1ItemReleased,
        lookBack: p1LookBack,
        pauseJustPressed,
      },
      {
        throttle: p2Throttle,
        brake: p2Brake,
        steer: p2Steer,
        driftHeld: p2DriftHeld,
        driftJustPressed: p2DriftJust,
        itemJustPressed: p2ItemJust,
        itemHeld: p2ItemHeld,
        itemJustReleased: p2ItemReleased,
        lookBack: p2LookBack,
        pauseJustPressed: false,
      },
    ];
  }

  public consumeDriftBuffer(): void {
    this.driftBufferedUntil = 0;
  }

  public consumeItemBuffer(): void {
    this.itemBufferedUntil = 0;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}
