import { ALL_ITEM_IDS, ITEMS, ItemId } from '../data/items';
import { CCClass, TRACKS } from '../data/tracks';
import { bugSnap } from '../debug/BugSnap';

export interface SandboxCallbacks {
  isInRace: () => boolean;
  onGiveItem: (item: ItemId) => void;
  onBoost: () => void;
  onLaunchPredator?: () => void;
  onToggleBot: () => boolean;
  onWarpGlider: () => void;
  onFinalLap: () => void;
  onFinishNow: () => void;
  onCycleWeather?: () => string;
  onSwitchTrack: (trackId: string, cc: CCClass) => void;
  onOpenLogs: () => void;
  getReadout: () => string;
}

export class DebugSandbox {
  public readonly el: HTMLDivElement;
  private open = false;
  private readoutEl: HTMLPreElement;
  private botBtn: HTMLButtonElement;
  private refreshTimer: number | null = null;
  private cb: SandboxCallbacks;

  constructor(cb: SandboxCallbacks) {
    this.cb = cb;
    this.el = document.createElement('div');
    this.el.className = 'sandbox-panel';
    this.el.style.display = 'none';

    this.el.innerHTML = `
      <div class="sandbox-header">
        <strong>🛠 DEV SANDBOX</strong>
        <span style="font-size:10px;color:var(--text-muted)">(F1 toggle)</span>
        <button class="btn btn-sm btn-ghost" data-act="close" style="padding:3px 8px;margin-left:auto">✕</button>
      </div>
      <div class="sandbox-section">
        <div class="sandbox-label">Live Telemetry</div>
        <pre class="sandbox-readout" data-ref="readout">Idle</pre>
      </div>
      <div class="sandbox-section">
        <div class="sandbox-label">Quick Actions</div>
        <div class="sandbox-grid">
          <button class="btn btn-sm btn-cyan" data-act="boost">⚡ Boost</button>
          <button class="btn btn-sm" data-act="predator">🛰 Predator</button>
          <button class="btn btn-sm" data-act="bot">🤖 Bot: OFF</button>
          <button class="btn btn-sm" data-act="glider">🪂 Glider Ramp</button>
          <button class="btn btn-sm" data-act="final">🏁 Final Lap</button>
          <button class="btn btn-sm" data-act="finish">🏆 Finish Now</button>
          <button class="btn btn-sm" data-act="weather">🌦 Weather</button>
          <button class="btn btn-sm btn-gold" data-act="bugsnap">📸 Bug-Snap (F8)</button>
        </div>
      </div>
      <div class="sandbox-section">
        <div class="sandbox-label">Give Powerup</div>
        <div class="sandbox-grid-items">
          ${ALL_ITEM_IDS.map((id) => `<button class="sandbox-item-btn" data-item="${id}" title="${ITEMS[id].name}">${ITEMS[id].icon}</button>`).join('')}
        </div>
      </div>
      <div class="sandbox-section">
        <div class="sandbox-label">Jump to Track</div>
        <div class="sandbox-grid">
          ${TRACKS.map((t) => `<button class="btn btn-sm" data-track="${t.id}">${t.name.split(' ')[0]}</button>`).join('')}
        </div>
      </div>
      <div class="sandbox-section" style="display:flex;gap:6px">
        <button class="btn btn-sm btn-ghost" style="flex:1" data-act="logs">📋 Open Logs (\`)</button>
      </div>
    `;

    this.readoutEl = this.el.querySelector('[data-ref="readout"]')!;
    this.botBtn = this.el.querySelector('[data-act="bot"]')!;

    this.el.querySelector('[data-act="close"]')!.addEventListener('click', () => this.setOpen(false));
    this.el.querySelector('[data-act="boost"]')!.addEventListener('click', () => this.cb.onBoost());
    this.el.querySelector('[data-act="predator"]')!.addEventListener('click', () => this.cb.onLaunchPredator?.());
    this.el.querySelector('[data-act="bot"]')!.addEventListener('click', () => {
      const on = this.cb.onToggleBot();
      this.botBtn.textContent = on ? '🤖 Bot: ON' : '🤖 Bot: OFF';
      this.botBtn.classList.toggle('btn-primary', on);
    });
    this.el.querySelector('[data-act="glider"]')!.addEventListener('click', () => this.cb.onWarpGlider());
    this.el.querySelector('[data-act="final"]')!.addEventListener('click', () => this.cb.onFinalLap());
    this.el.querySelector('[data-act="finish"]')!.addEventListener('click', () => this.cb.onFinishNow());
    this.el.querySelector('[data-act="weather"]')?.addEventListener('click', (e) => {
      const mode = this.cb.onCycleWeather?.();
      if (mode) (e.currentTarget as HTMLButtonElement).textContent = `🌦 ${mode}`;
    });
    this.el.querySelector('[data-act="bugsnap"]')!.addEventListener('click', () => bugSnap.captureBugSnap());
    this.el.querySelector('[data-act="logs"]')!.addEventListener('click', () => this.cb.onOpenLogs());

    this.el.querySelectorAll('[data-item]').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onGiveItem((b as HTMLElement).dataset.item as ItemId);
      });
    });

    this.el.querySelectorAll('[data-track]').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onSwitchTrack((b as HTMLElement).dataset.track!, bugSnap.telemetry.cc as CCClass || 150);
      });
    });

    window.addEventListener('keydown', this.onKeyDown);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (e.code === 'F1') {
      e.preventDefault();
      this.toggle();
    } else if (e.code === 'F8') {
      e.preventDefault();
      bugSnap.captureBugSnap();
    }
  };

  public toggle(): void {
    this.setOpen(!this.open);
  }

  public setOpen(open: boolean): void {
    this.open = open;
    this.el.style.display = open ? 'flex' : 'none';
    if (open) {
      this.syncBotLabel();
      this.updateReadout();
      if (this.refreshTimer === null) {
        this.refreshTimer = window.setInterval(() => this.updateReadout(), 180);
      }
    } else if (this.refreshTimer !== null) {
      window.clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  private syncBotLabel(): void {
    const on = bugSnap.telemetry.botMode;
    this.botBtn.textContent = on ? '🤖 Bot: ON' : '🤖 Bot: OFF';
    this.botBtn.classList.toggle('btn-primary', on);
  }

  private updateReadout(): void {
    if (!this.open) return;
    this.syncBotLabel();
    this.readoutEl.textContent = this.cb.getReadout();
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    if (this.refreshTimer !== null) window.clearInterval(this.refreshTimer);
  }
}
