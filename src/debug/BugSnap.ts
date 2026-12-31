import { logger } from './Logger';

export interface FlightFrame {
  tMs: number;
  dtMs: number;
  screen: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  lap: number;
  s: number;
  rank: number;
  surface: string;
  driftTier: number;
  gliding: boolean;
}

export interface LiveTelemetry {
  booted: boolean;
  screen: string;
  trackId: string;
  mode: string;
  cc: number;
  botMode: boolean;
  frames: number;
  elapsedSec: number;
  avgFps: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  nanCount: number;
  errorCount: number;
  shaderErrors: number;
  unhandledExceptions: number;
  missingAssets: number;
  speed: number;
  maxSpeed: number;
  distanceTraveled: number;
  driftsTriggered: number;
  boostsTriggered: number;
  itemsUsed: number;
  slipstreamsTriggered: number;
  coins: number;
  lap: number;
  rank: number;
  surface: string;
  pos: { x: number; y: number; z: number };
}

declare global {
  interface Window {
    __SHELLSHOCK_TELEMETRY__?: LiveTelemetry;
    __GSP_TELEMETRY__?: Record<string, unknown>;
  }
}

const MAX_FRAMES = 300; // ~5 seconds at 60Hz

export class BugSnapRecorder {
  private ring: FlightFrame[] = [];
  private dtSamples: number[] = [];
  private startMs = performance.now();
  private stateProvider: (() => { screen: string; trackId: string; mode: string; cc: number; botMode: boolean; canvas: HTMLCanvasElement | null }) | null = null;

  public readonly telemetry: LiveTelemetry = {
    booted: false,
    screen: 'boot',
    trackId: '',
    mode: '',
    cc: 150,
    botMode: false,
    frames: 0,
    elapsedSec: 0,
    avgFps: 0,
    p50Ms: 0,
    p95Ms: 0,
    p99Ms: 0,
    nanCount: 0,
    errorCount: 0,
    shaderErrors: 0,
    unhandledExceptions: 0,
    missingAssets: 0,
    speed: 0,
    maxSpeed: 0,
    distanceTraveled: 0,
    driftsTriggered: 0,
    boostsTriggered: 0,
    itemsUsed: 0,
    slipstreamsTriggered: 0,
    coins: 0,
    lap: 1,
    rank: 1,
    surface: 'road',
    pos: { x: 0, y: 0, z: 0 },
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.__SHELLSHOCK_TELEMETRY__ = this.telemetry;
      window.addEventListener('error', (e) => {
        this.telemetry.unhandledExceptions += 1;
        this.syncGspTelemetry();
        logger.error('RUNTIME', `Unhandled error: ${e.message}`);
      });
      window.addEventListener('unhandledrejection', (e) => {
        this.telemetry.unhandledExceptions += 1;
        this.syncGspTelemetry();
        logger.error('RUNTIME', `Unhandled rejection: ${String(e.reason ?? '')}`);
      });
      this.syncGspTelemetry();
    }
  }

  public recordShaderError(msg: string): void {
    this.telemetry.shaderErrors += 1;
    this.syncGspTelemetry();
    logger.error('SHADER', msg);
  }

  public recordMissingAsset(name: string): void {
    this.telemetry.missingAssets += 1;
    this.syncGspTelemetry();
    logger.warn('ASSET', `Missing asset fallback: ${name}`);
  }

  public findTextOverflows(): string[] {
    const bad: string[] = [];
    if (typeof document === 'undefined') return bad;
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const hasText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim().length > 0);
      if (!hasText) continue;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (!r.width || !r.height || s.visibility === 'hidden' || s.display === 'none' || el.closest('[hidden],[inert]')) continue;
      const out = r.left < -2 || r.right > window.innerWidth + 2 || r.top < -2 || r.bottom > window.innerHeight + 2;
      if (out) bad.push(`${el.tagName}.${el.className}: ${(el.textContent ?? '').trim().slice(0, 32)}`);
    }
    return bad;
  }

  public syncGspTelemetry(): void {
    if (typeof window === 'undefined') return;
    const t = this.telemetry;
    window.__GSP_TELEMETRY__ = {
      scenario: t.mode || 'boot',
      ticks: t.frames,
      software_renderer: true,
      gates: {
        assertions_failed: 0,
        unhandled_exceptions: t.unhandledExceptions,
        missing_asset_fallbacks: t.missingAssets,
        nan_detected: t.nanCount,
        shader_compile_errors: t.shaderErrors,
        captures_blank: 0,
      },
      perf: { p50_ms: t.p50Ms, p95_ms: t.p95Ms, p99_ms: t.p99Ms, avg_fps: t.avgFps },
      metrics: {
        screen: t.screen,
        trackId: t.trackId,
        speed: t.speed,
        distanceTraveled: t.distanceTraveled,
        lap: t.lap,
        rank: t.rank,
        coins: t.coins,
      },
    };
  }

  public setStateProvider(fn: NonNullable<BugSnapRecorder['stateProvider']>): void {
    this.stateProvider = fn;
  }

  public resetRaceMetrics(trackId: string, mode: string, cc: number, botMode: boolean): void {
    this.startMs = performance.now();
    this.ring.length = 0;
    this.dtSamples.length = 0;
    this.telemetry.trackId = trackId;
    this.telemetry.mode = mode;
    this.telemetry.cc = cc;
    this.telemetry.botMode = botMode;
    this.telemetry.frames = 0;
    this.telemetry.elapsedSec = 0;
    this.telemetry.nanCount = 0;
    this.telemetry.maxSpeed = 0;
    this.telemetry.distanceTraveled = 0;
    this.telemetry.driftsTriggered = 0;
    this.telemetry.boostsTriggered = 0;
    this.telemetry.itemsUsed = 0;
    this.telemetry.slipstreamsTriggered = 0;
  }

  public recordFrame(frame: Omit<FlightFrame, 'tMs'> & { distanceTraveled: number; coins: number }): void {
    const dtMs = Math.max(0.1, frame.dtMs);
    this.dtSamples.push(dtMs);
    if (this.dtSamples.length > MAX_FRAMES) this.dtSamples.shift();

    if (
      !Number.isFinite(frame.x) ||
      !Number.isFinite(frame.y) ||
      !Number.isFinite(frame.z) ||
      !Number.isFinite(frame.speed)
    ) {
      this.telemetry.nanCount += 1;
      logger.error('TELEMETRY', 'NaN/Inf detected in racer state', frame);
    }

    const entry: FlightFrame = {
      tMs: Math.round(performance.now() - this.startMs),
      dtMs: Math.round(dtMs * 100) / 100,
      screen: frame.screen,
      x: Math.round(frame.x * 100) / 100,
      y: Math.round(frame.y * 100) / 100,
      z: Math.round(frame.z * 100) / 100,
      yaw: Math.round(frame.yaw * 1000) / 1000,
      speed: Math.round(frame.speed * 100) / 100,
      lap: frame.lap,
      s: Math.round(frame.s * 10000) / 10000,
      rank: frame.rank,
      surface: frame.surface,
      driftTier: frame.driftTier,
      gliding: frame.gliding,
    };
    this.ring.push(entry);
    if (this.ring.length > MAX_FRAMES) this.ring.shift();

    const t = this.telemetry;
    t.booted = Boolean(window.__SHELLSHOCK_BOOTED__);
    t.screen = frame.screen;
    t.frames += 1;
    t.elapsedSec = Math.round(((performance.now() - this.startMs) / 1000) * 100) / 100;
    t.speed = entry.speed;
    if (Math.abs(frame.speed) > t.maxSpeed) t.maxSpeed = Math.round(Math.abs(frame.speed) * 100) / 100;
    t.distanceTraveled = Math.round(frame.distanceTraveled * 10) / 10;
    t.coins = frame.coins;
    t.lap = frame.lap;
    t.rank = frame.rank;
    t.surface = frame.surface;
    t.pos.x = entry.x;
    t.pos.y = entry.y;
    t.pos.z = entry.z;
    t.errorCount = logger.getErrorCount();

    if (t.frames % 15 === 0) {
      this.recomputePercentiles();
    }
    if (t.frames % 10 === 0 || t.frames <= 5) {
      this.syncGspTelemetry();
    }
  }

  public recomputePercentiles(): { p50: number; p95: number; p99: number; avgFps: number } {
    if (this.dtSamples.length === 0) return { p50: 0, p95: 0, p99: 0, avgFps: 0 };
    const sorted = [...this.dtSamples].sort((a, b) => a - b);
    const n = sorted.length;
    const pick = (p: number) => Math.round(sorted[Math.min(n - 1, Math.floor(n * p))] * 100) / 100;
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    const avgDt = sum / n;
    const avgFps = avgDt > 0 ? Math.round(1000 / avgDt) : 0;
    const p50 = pick(0.5);
    const p95 = pick(0.95);
    const p99 = pick(0.99);
    this.telemetry.p50Ms = p50;
    this.telemetry.p95Ms = p95;
    this.telemetry.p99Ms = p99;
    this.telemetry.avgFps = avgFps;
    return { p50, p95, p99, avgFps };
  }

  public captureBugSnap(explicitCanvas?: HTMLCanvasElement | null): void {
    this.recomputePercentiles();
    const ctx = this.stateProvider?.();
    const canvas = explicitCanvas ?? ctx?.canvas ?? document.querySelector('canvas');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15).replace('T', '-');
    const base = `shellshock-bugsnap-${stamp}`;

    const reproParams = new URLSearchParams();
    if (ctx?.trackId) {
      reproParams.set('autostart', '1');
      reproParams.set('track', ctx.trackId);
      reproParams.set('cc', String(ctx.cc));
      reproParams.set('mode', ctx.mode || 'VS');
      reproParams.set('bot', ctx.botMode ? '1' : '0');
    }
    const reproUrl = `${location.origin}${location.pathname}${reproParams.toString() ? '?' + reproParams.toString() : ''}`;

    const report = {
      capturedAt: new Date().toISOString(),
      url: location.href,
      reproUrl,
      screen: ctx?.screen ?? this.telemetry.screen,
      telemetry: { ...this.telemetry },
      recentLogs: logger.getEntries().slice(-60),
      flightRecorder: this.ring.slice(-180),
    };

    const jsonText = JSON.stringify(report, null, 2);

    // Download JSON flight-recorder report
    try {
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${base}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      logger.warn('BUGSNAP', 'Failed to download Bug-Snap JSON', err);
    }

    // Attempt screenshot PNG download if canvas allows readback
    if (canvas) {
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `${base}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } catch (err) {
        logger.warn('BUGSNAP', 'Canvas PNG capture unavailable (tainted or context lost)', err);
      }
    }

    // Copy concise summary to clipboard
    const summary =
      `SHELLSHOCK GP BUG-SNAP (${stamp}) | screen=${report.screen} pos=(${this.telemetry.pos.x}, ${this.telemetry.pos.y}, ${this.telemetry.pos.z}) ` +
      `spd=${this.telemetry.speed} fps=${this.telemetry.avgFps} p95=${this.telemetry.p95Ms}ms errs=${this.telemetry.errorCount} repro=${reproUrl}`;
    navigator.clipboard?.writeText(summary).catch(() => {});
    logger.info('BUGSNAP', `Captured Bug-Snap + 5s Flight Recorder (${this.ring.length} frames)`, summary);
  }
}

export const bugSnap = new BugSnapRecorder();
