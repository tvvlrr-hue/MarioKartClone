export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  ts: string;
  relMs: number;
  level: LogLevel;
  tag: string;
  msg: string;
  detail?: string;
}

interface PrebootLogger {
  entries: LogEntry[];
  add: (level: LogLevel, tag: string, msg: unknown, detail?: unknown) => void;
  getErrorCount: () => number;
  clear: () => void;
  formatText: () => string;
  copyLog: (btn?: HTMLElement) => void;
  downloadLog: () => void;
  subscribe: (fn: (entry: LogEntry) => void) => () => void;
  showBootErrorPanel?: (heading?: string) => void;
}

declare global {
  interface Window {
    __SHELLSHOCK_BOOTED__?: boolean;
    __SHELLSHOCK_LOGGER__?: PrebootLogger;
  }
}

const fallbackEntries: LogEntry[] = [];
const fallbackListeners: Array<(e: LogEntry) => void> = [];
let fallbackErrors = 0;
const startTs = Date.now();

function safeString(v: unknown): string {
  if (v === undefined) return '';
  if (v === null) return 'null';
  if (v instanceof Error) {
    return `${v.name}: ${v.message}${v.stack ? '\n' + v.stack : ''}`;
  }
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

function getBridge(): PrebootLogger | null {
  return typeof window !== 'undefined' && window.__SHELLSHOCK_LOGGER__
    ? window.__SHELLSHOCK_LOGGER__
    : null;
}

function emit(level: LogLevel, tag: string, msg: unknown, detail?: unknown): void {
  const bridge = getBridge();
  if (bridge) {
    bridge.add(level, tag, msg, detail);
    return;
  }
  const entry: LogEntry = {
    ts: new Date().toISOString(),
    relMs: Date.now() - startTs,
    level,
    tag,
    msg: safeString(msg),
    detail: detail !== undefined ? safeString(detail) : undefined,
  };
  if (level === 'error') fallbackErrors++;
  fallbackEntries.push(entry);
  if (fallbackEntries.length > 500) fallbackEntries.shift();
  for (const fn of fallbackListeners) {
    try {
      fn(entry);
    } catch {}
  }
}

export const logger = {
  debug: (tag: string, msg: unknown, detail?: unknown) => emit('debug', tag, msg, detail),
  info: (tag: string, msg: unknown, detail?: unknown) => emit('info', tag, msg, detail),
  warn: (tag: string, msg: unknown, detail?: unknown) => emit('warn', tag, msg, detail),
  error: (tag: string, msg: unknown, detail?: unknown) => emit('error', tag, msg, detail),

  getEntries(): LogEntry[] {
    return getBridge()?.entries ?? fallbackEntries;
  },

  getErrorCount(): number {
    return getBridge()?.getErrorCount() ?? fallbackErrors;
  },

  clear(): void {
    const bridge = getBridge();
    if (bridge) bridge.clear();
    else {
      fallbackEntries.length = 0;
      fallbackErrors = 0;
    }
  },

  formatText(): string {
    const bridge = getBridge();
    if (bridge) return bridge.formatText();
    return fallbackEntries
      .map((e) => `[+${e.relMs}ms] [${e.level.toUpperCase()}] [${e.tag}] ${e.msg}${e.detail ? ' | ' + e.detail : ''}`)
      .join('\n');
  },

  copyToClipboard(btn?: HTMLElement): void {
    const bridge = getBridge();
    if (bridge) {
      bridge.copyLog(btn);
      return;
    }
    navigator.clipboard?.writeText(this.formatText()).catch(() => {});
  },

  downloadLogFile(): void {
    const bridge = getBridge();
    if (bridge) {
      bridge.downloadLog();
      return;
    }
    try {
      const blob = new Blob([this.formatText()], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15).replace('T', '-');
      a.href = url;
      a.download = `shellshock-gp-log-${stamp}.log`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {}
  },

  subscribe(fn: (entry: LogEntry) => void): () => void {
    const bridge = getBridge();
    if (bridge) return bridge.subscribe(fn);
    fallbackListeners.push(fn);
    return () => {
      const i = fallbackListeners.indexOf(fn);
      if (i >= 0) fallbackListeners.splice(i, 1);
    };
  },

  showFatalBootPanel(heading: string): void {
    getBridge()?.showBootErrorPanel?.(heading);
  },
};
