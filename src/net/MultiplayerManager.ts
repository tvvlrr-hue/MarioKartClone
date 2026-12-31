import { CCClass } from '../data/tracks';
import { Loadout } from '../data/roster';
import { CanonicalFinishRow, NetRacerState } from '../game/RaceEngine';
export type { CanonicalFinishRow };
import { ItemNetworkAction } from '../game/ItemSystem';
import type { ArenaThemeId } from '../rendering/ArenaBuilder';

export type OnlineGameMode = 'RACE' | 'SOCCER';

export interface NetArenaCarState {
  id: string;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  yaw: number; pitch: number; roll: number;
  boost: number; boosting: boolean;
  ballImpulse?: [number, number, number];
}

export interface NetArenaState {
  bx: number; by: number; bz: number;
  bvx: number; bvy: number; bvz: number;
  blueScore: number; orangeScore: number;
  timeRemaining: number; overtime: boolean;
  cars: NetArenaCarState[];
}

export interface LobbyPlayer {
  id: string;
  name: string;
  loadout: Loadout;
  isHost: boolean;
  ready: boolean;
}

export interface AIRacerSlot {
  id: string;
  name: string;
  loadout: Loadout;
}

export interface PublicRoomSummary {
  roomCode: string;
  hostName: string;
  roomName: string;
  description: string;
  gameMode: OnlineGameMode;
  arenaTheme: ArenaThemeId;
  trackId: string;
  cc: CCClass;
  playerCount: number;
  maxPlayers: number;
  inRace: boolean;
}

export interface LobbyState {
  roomCode: string;
  roomName: string;
  description: string;
  maxPlayers: number;
  gameMode: OnlineGameMode;
  arenaTheme: ArenaThemeId;
  arenaDuration: number;
  trackId: string;
  cc: CCClass;
  fillAI: boolean;
  isPublic: boolean;
  players: LobbyPlayer[];
  aiRacers?: AIRacerSlot[];
  inRace: boolean;
}

type ServerPacket =
  | { type: 'welcome'; playerId: string; roomCode: string }
  | { type: 'lobby'; state: LobbyState }
  | { type: 'start'; state: LobbyState; startedAt?: number }
  | { type: 'state'; data: NetRacerState }
  | { type: 'states'; list: NetRacerState[] }
  | { type: 'arena_state'; data: NetArenaState }
  | { type: 'arena_car'; data: NetArenaCarState }
  | { type: 'arena_finish'; result: unknown }
  | { type: 'item'; data: ItemNetworkAction }
  | { type: 'finish'; id: string; timeMs: number; bestLapMs: number }
  | { type: 'finish_countdown'; endsAt: number }
  | { type: 'race_results'; rows: CanonicalFinishRow[] }
  | { type: 'player_left'; id: string; newHostId?: string }
  | { type: 'rematch'; state?: LobbyState }
  | { type: 'error'; message: string };

export interface NetHealth {
  connected: boolean;
  pingMs: number;
  linkState: 'good' | 'degraded' | 'frozen';
}

export interface MultiplayerCallbacks {
  onLobbyChange?: (state: LobbyState | null) => void;
  onStatus?: (status: string, isError?: boolean) => void;
  onRaceStart?: (state: LobbyState) => void;
  onRemoteState?: (data: NetRacerState) => void;
  onRemoteStates?: (list: NetRacerState[]) => void;
  onRemoteArenaState?: (data: NetArenaState) => void;
  onRemoteArenaCar?: (data: NetArenaCarState) => void;
  onArenaFinish?: (result: unknown) => void;
  onRemoteItem?: (data: ItemNetworkAction) => void;
  onRemoteFinish?: (id: string, timeMs: number, bestLapMs: number) => void;
  onFinishCountdown?: (endsAtMs: number) => void;
  onRaceResults?: (rows: CanonicalFinishRow[]) => void;
  onRemotePlayerLeft?: (id: string, newHostId?: string) => void;
  onHostChanged?: (isHost: boolean) => void;
  onReturnToLobby?: () => void;
  onNetHealth?: (health: NetHealth) => void;
}

export const DEFAULT_CLOUDFLARE_ORIGIN = 'https://shellshock-gp.project-json.workers.dev';

export function resolveMultiplayerOrigin(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const override = params.get('mpServer')?.trim();
    if (override) {
      return override.replace(/\/+$/, '');
    }
    if (
      window.location.protocol === 'https:' &&
      window.location.hostname.endsWith('.workers.dev')
    ) {
      return window.location.origin;
    }
  } catch {}
  return DEFAULT_CLOUDFLARE_ORIGIN;
}

function toWebSocketOrigin(httpOrigin: string): string {
  if (httpOrigin.startsWith('https://')) return 'wss://' + httpOrigin.slice('https://'.length);
  if (httpOrigin.startsWith('http://')) return 'ws://' + httpOrigin.slice('http://'.length);
  return httpOrigin;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export class MultiplayerManager {
  private ws: WebSocket | null = null;
  private keepaliveTimer: number | null = null;
  private connectTimer: number | null = null;
  private manualDisconnect = false;
  private receivedError = false;
  private cb: MultiplayerCallbacks;
  private lastPingSentMs = 0;
  private lastRxMs = 0;
  private pingMs = 0;

  public readonly serverOrigin: string;
  public isHost = false;
  public localId = '';
  public lobby: LobbyState | null = null;
  public connected = false;

  constructor(cb: MultiplayerCallbacks) {
    this.cb = cb;
    this.serverOrigin = resolveMultiplayerOrigin();
  }

  public async fetchPublicRooms(): Promise<PublicRoomSummary[]> {
    try {
      const res = await fetch(`${this.serverOrigin}/api/rooms`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { ok?: boolean; rooms?: PublicRoomSummary[] };
      return Array.isArray(data?.rooms) ? data.rooms : [];
    } catch {
      return [];
    }
  }

  public getInviteUrl(): string {
    if (!this.lobby) return this.serverOrigin;
    return `${this.serverOrigin}/?join=${encodeURIComponent(this.lobby.roomCode)}`;
  }

  public hostRoom(
    name: string,
    loadout: Loadout,
    opts: {
      gameMode?: OnlineGameMode;
      arenaTheme?: ArenaThemeId;
      arenaDuration?: number;
      trackId?: string;
      cc?: CCClass;
      isPublic?: boolean;
      fillAI?: boolean;
      roomName?: string;
      description?: string;
      maxPlayers?: number;
    } = {}
  ): void {
    const code = generateRoomCode();
    this.connectRoom(code, {
      create: true,
      name,
      loadout,
      gameMode: opts.gameMode ?? 'RACE',
      arenaTheme: opts.arenaTheme ?? 'cyber_dome',
      arenaDuration: opts.arenaDuration ?? 180,
      trackId: opts.trackId ?? 'sunburst',
      cc: opts.cc ?? 150,
      fillAI: opts.fillAI ?? true,
      isPublic: opts.isPublic ?? true,
      roomName: opts.roomName ?? '',
      description: opts.description ?? '',
      maxPlayers: opts.maxPlayers ?? 8,
    });
  }

  public joinRoom(roomCodeInput: string, name: string, loadout: Loadout): void {
    const code = roomCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4 || code.length > 6) {
      this.cb.onStatus?.('Please enter a valid 4-character room code.', true);
      return;
    }
    this.connectRoom(code, {
      create: false,
      name,
      loadout,
    });
  }

  private connectRoom(
    code: string,
    joinPayload: {
      create: boolean;
      name: string;
      loadout: Loadout;
      gameMode?: OnlineGameMode;
      arenaTheme?: ArenaThemeId;
      arenaDuration?: number;
      trackId?: string;
      cc?: CCClass;
      fillAI?: boolean;
      isPublic?: boolean;
      roomName?: string;
      description?: string;
      maxPlayers?: number;
    }
  ): void {
    this.disconnect();
    this.manualDisconnect = false;
    this.receivedError = false;
    this.isHost = joinPayload.create;
    this.cb.onStatus?.(joinPayload.create ? `Creating room ${code} on Cloudflare Edge...` : `Joining room ${code}...`);

    const wsUrl = `${toWebSocketOrigin(this.serverOrigin)}/ws/room/${encodeURIComponent(code)}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch (err) {
      this.cb.onStatus?.(`Could not open multiplayer connection: ${String(err)}`, true);
      return;
    }
    this.ws = ws;

    this.connectTimer = window.setTimeout(() => {
      if (!this.connected && this.ws === ws) {
        this.receivedError = true;
        this.cb.onStatus?.(`Timed out connecting to room ${code}. Check internet connection.`, true);
        try {
          ws.close();
        } catch {}
      }
    }, 8000);

    ws.addEventListener('message', (ev) => {
      if (this.ws !== ws) return;
      this.lastRxMs = performance.now();
      const raw = typeof ev.data === 'string' ? ev.data : '';
      if (!raw) return;
      if (raw === 'PONG') {
        if (this.lastPingSentMs > 0) {
          const rtt = Math.max(1, Math.round(this.lastRxMs - this.lastPingSentMs));
          this.pingMs = this.pingMs > 0 ? Math.round(this.pingMs * 0.65 + rtt * 0.35) : rtt;
          this.lastPingSentMs = 0;
          this.cb.onNetHealth?.(this.getNetworkHealth());
        }
        return;
      }

      let pkt: ServerPacket;
      try {
        pkt = JSON.parse(raw) as ServerPacket;
      } catch {
        return;
      }
      if (!pkt || typeof pkt !== 'object') return;

      if (pkt.type === 'welcome') {
        this.localId = pkt.playerId;
        this.sendRaw({
          type: 'join',
          ...joinPayload,
        });
      } else if (pkt.type === 'lobby') {
        const wasConnected = this.connected;
        this.clearConnectTimer();
        this.connected = true;
        this.applyLobbyState(pkt.state);
        if (!wasConnected) {
          this.startKeepalive();
          this.cb.onStatus?.(
            this.isHost
              ? `Room ${pkt.state.roomCode} live! Share the code or invite link.`
              : `Connected to room ${pkt.state.roomCode}!`
          );
        }
        this.cb.onLobbyChange?.(this.lobby);
      } else if (pkt.type === 'start') {
        this.applyLobbyState(pkt.state);
        this.cb.onRaceStart?.(pkt.state);
      } else if (pkt.type === 'state') {
        this.cb.onRemoteState?.(pkt.data);
      } else if (pkt.type === 'states') {
        this.cb.onRemoteStates?.(pkt.list);
      } else if (pkt.type === 'item') {
        this.cb.onRemoteItem?.(pkt.data);
      } else if (pkt.type === 'finish') {
        this.cb.onRemoteFinish?.(pkt.id, pkt.timeMs, pkt.bestLapMs);
      } else if (pkt.type === 'finish_countdown') {
        this.cb.onFinishCountdown?.(pkt.endsAt);
      } else if (pkt.type === 'race_results') {
        this.cb.onRaceResults?.(pkt.rows);
      } else if (pkt.type === 'player_left') {
        this.cb.onRemotePlayerLeft?.(pkt.id, pkt.newHostId);
      } else if (pkt.type === 'rematch') {
        if (pkt.state) this.applyLobbyState(pkt.state);
        this.cb.onReturnToLobby?.();
      } else if (pkt.type === 'arena_state' && pkt.data) {
        this.cb.onRemoteArenaState?.(pkt.data);
      } else if (pkt.type === 'arena_car' && pkt.data) {
        this.cb.onRemoteArenaCar?.(pkt.data);
      } else if (pkt.type === 'arena_finish') {
        this.cb.onArenaFinish?.(pkt.result);
      } else if (pkt.type === 'error') {
        this.receivedError = true;
        this.clearConnectTimer();
        this.cb.onStatus?.(pkt.message || 'Room error.', true);
      }
    });

    ws.addEventListener('error', () => {
      if (this.ws !== ws) return;
      this.receivedError = true;
      this.clearConnectTimer();
      this.cb.onStatus?.(`Could not reach Cloudflare multiplayer server (${this.serverOrigin}).`, true);
    });

    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.clearTimers();
      const wasConnected = this.connected;
      this.connected = false;
      this.ws = null;
      this.lobby = null;
      this.isHost = false;
      if (!this.manualDisconnect && !this.receivedError && wasConnected) {
        this.cb.onStatus?.('Disconnected from multiplayer room.', true);
      }
      if (!this.manualDisconnect) {
        this.cb.onLobbyChange?.(null);
      }
    });
  }

  private applyLobbyState(next: LobbyState): void {
    this.lobby = next;
    const me = next.players.find((p) => p.id === this.localId);
    const nextHost = Boolean(me?.isHost);
    const changed = nextHost !== this.isHost;
    this.isHost = nextHost;
    if (changed) {
      this.cb.onHostChanged?.(nextHost);
      if (nextHost && this.connected) {
        this.cb.onStatus?.(`You are now the host of room ${next.roomCode}!`);
      }
    }
  }

  public getNetworkHealth(): NetHealth {
    if (!this.connected) {
      return { connected: false, pingMs: 0, linkState: 'frozen' };
    }
    const age = this.lastRxMs > 0 ? performance.now() - this.lastRxMs : 0;
    const linkState: NetHealth['linkState'] = age > 8000 ? 'frozen' : age > 3000 ? 'degraded' : 'good';
    return { connected: true, pingMs: this.pingMs, linkState };
  }

  private startKeepalive(): void {
    if (this.keepaliveTimer !== null) window.clearInterval(this.keepaliveTimer);
    this.lastRxMs = performance.now();
    this.keepaliveTimer = window.setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        try {
          if (this.lastPingSentMs === 0) this.lastPingSentMs = performance.now();
          this.ws.send('PING');
          this.cb.onNetHealth?.(this.getNetworkHealth());
        } catch {}
      }
    }, 2000);
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearConnectTimer();
    if (this.keepaliveTimer !== null) {
      window.clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
  }

  private sendRaw(payload: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {}
    }
  }

  public updateLobbySettings(
    patch: Partial<
      Pick<
        LobbyState,
        'gameMode' | 'arenaTheme' | 'arenaDuration' | 'trackId' | 'cc' | 'fillAI' | 'isPublic' | 'roomName' | 'description' | 'maxPlayers'
      >
    >
  ): void {
    if (!this.isHost || !this.lobby) return;
    this.sendRaw({ type: 'settings', ...patch });
  }

  public sendArenaState(data: NetArenaState): void {
    this.sendRaw({ type: 'arena_state', data });
  }

  public sendArenaCar(data: NetArenaCarState): void {
    this.sendRaw({ type: 'arena_car', data });
  }

  public sendArenaFinish(result: unknown): void {
    this.sendRaw({ type: 'arena_finish', result });
  }

  public updateLocalPlayer(name: string, loadout: Loadout, ready = true): void {
    if (!this.lobby) return;
    this.sendRaw({ type: 'player_update', name, loadout, ready });
  }

  public startRace(aiRacers: AIRacerSlot[] = []): void {
    if (!this.isHost || !this.lobby) return;
    this.sendRaw({ type: 'start', aiRacers });
  }

  public sendRaceState(data: NetRacerState): void {
    this.sendRaw({ type: 'state', data });
  }

  public sendRaceStates(list: NetRacerState[]): void {
    if (list.length === 0) return;
    this.sendRaw({ type: 'states', list });
  }

  public sendItemAction(data: ItemNetworkAction): void {
    this.sendRaw({ type: 'item', data });
  }

  public sendFinish(id: string, timeMs: number, bestLapMs: number): void {
    if (!id) return;
    this.sendRaw({ type: 'finish', id, timeMs, bestLapMs });
  }

  public returnToLobby(): void {
    if (this.isHost && this.lobby) {
      this.sendRaw({ type: 'rematch' });
    } else {
      this.cb.onReturnToLobby?.();
    }
  }

  public disconnect(): void {
    this.manualDisconnect = true;
    this.clearTimers();
    this.connected = false;
    this.lobby = null;
    this.isHost = false;
    const oldWs = this.ws;
    this.ws = null;
    if (oldWs) {
      try {
        oldWs.close();
      } catch {}
    }
    this.cb.onLobbyChange?.(null);
  }
}
