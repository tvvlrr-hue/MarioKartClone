export interface ProfilerSampleInfo {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  weather?: string;
  mode?: string;
}

const MAX_SAMPLES = 120;

/**
 * Live Performance Profiler Overlay (canonical F2 hotkey).
 * Displays rolling 120-frame sparkline, P50/P95/P99 frame times, draw calls,
 * triangle count, geometry/texture counts, and active weather/mode.
 */
export class ProfilerOverlay {
  public readonly el: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly metricsEl: HTMLDivElement;
  private readonly samples: number[] = [];
  private open = false;
  private lastInfo: ProfilerSampleInfo = {
    calls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    weather: '-',
    mode: '-',
  };
  private frameCounter = 0;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'profiler-overlay';
    this.el.style.display = 'none';
    this.el.innerHTML = `
      <div class="profiler-header">
        <span>📊 PROFILER <small>(F2)</small></span>
        <button class="profiler-close" data-act="close" title="Close Profiler">✕</button>
      </div>
      <canvas class="profiler-graph" width="180" height="48"></canvas>
      <div class="profiler-metrics" data-ref="metrics">Waiting for frames...</div>
    `;

    this.canvas = this.el.querySelector('.profiler-graph')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.metricsEl = this.el.querySelector('[data-ref="metrics"]')!;

    this.el.querySelector('[data-act="close"]')!.addEventListener('click', () => this.setOpen(false));
    window.addEventListener('keydown', this.onKeyDown);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (e.code === 'F2') {
      e.preventDefault();
      this.toggle();
    }
  };

  public toggle(): void {
    this.setOpen(!this.open);
  }

  public setOpen(open: boolean): void {
    this.open = open;
    this.el.style.display = open ? 'block' : 'none';
    if (open) this.draw();
  }

  public isOpen(): boolean {
    return this.open;
  }

  public recordFrame(dtMs: number, info?: ProfilerSampleInfo): void {
    const clamped = Math.max(0.1, Math.min(200, dtMs));
    this.samples.push(clamped);
    if (this.samples.length > MAX_SAMPLES) this.samples.shift();
    if (info) this.lastInfo = info;
    this.frameCounter++;
    if (this.open && this.frameCounter % 3 === 0) {
      this.draw();
    }
  }

  private draw(): void {
    const n = this.samples.length;
    if (n === 0) return;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx.fillRect(0, 0, w, h);

    const maxMs = 42;
    // 16.7ms (60 FPS) dashed reference line
    const y60 = h - (16.67 / maxMs) * h;
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(0, y60);
    ctx.lineTo(w, y60);
    ctx.stroke();
    ctx.restore();

    const barW = w / MAX_SAMPLES;
    const startX = w - n * barW;
    for (let i = 0; i < n; i++) {
      const ms = this.samples[i];
      const bh = Math.max(2, Math.min(h, (ms / maxMs) * h));
      ctx.fillStyle = ms <= 16.7 ? '#22c55e' : ms <= 33.3 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(startX + i * barW, h - bh, Math.max(1, barW - 0.25), bh);
    }

    const sorted = [...this.samples].sort((a, b) => a - b);
    const pick = (p: number) => sorted[Math.min(n - 1, Math.floor(n * p))].toFixed(1);
    const avgMs = this.samples.reduce((a, b) => a + b, 0) / n;
    const fps = avgMs > 0 ? Math.round(1000 / avgMs) : 0;
    const inf = this.lastInfo;
    const trisK = (inf.triangles / 1000).toFixed(1);

    this.metricsEl.innerHTML = [
      `<div><b>FPS</b> <span>${fps}</span> · <b>Sim</b> <span>60Hz</span></div>`,
      `<div><b>P50/95/99</b> <span>${pick(0.5)}/${pick(0.95)}/${pick(0.99)}ms</span></div>`,
      `<div><b>Calls</b> <span>${inf.calls}</span> · <b>Tris</b> <span>${trisK}k</span></div>`,
      `<div><b>Geo/Tex</b> <span>${inf.geometries}/${inf.textures}</span></div>`,
      `<div><b>Weather</b> <span>${inf.weather || '-'}</span> · <span>${inf.mode || '-'}</span></div>`,
    ].join('');
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
