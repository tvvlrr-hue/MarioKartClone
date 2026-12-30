import Peer, { DataConnection } from 'peerjs';
import { CCClass } from '../data/tracks';
import { Loadout } from '../data/roster';
import { NetRacerState } from '../game/RaceEngine';
import { ItemNetworkAction } from '../game/ItemSystem';

export interface LobbyPlayer {
  id: string;
  name: string;
  loadout: Loadout;
  isHost: boolean;
  ready: boolean;
}

export interface LobbyState {
  roomCode: string;
  trackId: string;
  cc: CCClass;
  fillAI: boolean;
  players: LobbyPlayer[];
  inRace: boolean;
}

type NetPacket =
  | { type: 'hello'; player: LobbyPlayer }
  | { type: 'lobby'; state: LobbyState }
  | { type: 'ready'; id: string; ready: boolean; loadout: Loadout; name: string }
  | { type: 'start'; state: LobbyState }
  | { type: 'state'; data: NetRacerState }
  | { type: 'item'; data: ItemNetworkAction }
  | { type: 'rematch' };

export interface MultiplayerCallbacks {
  onLobbyChange?: (state: LobbyState | null) => void;
  onStatus?: (status: string, isError?: boolean) => void;
  onRaceStart?: (state: LobbyState) => void;
  onRemoteState?: (data: NetRacerState) => void;
  onRemoteItem?: (data: ItemNetworkAction) => void;
  onReturnToLobby?: () => void;
}

const ROOM_PREFIX = 'shellshockgp-room-';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export class MultiplayerManager {
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private clientConns = new Map<string, DataConnection>();
  private cb: MultiplayerCallbacks;

  public isHost = false;
  public localId = '';
  public lobby: LobbyState | null = null;
  public connected = false;

  constructor(cb: MultiplayerCallbacks) {
    this.cb = cb;
  }

  public hostRoom(name: string, loadout: Loadout, trackId = 'sunburst', cc: CCClass = 150): void {
    this.disconnect();
    const code = generateRoomCode();
    const peerId = ROOM_PREFIX + code;
    this.isHost = true;
    this.cb.onStatus?.(`Creating room ${code}...`);

    try {
      this.peer = new Peer(peerId, { debug: 0 });
    } catch (err) {
      this.cb.onStatus?.(`Could not initialize WebRTC: ${String(err)}`, true);
      return;
    }

    this.peer.on('open', (id) => {
      this.localId = id;
      this.connected = true;
      this.lobby = {
        roomCode: code,
        trackId,
        cc,
        fillAI: true,
        inRace: false,
        players: [{ id, name, loadout, isHost: true, ready: true }],
      };
      this.cb.onStatus?.(`Room ${code} ready! Share the code with friends.`);
      this.cb.onLobbyChange?.(this.lobby);
    });

    this.peer.on('connection', (conn) => {
      this.handleIncomingClient(conn);
    });

    this.peer.on('error', (err) => {
      this.cb.onStatus?.(`Connection error: ${err.message || err.type}`, true);
    });
  }

  private handleIncomingClient(conn: DataConnection): void {
    conn.on('open', () => {
      this.clientConns.set(conn.peer, conn);
    });

    conn.on('data', (raw) => {
      const pkt = raw as NetPacket;
      if (!pkt || !this.lobby) return;

      if (pkt.type === 'hello') {
        const exists = this.lobby.players.find((p) => p.id === pkt.player.id);
        if (!exists && this.lobby.players.length < 8) {
          this.lobby.players.push({ ...pkt.player, isHost: false });
        }
        this.broadcast({ type: 'lobby', state: this.lobby });
        this.cb.onLobbyChange?.(this.lobby);
      } else if (pkt.type === 'ready') {
        const p = this.lobby.players.find((x) => x.id === pkt.id);
        if (p) {
          p.ready = pkt.ready;
          p.loadout = pkt.loadout;
          p.name = pkt.name;
          this.broadcast({ type: 'lobby', state: this.lobby });
          this.cb.onLobbyChange?.(this.lobby);
        }
      } else if (pkt.type === 'state') {
        this.cb.onRemoteState?.(pkt.data);
        // Relay to other clients
        for (const [peerId, c] of this.clientConns) {
          if (peerId !== conn.peer && c.open) c.send(pkt);
        }
      } else if (pkt.type === 'item') {
        this.cb.onRemoteItem?.(pkt.data);
        for (const [peerId, c] of this.clientConns) {
          if (peerId !== conn.peer && c.open) c.send(pkt);
        }
      }
    });

    conn.on('close', () => {
      this.clientConns.delete(conn.peer);
      if (this.lobby) {
        this.lobby.players = this.lobby.players.filter((p) => p.id !== conn.peer);
        this.broadcast({ type: 'lobby', state: this.lobby });
        this.cb.onLobbyChange?.(this.lobby);
      }
    });
  }

  public joinRoom(roomCodeInput: string, name: string, loadout: Loadout): void {
    this.disconnect();
    const code = roomCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) {
      this.cb.onStatus?.('Please enter a valid 4-character room code.', true);
      return;
    }

    this.isHost = false;
    this.cb.onStatus?.(`Connecting to room ${code}...`);

    try {
      this.peer = new Peer({ debug: 0 });
    } catch (err) {
      this.cb.onStatus?.(`Could not initialize WebRTC: ${String(err)}`, true);
      return;
    }

    this.peer.on('open', (myId) => {
      this.localId = myId;
      const conn = this.peer!.connect(ROOM_PREFIX + code, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        this.connected = true;
        this.cb.onStatus?.(`Connected to room ${code}!`);
        conn.send({
          type: 'hello',
          player: { id: myId, name, loadout, isHost: false, ready: true },
        } satisfies NetPacket);
      });

      conn.on('data', (raw) => {
        const pkt = raw as NetPacket;
        if (!pkt) return;
        if (pkt.type === 'lobby') {
          this.lobby = pkt.state;
          this.cb.onLobbyChange?.(this.lobby);
        } else if (pkt.type === 'start') {
          this.lobby = pkt.state;
          this.cb.onRaceStart?.(pkt.state);
        } else if (pkt.type === 'state') {
          this.cb.onRemoteState?.(pkt.data);
        } else if (pkt.type === 'item') {
          this.cb.onRemoteItem?.(pkt.data);
        } else if (pkt.type === 'rematch') {
          this.cb.onReturnToLobby?.();
        }
      });

      conn.on('close', () => {
        this.connected = false;
        this.cb.onStatus?.('Disconnected from host.', true);
      });
    });

    this.peer.on('error', (err) => {
      this.cb.onStatus?.(`Could not join ${code}: ${err.message || err.type}`, true);
    });
  }

  public updateLobbySettings(patch: Partial<Pick<LobbyState, 'trackId' | 'cc' | 'fillAI'>>): void {
    if (!this.isHost || !this.lobby) return;
    this.lobby = { ...this.lobby, ...patch };
    this.broadcast({ type: 'lobby', state: this.lobby });
    this.cb.onLobbyChange?.(this.lobby);
  }

  public updateLocalPlayer(name: string, loadout: Loadout, ready = true): void {
    if (!this.lobby) return;
    if (this.isHost) {
      const p = this.lobby.players.find((x) => x.id === this.localId);
      if (p) {
        p.name = name;
        p.loadout = loadout;
        p.ready = ready;
        this.broadcast({ type: 'lobby', state: this.lobby });
        this.cb.onLobbyChange?.(this.lobby);
      }
    } else if (this.hostConn?.open) {
      this.hostConn.send({ type: 'ready', id: this.localId, ready, loadout, name } satisfies NetPacket);
    }
  }

  public startRace(): void {
    if (!this.isHost || !this.lobby) return;
    this.lobby.inRace = true;
    this.broadcast({ type: 'start', state: this.lobby });
    this.cb.onRaceStart?.(this.lobby);
  }

  public sendRaceState(data: NetRacerState): void {
    const pkt: NetPacket = { type: 'state', data };
    if (this.isHost) {
      this.broadcast(pkt);
    } else if (this.hostConn?.open) {
      this.hostConn.send(pkt);
    }
  }

  public sendItemAction(data: ItemNetworkAction): void {
    const pkt: NetPacket = { type: 'item', data };
    if (this.isHost) {
      this.broadcast(pkt);
    } else if (this.hostConn?.open) {
      this.hostConn.send(pkt);
    }
  }

  public returnToLobby(): void {
    if (this.isHost && this.lobby) {
      this.lobby.inRace = false;
      this.broadcast({ type: 'rematch' });
      this.broadcast({ type: 'lobby', state: this.lobby });
    }
    this.cb.onReturnToLobby?.();
  }

  private broadcast(pkt: NetPacket): void {
    for (const conn of this.clientConns.values()) {
      if (conn.open) conn.send(pkt);
    }
  }

  public disconnect(): void {
    this.connected = false;
    this.lobby = null;
    try {
      this.hostConn?.close();
    } catch {}
    for (const c of this.clientConns.values()) {
      try {
        c.close();
      } catch {}
    }
    this.clientConns.clear();
    this.hostConn = null;
    try {
      this.peer?.destroy();
    } catch {}
    this.peer = null;
    this.cb.onLobbyChange?.(null);
  }
}
