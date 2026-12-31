import { ArenaHUDState } from '../game/ArenaEngine';

export interface ArenaHUDActions {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onToggleMute: () => void;
}

function fmtClock(sec: number, ot: boolean): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${ot ? '+' : ''}${m}:${r.toString().padStart(2, '0')}`;
}

export class ArenaHUD {
  public readonly el: HTMLDivElement;
  private blueEl: HTMLSpanElement;
  private orangeEl: HTMLSpanElement;
  private clockEl: HTMLSpanElement;
  private netPillEl: HTMLDivElement;
  private hintEl: HTMLDivElement;
  private boostValEl: HTMLDivElement;
  private boostArcEl: SVGCircleElement;
  private camEl: HTMLDivElement;
  private countdownEl: HTMLDivElement;
  private goalEl: HTMLDivElement;
  private pauseEl: HTMLDivElement;
  private actions: ArenaHUDActions;

  constructor(actions: ArenaHUDActions) {
    this.actions = actions;
    this.el = document.createElement('div');
    this.el.className = 'hud-root';

    this.el.innerHTML = `
      <div class="arena-scoreboard">
        <span class="arena-score arena-blue" data-ref="blue">0</span>
        <span class="arena-clock" data-ref="clock">3:00</span>
        <span class="arena-score arena-orange" data-ref="orange">0</span>
      </div>
      <div class="hud-net-pill" data-ref="net" style="display:none;position:absolute;top:18px;right:20px"></div>
      <div class="arena-cam-pill" data-ref="cam">BALL CAM (C)</div>
      <div class="arena-controls-hint" data-ref="hint">SPACE/A Jump/Flip · E/B/RB Boost · SHIFT/X/LB Drift · C/Y Ball Cam · B/Back Stadium</div>
      <div class="arena-boost-gauge">
        <svg viewBox="0 0 120 120" width="122" height="122">
          <circle cx="60" cy="60" r="50" fill="rgba(7,11,26,0.82)" stroke="rgba(255,255,255,0.16)" stroke-width="10" />
          <circle class="boost-arc" cx="60" cy="60" r="50" fill="none" stroke="url(#boostGrad)" stroke-width="10"
            stroke-linecap="round" stroke-dasharray="314.16" stroke-dashoffset="200" transform="rotate(-90 60 60)" />
          <defs>
            <linearGradient id="boostGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#facc15" />
              <stop offset="100%" stop-color="#ff4438" />
            </linearGradient>
          </defs>
        </svg>
        <div class="arena-boost-num" data-ref="boost">33</div>
        <div class="arena-boost-label">BOOST</div>
      </div>
      <div class="hud-countdown" style="display:none"></div>
      <div class="arena-goal-banner" style="display:none"></div>
      <div class="pause-modal" style="display:none">
        <div class="card pause-card">
          <div class="screen-title" style="font-size:32px">PAUSED</div>
          <button class="btn btn-primary" data-act="resume">Resume</button>
          <button class="btn btn-cyan" data-act="restart">Restart Match</button>
          <button class="btn" data-act="mute">Toggle Audio</button>
          <button class="btn btn-ghost" data-act="quit">Quit to Menu</button>
        </div>
      </div>
    `;

    this.blueEl = this.el.querySelector('[data-ref="blue"]')!;
    this.orangeEl = this.el.querySelector('[data-ref="orange"]')!;
    this.clockEl = this.el.querySelector('[data-ref="clock"]')!;
    this.netPillEl = this.el.querySelector('[data-ref="net"]')!;
    this.hintEl = this.el.querySelector('[data-ref="hint"]')!;
    this.boostValEl = this.el.querySelector('[data-ref="boost"]')!;
    this.boostArcEl = this.el.querySelector('.boost-arc')!;
    this.camEl = this.el.querySelector('[data-ref="cam"]')!;
    this.countdownEl = this.el.querySelector('.hud-countdown')!;
    this.goalEl = this.el.querySelector('.arena-goal-banner')!;
    this.pauseEl = this.el.querySelector('.pause-modal')!;

    this.pauseEl.querySelector('[data-act="resume"]')!.addEventListener('click', () => this.actions.onResume());
    this.pauseEl.querySelector('[data-act="restart"]')!.addEventListener('click', () => this.actions.onRestart());
    this.pauseEl.querySelector('[data-act="mute"]')!.addEventListener('click', () => this.actions.onToggleMute());
    this.pauseEl.querySelector('[data-act="quit"]')!.addEventListener('click', () => this.actions.onQuit());
  }

  public update(h: ArenaHUDState): void {
    this.blueEl.textContent = String(h.blueScore);
    this.orangeEl.textContent = String(h.orangeScore);
    this.clockEl.textContent = h.freePlay ? 'FREE PLAY' : fmtClock(h.timeRemainingSec, h.overtime);
    this.clockEl.style.color = h.overtime ? '#facc15' : '#f8fafc';

    if (h.netHealth?.connected) {
      const nh = h.netHealth;
      this.netPillEl.style.display = 'inline-flex';
      this.netPillEl.className = `hud-net-pill is-${nh.linkState}`;
      this.netPillEl.textContent = nh.linkState === 'frozen'
        ? '✖ LINK LOST'
        : nh.linkState === 'degraded'
          ? `⚠ ${nh.pingMs || '—'}ms`
          : `● ${nh.pingMs || '—'}ms`;
    } else {
      this.netPillEl.style.display = 'none';
    }

    this.hintEl.textContent = h.inputDevice === 'gamepad'
      ? 'RT Drive · LT Brake · A Jump/Flip · B/RB Boost · X/LB Drift · Y Ball Cam · Back Stadium'
      : 'SPACE Jump/Flip · E/RMB Boost · SHIFT Drift · C Ball Cam · B Stadium';

    this.boostValEl.textContent = String(h.boost);
    const circ = 314.16;
    const offset = circ * (1 - Math.max(0, Math.min(100, h.boost)) / 100);
    this.boostArcEl.setAttribute('stroke-dashoffset', String(offset));

    this.camEl.textContent = `${h.ballCam ? '⚽ BALL CAM (C)' : '🚗 CAR CAM (C)'}${h.themeName ? ` · ${h.themeName}` : ''}`;
    this.camEl.style.borderColor = h.ballCam ? '#38bdf8' : 'rgba(255,255,255,0.28)';

    if (h.countdownLabel) {
      this.countdownEl.style.display = 'flex';
      this.countdownEl.textContent = h.countdownLabel;
      this.countdownEl.style.color = h.countdownLabel === 'GO!' ? '#22c55e' : '#ffd13b';
    } else {
      this.countdownEl.style.display = 'none';
    }

    if (h.goalBanner) {
      this.goalEl.style.display = 'flex';
      this.goalEl.innerHTML = `<div style="color:${h.goalColor}">${h.goalBanner}</div><div class="arena-goal-sub">${h.goalSub}</div>`;
    } else {
      this.goalEl.style.display = 'none';
    }

    this.pauseEl.style.display = h.paused ? 'flex' : 'none';
  }
}
