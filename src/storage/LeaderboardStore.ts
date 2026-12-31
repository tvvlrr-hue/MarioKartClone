import { CCClass, CC_MULTIPLIERS, TRACKS } from '../data/tracks';
import { Loadout } from '../data/roster';
import { loadVerifiedJson, saveVerifiedJson } from './SafeStorage';

export interface LeaderboardEntry {
  id: string;
  trackId: string;
  playerName: string;
  timeMs: number;
  bestLapMs: number;
  characterId: string;
  kartId: string;
  wheelId?: string;
  gliderId?: string;
  cc: CCClass;
  mode: 'GP' | 'VS' | 'TT' | 'ONLINE';
  dateIso: string;
  isPlayer: boolean;
  badge?: 'STAFF' | 'GOLD' | 'SILVER' | 'BRONZE';
}

export interface GhostSample {
  t: number; // ms
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  g: number; // 1 = gliding
}

export interface GhostRecording {
  trackId: string;
  cc: CCClass;
  playerName: string;
  timeMs: number;
  loadout: Loadout;
  samples: GhostSample[];
}

const LB_KEY = 'shellshock_leaderboards_v1';
const GHOST_KEY = 'shellshock_ghosts_v1';
const LB_SCHEMA = 1;
const GHOST_SCHEMA = 1;

export function formatTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return `${mins}:${secs.toString().padStart(2, '0')}.${millis.toString().padStart(3, '0')}`;
}

export class LeaderboardStore {
  private entries: LeaderboardEntry[] = [];
  private ghosts: Record<string, GhostRecording> = {};

  constructor() {
    this.entries = this.loadEntries();
    this.ghosts = this.loadGhosts();
    this.ensureSeeds();
  }

  private loadEntries(): LeaderboardEntry[] {
    const { data } = loadVerifiedJson<LeaderboardEntry[]>(LB_KEY, LB_SCHEMA);
    return Array.isArray(data) ? data : [];
  }

  private loadGhosts(): Record<string, GhostRecording> {
    const { data } = loadVerifiedJson<Record<string, GhostRecording>>(GHOST_KEY, GHOST_SCHEMA);
    return data && typeof data === 'object' ? data : {};
  }

  public reload(): void {
    this.entries = this.loadEntries();
    this.ghosts = this.loadGhosts();
    this.ensureSeeds();
  }

  private ensureSeeds(): void {
    const existingSeedIds = new Set(this.entries.filter((e) => !e.isPlayer).map((e) => e.id));
    let changed = false;
    const ccs: CCClass[] = [50, 100, 150, 200];

    for (const track of TRACKS) {
      for (const cc of ccs) {
        // Scale 150cc staff records gently for other CC classes
        const factor = 1 / CC_MULTIPLIERS[cc];
        for (const seed of track.staffRecords) {
          const id = `seed_${track.id}_${cc}_${seed.badge}`;
          if (!existingSeedIds.has(id)) {
            this.entries.push({
              id,
              trackId: track.id,
              playerName: seed.playerName,
              timeMs: Math.round(seed.timeMs * factor),
              bestLapMs: Math.round(seed.bestLapMs * factor),
              characterId: seed.characterId,
              kartId: seed.kartId,
              cc,
              mode: 'TT',
              dateIso: '2026-01-01',
              isPlayer: false,
              badge: seed.badge,
            });
            changed = true;
          }
        }
      }
    }
    if (changed) this.saveEntries();
  }

  public getEntries(trackId: string, cc: CCClass): LeaderboardEntry[] {
    return this.entries
      .filter((e) => e.trackId === trackId && e.cc === cc)
      .sort((a, b) => a.timeMs - b.timeMs)
      .slice(0, 25);
  }

  public getBestPlayerTime(trackId: string, cc?: CCClass): LeaderboardEntry | null {
    const list = this.entries
      .filter((e) => e.trackId === trackId && e.isPlayer && (cc === undefined || e.cc === cc))
      .sort((a, b) => a.timeMs - b.timeMs);
    return list[0] ?? null;
  }

  public submitResult(params: {
    trackId: string;
    playerName: string;
    timeMs: number;
    bestLapMs: number;
    loadout: Loadout;
    cc: CCClass;
    mode: 'GP' | 'VS' | 'TT' | 'ONLINE';
    serverHttpUrl?: string;
  }): { isNewBest: boolean; rank: number; entry: LeaderboardEntry } {
    const prevBest = this.getBestPlayerTime(params.trackId, params.cc);
    const entry: LeaderboardEntry = {
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      trackId: params.trackId,
      playerName: params.playerName.trim() || 'Racer',
      timeMs: Math.round(params.timeMs),
      bestLapMs: Math.round(params.bestLapMs),
      characterId: params.loadout.characterId,
      kartId: params.loadout.kartId,
      wheelId: params.loadout.wheelId,
      gliderId: params.loadout.gliderId,
      cc: params.cc,
      mode: params.mode,
      dateIso: new Date().toISOString().slice(0, 10),
      isPlayer: true,
    };

    this.entries.push(entry);
    // Keep up to 30 player entries per track+cc
    const matching = this.entries
      .filter((e) => e.trackId === params.trackId && e.cc === params.cc && e.isPlayer)
      .sort((a, b) => a.timeMs - b.timeMs);
    if (matching.length > 30) {
      const dropIds = new Set(matching.slice(30).map((e) => e.id));
      this.entries = this.entries.filter((e) => !dropIds.has(e.id));
    }

    this.saveEntries();
    const sorted = this.getEntries(params.trackId, params.cc);
    const rank = sorted.findIndex((e) => e.id === entry.id) + 1;
    const isNewBest = !prevBest || entry.timeMs < prevBest.timeMs;

    if (params.serverHttpUrl) {
      this.pushToServer(params.serverHttpUrl, entry).catch(() => {});
    }

    return { isNewBest, rank: rank || sorted.length, entry };
  }

  public saveGhostIfBest(ghost: GhostRecording): boolean {
    const key = `${ghost.trackId}_${ghost.cc}`;
    const existing = this.ghosts[key];
    if (!existing || ghost.timeMs < existing.timeMs) {
      this.ghosts[key] = ghost;
      saveVerifiedJson(GHOST_KEY, GHOST_SCHEMA, this.ghosts);
      return true;
    }
    return false;
  }

  public getGhost(trackId: string, cc: CCClass): GhostRecording | null {
    return this.ghosts[`${trackId}_${cc}`] ?? null;
  }

  public clearPlayerRecords(): void {
    this.entries = this.entries.filter((e) => !e.isPlayer);
    this.ghosts = {};
    this.saveEntries();
    try {
      localStorage.removeItem(GHOST_KEY);
    } catch {}
  }

  private saveEntries(): void {
    saveVerifiedJson(LB_KEY, LB_SCHEMA, this.entries);
  }

  public async fetchFromServer(httpUrl: string, trackId: string, cc: CCClass): Promise<LeaderboardEntry[] | null> {
    try {
      const url = `${httpUrl.replace(/\/$/, '')}/api/leaderboard?trackId=${encodeURIComponent(trackId)}&cc=${cc}`;
      const res = await fetch(url);
      if (!res.ok) return null;
      return (await res.json()) as LeaderboardEntry[];
    } catch {
      return null;
    }
  }

  private async pushToServer(httpUrl: string, entry: LeaderboardEntry): Promise<void> {
    await fetch(`${httpUrl.replace(/\/$/, '')}/api/leaderboard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
  }
}
