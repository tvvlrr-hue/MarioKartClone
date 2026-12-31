import { LogEntry, logger } from '../debug/Logger';
import { bugSnap } from '../debug/BugSnap';

type LogFilter = 'ALL' | 'ERROR' | 'WARN' | 'BOOT' | 'WEBGL' | 'RACE' | 'NET';

export class LogDrawer {
  public readonly chip: HTMLButtonElement;
  public readonly overlay: HTMLDivElement;
  public onOpenSandbox?: () => void;
  private listEl: HTMLDivElement;
  private statusEl: HTMLDivElement;
  private badgeEl: HTMLSpanElement;
  private filter: LogFilter = 'ALL';
  private open = false;
  private unsub: (() => void) | null = null;
  private fpsRafId: number | null = null;
  private fpsFrames = 0;
  private fpsLastTs = performance.now();
  private currentFps = 0;
  private currentScreen = 'menu';
  private webglLabel = 'initializing';

  constructor() {
    this.chip = document.createElement('button');
    this.chip.className = 'log-chip';
    this.chip.title = 'Open Diagnostic Logs (F9 or `)';
    this.chip.innerHTML = `📋 Logs <span class="log-badge" style="display:none">0</span>`;
    this.badgeEl = this.chip.querySelector('.log-badge')!;
    this.chip.addEventListener('click', () => this.toggle());

    this.overlay = document.createElement('div');
    this.overlay.className = 'log-drawer';
    this.overlay.style.display = 'none';
    this.overlay.innerHTML = `
      <div class="log-drawer-header">
        <div>
          <strong>SHELLSHOCK GP — Diagnostic Log Console</strong>
          <span style="font-size:11px;color:var(--text-muted);margin-left:8px">(F9 or \` to toggle)</span>
        </div>
        <div class="log-drawer-actions">
          <button class="btn btn-sm btn-gold" data-act="bugsnap">📸 Bug-Snap (F8)</button>
          <button class="btn btn-sm" data-act="sandbox">🛠 Sandbox (F1)</button>
          <button class="btn btn-sm btn-cyan" data-act="copy">Copy Log</button>
          <button class="btn btn-sm" data-act="download">Download .log</button>
          <button class="btn btn-sm btn-ghost" data-act="clear">Clear</button>
          <button class="btn btn-sm btn-primary" data-act="close">Close</button>
        </div>
      </div>
      <div class="log-status-strip"></div>
      <div class="log-filters">
        ${(['ALL', 'ERROR', 'WARN', 'BOOT', 'WEBGL', 'RACE', 'NET'] as LogFilter[])
          .map((f) => `<button class="log-filter-btn ${f === 'ALL' ? 'active' : ''}" data-filter="${f}">${f}</button>`)
          .join('')}
      </div>
      <div class="log-list"></div>
    `;

    this.statusEl = this.overlay.querySelector('.log-status-strip')!;
    this.listEl = this.overlay.querySelector('.log-list')!;

    this.overlay.querySelector('[data-act="bugsnap"]')!.addEventListener('click', () => {
      bugSnap.captureBugSnap();
      this.renderEntries();
    });
    this.overlay.querySelector('[data-act="sandbox"]')!.addEventListener('click', () => {
      this.setOpen(false);
      this.onOpenSandbox?.();
    });
    this.overlay.querySelector('[data-act="copy"]')!.addEventListener('click', (e) => {
      const btn = e.currentTarget as HTMLButtonElement;
      logger.copyToClipboard(btn);
      const orig = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = orig || 'Copy Log'; }, 1400);
    });
    this.overlay.querySelector('[data-act="download"]')!.addEventListener('click', () => logger.downloadLogFile());
    this.overlay.querySelector('[data-act="clear"]')!.addEventListener('click', () => {
      logger.clear();
      this.updateBadge();
      this.renderEntries();
    });
    this.overlay.querySelector('[data-act="close"]')!.addEventListener('click', () => this.setOpen(false));

    this.overlay.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filter = (btn as HTMLElement).dataset.filter as LogFilter;
        this.overlay.querySelectorAll('[data-filter]').forEach((x) => x.classList.remove('active'));
        btn.classList.add('active');
        this.renderEntries();
      });
    });

    window.addEventListener('keydown', this.onKeyDown);

    this.unsub = logger.subscribe(() => {
      this.updateBadge();
      if (this.open) this.renderEntries();
    });

    this.updateBadge();
    this.startFpsMeter();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (e.code === 'F9' || e.code === 'Backquote') {
      e.preventDefault();
      this.toggle();
    }
  };

  private startFpsMeter(): void {
    const tick = (now: number) => {
      this.fpsFrames++;
      if (now - this.fpsLastTs >= 1000) {
        this.currentFps = Math.round((this.fpsFrames * 1000) / (now - this.fpsLastTs));
        this.fpsFrames = 0;
        this.fpsLastTs = now;
        if (this.open) this.renderStatus();
      }
      this.fpsRafId = requestAnimationFrame(tick);
    };
    this.fpsRafId = requestAnimationFrame(tick);
  }

  public setContext(screen: string, webglLabel?: string): void {
    this.currentScreen = screen;
    if (webglLabel) this.webglLabel = webglLabel;
    if (this.open) this.renderStatus();
  }

  public toggle(): void {
    this.setOpen(!this.open);
  }

  public setOpen(open: boolean): void {
    this.open = open;
    this.overlay.style.display = open ? 'flex' : 'none';
    if (open) {
      this.renderStatus();
      this.renderEntries();
    }
  }

  private updateBadge(): void {
    const count = logger.getErrorCount();
    this.badgeEl.style.display = count > 0 ? 'inline-flex' : 'none';
    this.badgeEl.textContent = String(count);
  }

  private renderStatus(): void {
    this.statusEl.innerHTML = `
      <span><strong>Protocol:</strong> ${location.protocol}</span>
      <span><strong>Screen:</strong> ${this.currentScreen}</span>
      <span><strong>WebGL/GPU:</strong> ${this.escape(this.webglLabel)}</span>
      <span><strong>FPS:</strong> ${this.currentFps}</span>
      <span><strong>Errors:</strong> <span style="color:${logger.getErrorCount() > 0 ? '#f87171' : '#86efac'}">${logger.getErrorCount()}</span></span>
    `;
  }

  private renderEntries(): void {
    const all = logger.getEntries();
    const filtered = all.filter((e) => {
      if (this.filter === 'ALL') return true;
      if (this.filter === 'ERROR') return e.level === 'error';
      if (this.filter === 'WARN') return e.level === 'warn' || e.level === 'error';
      return e.tag.toUpperCase().includes(this.filter);
    });

    if (filtered.length === 0) {
      this.listEl.innerHTML = `<div class="log-empty">No matching log entries.</div>`;
      return;
    }

    this.listEl.innerHTML = filtered
      .map((e: LogEntry) => {
        const cls = `log-entry log-entry-${e.level}`;
        const detail = e.detail ? `<div class="log-detail">${this.escape(e.detail)}</div>` : '';
        return `
          <div class="${cls}">
            <span class="log-time">+${e.relMs}ms</span>
            <span class="log-lvl">${e.level.toUpperCase()}</span>
            <span class="log-tag">[${this.escape(e.tag)}]</span>
            <span class="log-msg">${this.escape(e.msg)}</span>
            ${detail}
          </div>
        `;
      })
      .join('');
    this.listEl.scrollTop = this.listEl.scrollHeight;
  }

  private escape(s: string): string {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    if (this.unsub) this.unsub();
    if (this.fpsRafId !== null) cancelAnimationFrame(this.fpsRafId);
  }
}
