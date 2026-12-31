import { SettingsStore } from '../storage/SettingsStore';

export interface RacerInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left) in our +X=left convention!
  driftHeld: boolean;
  driftJustPressed: boolean;
  itemJustPressed: boolean;
  lookBack: boolean;
  pauseJustPressed: boolean;
}

const DRIFT_BUFFER_MS = 140;
const ITEM_BUFFER_MS = 120;

export class InputManager {
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private prevGamepadButtons = new Set<number>();
  private driftBufferedUntil = 0;
  private itemBufferedUntil = 0;
  private settings: SettingsStore;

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
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
    this.justPressed.clear();
    this.driftBufferedUntil = 0;
    this.itemBufferedUntil = 0;
  };

  public pulseHaptics(strength = 0.5, durationMs = 120): void {
    if (!this.settings.get().haptics) return;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0] as (Gamepad & { vibrationActuator?: { playEffect?: (type: string, params: Record<string, number>) => Promise<string> } }) | null;
    if (pad?.vibrationActuator?.playEffect) {
      pad.vibrationActuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: durationMs,
        weakMagnitude: Math.min(1, strength * 0.7),
        strongMagnitude: Math.min(1, strength),
      }).catch(() => {});
    }
  }

  public poll(): RacerInput {
    const now = performance.now();
    const c = this.settings.get().controls;
    const isDown = (code: string) => this.keys.has(code);
    const wasJust = (code: string) => this.justPressed.has(code);

    let throttle = isDown(c.accelerate) || isDown('ArrowUp') ? 1 : 0;
    let brake = isDown(c.brake) || isDown('ArrowDown') ? 1 : 0;
    // Left = +1 (+X left), Right = -1 (-X right)
    const leftDown = isDown(c.left) || isDown('ArrowLeft');
    const rightDown = isDown(c.right) || isDown('ArrowRight');
    let steer = (leftDown ? 1 : 0) - (rightDown ? 1 : 0);

    let driftHeld = isDown(c.drift) || isDown('ShiftLeft') || isDown('ShiftRight');
    let rawDriftJust = wasJust(c.drift) || wasJust('ShiftLeft') || wasJust('ShiftRight');
    let rawItemJust = wasJust(c.item) || wasJust('KeyX') || wasJust('KeyK') || wasJust('Enter');
    let lookBack = isDown(c.lookBack) || isDown('KeyB');
    let pauseJustPressed = wasJust(c.pause) || wasJust('KeyP');

    // HTML5 Gamepad API support
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0];
    if (pad) {
      const dead = (v: number) => (Math.abs(v) < 0.16 ? 0 : v);
      const stickX = dead(pad.axes[0] ?? 0);
      if (stickX !== 0) steer = -stickX; // stick left is -1 -> +1 steer left
      if (pad.buttons[14]?.pressed) steer = 1;
      if (pad.buttons[15]?.pressed) steer = -1;

      const rt = pad.buttons[7]?.value ?? 0;
      const lt = pad.buttons[6]?.value ?? 0;
      if (pad.buttons[0]?.pressed || rt > 0.1) throttle = Math.max(throttle, pad.buttons[0]?.pressed ? 1 : rt);
      if (pad.buttons[1]?.pressed || lt > 0.1) brake = Math.max(brake, pad.buttons[1]?.pressed ? 1 : lt);

      const rb = Boolean(pad.buttons[5]?.pressed);
      const lb = Boolean(pad.buttons[4]?.pressed);
      const xBtn = Boolean(pad.buttons[2]?.pressed || pad.buttons[3]?.pressed);
      const startBtn = Boolean(pad.buttons[9]?.pressed);

      const btnJust = (idx: number, pressed: boolean) => {
        const prev = this.prevGamepadButtons.has(idx);
        if (pressed) this.prevGamepadButtons.add(idx);
        else this.prevGamepadButtons.delete(idx);
        return pressed && !prev;
      };

      if (rb) driftHeld = true;
      if (btnJust(5, rb)) rawDriftJust = true;
      if (btnJust(4, lb) || btnJust(2, xBtn)) rawItemJust = true;
      if (pad.buttons[8]?.pressed) lookBack = true;
      if (btnJust(9, startBtn)) pauseJustPressed = true;
    }

    // Input buffering (140ms drift/hop, 120ms item)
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
      lookBack,
      pauseJustPressed,
    };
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
