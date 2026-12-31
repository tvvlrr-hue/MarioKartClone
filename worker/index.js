/**
 * Shellshock GP — Cloudflare Workers + SQLite Durable Objects Multiplayer Backend
 *
 * Serves:
 * - Static game frontend via Workers Static Assets (`env.ASSETS`)
 * - GET /api/health — health & version probe
 * - GET /api/rooms  — live public room directory (`RoomDirectoryDO`)
 * - GET /ws/room/:code — authoritative WebSocket room relay (`RaceRoomDO`)
 *
 * Guarantees:
 * - Never logs, stores, or exposes player IP addresses.
 * - WebSocket Hibernation API (`acceptWebSocket`, `serializeAttachment`, auto PING/PONG).
 * - Automatic host migration on disconnect + empty room cleanup from directory.
 */
import { DurableObject } from "cloudflare:workers";

const ROOM_CODE_RE = /^[A-Z0-9]{4,6}$/;
const DIRECTORY_TTL_MS = 90_000;
const HEARTBEAT_REFRESH_MS = 25_000;
const MAX_ROOMS = 200;
const MAX_PLAYERS = 8;
const MAX_AI = 7;
const MAX_MSG_BYTES = 16_384;
const VALID_CCS = new Set([50, 100, 150, 200]);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
};

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

function cleanText(raw, maxLen) {
  return String(raw || "")
    .replace(/[\x00-\x1F\x7F<>`]/g, "")
    .trim()
    .slice(0, maxLen);
}

function sanitizeCC(raw) {
  const n = Number(raw);
  return VALID_CCS.has(n) ? n : 150;
}

function sanitizeLoadout(raw) {
  if (!raw || typeof raw !== "object") {
    return { characterId: "caesar", skinIndex: 0, kartId: "apex_gt", wheelId: "slick", gliderId: "delta" };
  }
  const skinRaw = Number(raw.skinIndex);
  const skinIndex = skinRaw === 1 || skinRaw === 2 ? skinRaw : 0;
  return {
    characterId: cleanText(raw.characterId, 32) || "caesar",
    skinIndex,
    kartId: cleanText(raw.kartId, 32) || "apex_gt",
    wheelId: cleanText(raw.wheelId, 32) || "slick",
    gliderId: cleanText(raw.gliderId, 32) || "delta",
  };
}

function sanitizeAIRacers(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList.slice(0, MAX_AI).map((item, idx) => ({
    id: cleanText(item?.id, 24) || `ai_${idx}`,
    name: cleanText(item?.name, 18) || `CPU ${idx + 1}`,
    loadout: sanitizeLoadout(item?.loadout),
  }));
}

function emptyRoomState(roomCode = "") {
  return {
    roomCode,
    roomName: "",
    description: "",
    maxPlayers: MAX_PLAYERS,
    gameMode: "RACE",
    arenaTheme: "cyber_dome",
    arenaDuration: 180,
    trackId: "sunburst",
    cc: 150,
    fillAI: true,
    isPublic: true,
    inRace: false,
    players: [],
    aiRacers: [],
    raceStartedAt: null,
    raceFinishes: {},
    finishSeq: 0,
    resultsPublished: false,
    finishCountdownEndsAt: null,
  };
}

export class RoomDirectoryDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS rooms (
          room_code TEXT PRIMARY KEY,
          host_name TEXT NOT NULL,
          room_name TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          track_id TEXT NOT NULL,
          cc INTEGER NOT NULL,
          player_count INTEGER NOT NULL,
          max_players INTEGER NOT NULL,
          in_race INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        )
      `);
      // Idempotent migrations for existing live DO SQLite tables
      try {
        this.ctx.storage.sql.exec("ALTER TABLE rooms ADD COLUMN room_name TEXT NOT NULL DEFAULT ''");
      } catch {}
      try {
        this.ctx.storage.sql.exec("ALTER TABLE rooms ADD COLUMN description TEXT NOT NULL DEFAULT ''");
      } catch {}
      try {
        this.ctx.storage.sql.exec("ALTER TABLE rooms ADD COLUMN game_mode TEXT NOT NULL DEFAULT 'RACE'");
      } catch {}
      try {
        this.ctx.storage.sql.exec("ALTER TABLE rooms ADD COLUMN arena_theme TEXT NOT NULL DEFAULT 'cyber_dome'");
      } catch {}
    });
  }

  _prune(now) {
    this.ctx.storage.sql.exec("DELETE FROM rooms WHERE updated_at < ?", now - DIRECTORY_TTL_MS);
  }

  async listRooms() {
    const now = Date.now();
    this._prune(now);
    const rows = this.ctx.storage.sql
      .exec(
        `SELECT room_code, host_name, room_name, description, game_mode, arena_theme, track_id, cc, player_count, max_players, in_race
         FROM rooms
         ORDER BY in_race ASC, player_count DESC, updated_at DESC
         LIMIT ?`,
        MAX_ROOMS
      )
      .toArray();
    return rows.map((r) => ({
      roomCode: r.room_code,
      hostName: r.host_name,
      roomName: r.room_name || `${r.host_name}'s Room`,
      description: r.description || "",
      gameMode: r.game_mode === "SOCCER" ? "SOCCER" : "RACE",
      arenaTheme: r.arena_theme || "cyber_dome",
      trackId: r.track_id,
      cc: sanitizeCC(r.cc),
      playerCount: Number(r.player_count),
      maxPlayers: Number(r.max_players),
      inRace: Boolean(r.in_race),
    }));
  }

  async upsertRoom(room) {
    const now = Date.now();
    this._prune(now);
    const roomCode = cleanText(room?.roomCode, 6).toUpperCase();
    if (!ROOM_CODE_RE.test(roomCode)) return { ok: false };

    const hostName = cleanText(room?.hostName, 18) || "Host";
    const roomName = cleanText(room?.roomName, 36) || `${hostName}'s Room`;
    const description = cleanText(room?.description, 96);
    const gameMode = room?.gameMode === "SOCCER" ? "SOCCER" : "RACE";
    const arenaTheme = cleanText(room?.arenaTheme, 32) || "cyber_dome";
    const trackId = cleanText(room?.trackId, 32) || "sunburst";
    const cc = sanitizeCC(room?.cc);
    const maxPlayers = Math.max(2, Math.min(MAX_PLAYERS, Number(room?.maxPlayers) || MAX_PLAYERS));
    const playerCount = Math.max(1, Math.min(maxPlayers, Number(room?.playerCount) || 1));
    const inRace = room?.inRace ? 1 : 0;

    this.ctx.storage.sql.exec(
      `INSERT INTO rooms (room_code, host_name, room_name, description, game_mode, arena_theme, track_id, cc, player_count, max_players, in_race, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(room_code) DO UPDATE SET
         host_name=excluded.host_name,
         room_name=excluded.room_name,
         description=excluded.description,
         game_mode=excluded.game_mode,
         arena_theme=excluded.arena_theme,
         track_id=excluded.track_id,
         cc=excluded.cc,
         player_count=excluded.player_count,
         max_players=excluded.max_players,
         in_race=excluded.in_race,
         updated_at=excluded.updated_at`,
      roomCode,
      hostName,
      roomName,
      description,
      gameMode,
      arenaTheme,
      trackId,
      cc,
      playerCount,
      maxPlayers,
      inRace,
      now
    );
    return { ok: true };
  }

  async removeRoom(roomCode) {
    const code = cleanText(roomCode, 6).toUpperCase();
    if (!ROOM_CODE_RE.test(code)) return { ok: true };
    this.ctx.storage.sql.exec("DELETE FROM rooms WHERE room_code = ?", code);
    return { ok: true };
  }
}

export class RaceRoomDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("PING", "PONG"));
    this._lastDirSyncAt = 0;
    this._lastProgressFlushAt = 0;
    this._progressMap = new Map();
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_meta (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          state_json TEXT NOT NULL
        )
      `);
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS racer_progress (
          id TEXT PRIMARY KEY,
          total_progress REAL NOT NULL,
          lap REAL NOT NULL,
          s REAL NOT NULL
        )
      `);
    });
  }

  _resetRaceTracking(state) {
    state.raceStartedAt = null;
    state.raceFinishes = {};
    state.finishSeq = 0;
    state.resultsPublished = false;
    state.finishCountdownEndsAt = null;
    this._progressMap = new Map();
    this._lastProgressFlushAt = 0;
    try {
      this.ctx.storage.sql.exec("DELETE FROM racer_progress");
    } catch {}
  }

  _flushProgressToSql() {
    if (!this._progressMap || this._progressMap.size === 0) return;
    this._lastProgressFlushAt = Date.now();
    try {
      for (const [id, p] of this._progressMap) {
        this.ctx.storage.sql.exec(
          `INSERT INTO racer_progress (id, total_progress, lap, s) VALUES (?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET total_progress=excluded.total_progress, lap=excluded.lap, s=excluded.s`,
          id,
          p.totalProgress,
          p.lap,
          p.s
        );
      }
    } catch {}
  }

  _loadProgressFromSql() {
    const map = new Map();
    try {
      const rows = this.ctx.storage.sql
        .exec("SELECT id, total_progress, lap, s FROM racer_progress")
        .toArray();
      for (const r of rows) {
        map.set(r.id, {
          totalProgress: Number(r.total_progress),
          lap: Number(r.lap),
          s: Number(r.s),
        });
      }
    } catch {}
    if (this._progressMap) {
      for (const [id, p] of this._progressMap) {
        map.set(id, p);
      }
    }
    return map;
  }

  _recordProgress(entry) {
    if (!entry || typeof entry !== "object" || typeof entry.id !== "string") return;
    if (!this._progressMap) this._progressMap = new Map();
    const hasLap = Number.isFinite(entry.lap);
    const hasS = Number.isFinite(entry.s);
    const totalProgress = Number.isFinite(entry.totalProgress)
      ? Number(entry.totalProgress)
      : hasLap && hasS
        ? Number(entry.lap) + Number(entry.s)
        : NaN;
    if (!Number.isFinite(totalProgress)) return;
    this._progressMap.set(entry.id, {
      totalProgress,
      lap: hasLap ? Number(entry.lap) : 0,
      s: hasS ? Number(entry.s) : 0,
    });
  }

  _loadState(roomCodeHint = "") {
    const rows = this.ctx.storage.sql.exec("SELECT state_json FROM room_meta WHERE id = 1").toArray();
    let state = emptyRoomState(roomCodeHint);
    if (rows.length > 0) {
      try {
        const parsed = JSON.parse(rows[0].state_json);
        if (parsed && typeof parsed === "object") {
          state = {
            ...emptyRoomState(roomCodeHint),
            ...parsed,
            players: Array.isArray(parsed.players) ? parsed.players : [],
            aiRacers: Array.isArray(parsed.aiRacers) ? parsed.aiRacers : [],
            roomName: typeof parsed.roomName === "string" ? cleanText(parsed.roomName, 36) : "",
            description: typeof parsed.description === "string" ? cleanText(parsed.description, 96) : "",
            maxPlayers: Math.max(2, Math.min(MAX_PLAYERS, Number(parsed.maxPlayers) || MAX_PLAYERS)),
            gameMode: parsed.gameMode === "SOCCER" ? "SOCCER" : "RACE",
            arenaTheme: typeof parsed.arenaTheme === "string" ? cleanText(parsed.arenaTheme, 32) || "cyber_dome" : "cyber_dome",
            arenaDuration: Math.max(60, Math.min(600, Number(parsed.arenaDuration) || 180)),
            raceStartedAt: Number.isFinite(parsed.raceStartedAt) ? Number(parsed.raceStartedAt) : null,
            raceFinishes: parsed.raceFinishes && typeof parsed.raceFinishes === "object" && !Array.isArray(parsed.raceFinishes)
              ? parsed.raceFinishes
              : {},
            finishSeq: Number.isFinite(parsed.finishSeq) ? Number(parsed.finishSeq) : 0,
            resultsPublished: Boolean(parsed.resultsPublished),
            finishCountdownEndsAt: Number.isFinite(parsed.finishCountdownEndsAt) ? Number(parsed.finishCountdownEndsAt) : null,
          };
        }
      } catch {
        state = emptyRoomState(roomCodeHint);
      }
    }
    if (!state.roomCode && roomCodeHint) state.roomCode = roomCodeHint;
    return state;
  }

  _saveState(state) {
    this.ctx.storage.sql.exec(
      `INSERT INTO room_meta (id, state_json) VALUES (1, ?)
       ON CONFLICT(id) DO UPDATE SET state_json=excluded.state_json`,
      JSON.stringify(state)
    );
  }

  _reconcilePlayers(state) {
    const activeIds = new Set();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment();
      if (att?.playerId) activeIds.add(att.playerId);
    }
    const before = state.players.length;
    state.players = state.players.filter((p) => activeIds.has(p.id));
    let changed = state.players.length !== before;
    if (state.players.length === 0) {
      if (state.inRace || state.aiRacers.length > 0 || state.resultsPublished || state.finishCountdownEndsAt !== null) {
        state.inRace = false;
        state.aiRacers = [];
        this._resetRaceTracking(state);
        changed = true;
      }
    } else if (!state.players.some((p) => p.isHost)) {
      state.players[0].isHost = true;
      changed = true;
    }
    return changed;
  }

  _broadcast(payload, exceptWs = null) {
    const text = typeof payload === "string" ? payload : JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exceptWs) continue;
      try {
        ws.send(text);
      } catch {}
    }
  }

  async _syncDirectory(stateHint) {
    const code = stateHint?.roomCode || "";
    const run = async () => {
      const state = this._loadState(code);
      this._reconcilePlayers(state);
      const dir = this.env.ROOM_DIRECTORY.getByName("global-v1");
      if (!state.roomCode) return;
      this._lastDirSyncAt = Date.now();
      try {
        if (state.players.length === 0 || !state.isPublic) {
          await dir.removeRoom(state.roomCode);
        } else {
          const host = state.players.find((p) => p.isHost) || state.players[0];
          await dir.upsertRoom({
            roomCode: state.roomCode,
            hostName: host?.name || "Host",
            roomName: state.roomName,
            description: state.description,
            gameMode: state.gameMode,
            arenaTheme: state.arenaTheme,
            trackId: state.trackId,
            cc: state.cc,
            playerCount: state.players.length,
            maxPlayers: state.maxPlayers,
            inRace: state.inRace,
          });
        }
      } catch {}
    };
    const prev = this._dirSyncChain || Promise.resolve();
    const next = prev.then(run, run);
    this._dirSyncChain = next;
    return next;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/ws\/room\/([A-Za-z0-9]{4,6})$/);
    if (!m) return jsonResp({ ok: false, error: "Not found" }, 404);
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return jsonResp({ ok: false, error: "Expected WebSocket upgrade" }, 426);
    }

    const roomCode = m[1].toUpperCase();
    const state = this._loadState(roomCode);
    if (this._reconcilePlayers(state)) {
      this._saveState(state);
    }

    const playerId = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [playerId]);
    server.serializeAttachment({ playerId, roomCode });

    try {
      server.send(JSON.stringify({ type: "welcome", playerId, roomCode }));
    } catch {}

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    const text = typeof raw === "string" ? raw : new TextDecoder().decode(raw);
    if (text.length > MAX_MSG_BYTES) return;
    if (text === "PING") {
      try {
        ws.send("PONG");
      } catch {}
      return;
    }

    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object" || typeof msg.type !== "string") return;

    const att = ws.deserializeAttachment();
    const playerId = att?.playerId;
    const roomCode = att?.roomCode || "";
    if (!playerId) return;

    // Fast path for high-frequency race/arena telemetry & item relays
    if (msg.type === "state" || msg.type === "states" || msg.type === "item" || msg.type === "arena_state" || msg.type === "arena_car") {
      if (msg.type === "state") {
        this._recordProgress(msg.data);
      } else if (msg.type === "states" && Array.isArray(msg.list)) {
        for (const item of msg.list) {
          this._recordProgress(item);
        }
      }
      this._broadcast(text, ws);
      const now = Date.now();
      if (now - this._lastProgressFlushAt > 1000) {
        this._flushProgressToSql();
      }
      if (now - this._lastDirSyncAt > HEARTBEAT_REFRESH_MS) {
        const state = this._loadState(roomCode);
        if (state.players.length > 0 && state.isPublic) {
          await this._syncDirectory(state);
        }
      }
      return;
    }

    const state = this._loadState(roomCode);
    this._reconcilePlayers(state);

    if (msg.type === "join") {
      const wantsCreate = Boolean(msg.create);
      const alreadyIn = state.players.some((p) => p.id === playerId);
      if (!alreadyIn) {
        if (wantsCreate && state.players.length > 0) {
          this._sendErrorAndClose(ws, "Room code already in use. Try again.", 4001);
          return;
        }
        if (!wantsCreate && state.players.length === 0) {
          this._sendErrorAndClose(ws, "Room not found or host closed it.", 4004);
          return;
        }
        if (state.inRace) {
          this._sendErrorAndClose(ws, "Race already in progress.", 4003);
          return;
        }
        if (state.players.length >= state.maxPlayers) {
          this._sendErrorAndClose(ws, `Room is full (${state.maxPlayers}/${state.maxPlayers}).`, 4002);
          return;
        }

        const cleanName = cleanText(msg.name, 18) || "Racer";
        const isFirst = state.players.length === 0;
        if (isFirst) {
          state.roomCode = roomCode;
          state.roomName = cleanText(msg.roomName, 36) || `${cleanName}'s Room`;
          state.description = cleanText(msg.description, 96);
          state.maxPlayers = Math.max(2, Math.min(MAX_PLAYERS, Number(msg.maxPlayers) || MAX_PLAYERS));
          state.gameMode = msg.gameMode === "SOCCER" ? "SOCCER" : "RACE";
          state.arenaTheme = cleanText(msg.arenaTheme, 32) || "cyber_dome";
          state.arenaDuration = Math.max(60, Math.min(600, Number(msg.arenaDuration) || 180));
          state.trackId = cleanText(msg.trackId, 32) || "sunburst";
          state.cc = sanitizeCC(msg.cc);
          state.fillAI = msg.fillAI !== false;
          state.isPublic = msg.isPublic !== false;
          state.inRace = false;
          state.aiRacers = [];
          this._resetRaceTracking(state);
          await this.ctx.storage.deleteAlarm();
        }

        state.players.push({
          id: playerId,
          name: cleanName,
          loadout: sanitizeLoadout(msg.loadout),
          isHost: isFirst,
          ready: true,
        });
      }

      this._saveState(state);
      await this._syncDirectory(state);
      this._broadcast({ type: "lobby", state });
      return;
    }

    const sender = state.players.find((p) => p.id === playerId);
    if (!sender) return;

    if (msg.type === "settings") {
      if (!sender.isHost) return;
      if (typeof msg.roomName === "string") {
        const cleaned = cleanText(msg.roomName, 36);
        state.roomName = cleaned || `${sender.name}'s Room`;
      }
      if (typeof msg.description === "string") state.description = cleanText(msg.description, 96);
      if (msg.maxPlayers !== undefined) {
        const minCap = Math.max(2, state.players.length);
        state.maxPlayers = Math.max(minCap, Math.min(MAX_PLAYERS, Number(msg.maxPlayers) || MAX_PLAYERS));
      }
      if (typeof msg.trackId === "string") state.trackId = cleanText(msg.trackId, 32) || state.trackId;
      if (msg.gameMode === "RACE" || msg.gameMode === "SOCCER") state.gameMode = msg.gameMode;
      if (typeof msg.arenaTheme === "string") state.arenaTheme = cleanText(msg.arenaTheme, 32) || state.arenaTheme;
      if (msg.arenaDuration !== undefined) state.arenaDuration = Math.max(60, Math.min(600, Number(msg.arenaDuration) || 180));
      if (msg.cc !== undefined) state.cc = sanitizeCC(msg.cc);
      if (typeof msg.fillAI === "boolean") state.fillAI = msg.fillAI;
      if (typeof msg.isPublic === "boolean") state.isPublic = msg.isPublic;
      this._saveState(state);
      await this._syncDirectory(state);
      this._broadcast({ type: "lobby", state });
      return;
    }

    if (msg.type === "player_update") {
      if (typeof msg.name === "string") sender.name = cleanText(msg.name, 18) || sender.name;
      if (msg.loadout) sender.loadout = sanitizeLoadout(msg.loadout);
      if (typeof msg.ready === "boolean") sender.ready = msg.ready;
      this._saveState(state);
      if (sender.isHost) await this._syncDirectory(state);
      this._broadcast({ type: "lobby", state });
      return;
    }

    if (msg.type === "start") {
      if (!sender.isHost) return;
      const startedAt = Date.now();
      state.inRace = true;
      state.aiRacers = sanitizeAIRacers(msg.aiRacers);
      state.raceStartedAt = startedAt;
      state.raceFinishes = {};
      state.finishSeq = 0;
      state.resultsPublished = false;
      state.finishCountdownEndsAt = null;
      this._progressMap = new Map();
      this._lastProgressFlushAt = 0;
      try {
        this.ctx.storage.sql.exec("DELETE FROM racer_progress");
      } catch {}
      await this.ctx.storage.deleteAlarm();
      this._saveState(state);
      await this._syncDirectory(state);
      this._broadcast({ type: "start", state, startedAt });
      return;
    }

    if (msg.type === "arena_finish") {
      if (!sender.isHost) return;
      state.inRace = false;
      this._resetRaceTracking(state);
      this._saveState(state);
      await this._syncDirectory(state);
      this._broadcast({ type: "arena_finish", result: msg.result || null }, null);
      return;
    }

    if (msg.type === "finish") {
      if (!state.inRace || state.resultsPublished) return;
      const id = cleanText(msg.id, 32);
      if (!id) return;
      const isHuman = state.players.some((p) => p.id === id);
      const isAI = state.aiRacers.some((a) => a.id === id);
      if (!isHuman && !isAI) return;
      if (isHuman && id !== playerId) return;
      if (isAI && !sender.isHost) return;
      if (state.raceFinishes[id]) return;

      const serverTimeMs = state.raceStartedAt
        ? Math.max(1000, Date.now() - (state.raceStartedAt + 3600))
        : Math.max(1000, Math.round(Number(msg.timeMs) || 1000));
      const bestLapMs = Math.max(0, Math.round(Number(msg.bestLapMs) || 0));

      state.finishSeq = (Number(state.finishSeq) || 0) + 1;
      state.raceFinishes[id] = {
        id,
        timeMs: serverTimeMs,
        bestLapMs,
        seq: state.finishSeq,
      };
      this._flushProgressToSql();
      this._saveState(state);
      this._broadcast({ type: "finish", id, timeMs: serverTimeMs, bestLapMs }, null);

      const allHumansFinished =
        state.players.length > 0 &&
        state.players.every((p) => Boolean(state.raceFinishes[p.id]));

      if (allHumansFinished) {
        await this.ctx.storage.deleteAlarm();
        await this._finalizeRaceResults(state);
      } else if (isHuman && !state.finishCountdownEndsAt) {
        const endsAt = Date.now() + 12_000;
        state.finishCountdownEndsAt = endsAt;
        this._saveState(state);
        await this.ctx.storage.setAlarm(endsAt);
        this._broadcast({ type: "finish_countdown", endsAt }, null);
      }
      return;
    }

    if (msg.type === "rematch") {
      if (!sender.isHost) return;
      state.inRace = false;
      state.aiRacers = [];
      this._resetRaceTracking(state);
      await this.ctx.storage.deleteAlarm();
      this._saveState(state);
      await this._syncDirectory(state);
      this._broadcast({ type: "rematch", state });
    }
  }

  async alarm() {
    const state = this._loadState();
    this._reconcilePlayers(state);
    if (state.inRace && !state.resultsPublished && state.players.length > 0) {
      await this._finalizeRaceResults(state);
    }
  }

  async _finalizeRaceResults(state) {
    if (state.resultsPublished) return;

    const entrants = [
      ...state.players.map((p) => ({
        id: p.id,
        name: p.name,
        loadout: p.loadout,
        isAI: false,
      })),
      ...state.aiRacers.map((a) => ({
        id: a.id,
        name: a.name,
        loadout: a.loadout,
        isAI: true,
      })),
    ];

    const finishes = state.raceFinishes || {};
    const finished = [];
    const unfinished = [];

    for (const entrant of entrants) {
      const f = finishes[entrant.id];
      if (f) {
        finished.push({ ...entrant, finish: f });
      } else {
        unfinished.push(entrant);
      }
    }

    const progressById = this._loadProgressFromSql();
    finished.sort((a, b) => (a.finish.seq - b.finish.seq) || (a.finish.timeMs - b.finish.timeMs));
    unfinished.sort((a, b) => {
      const pa = progressById.get(a.id)?.totalProgress ?? -1;
      const pb = progressById.get(b.id)?.totalProgress ?? -1;
      if (pb !== pa) return pb - pa;
      if (a.id < b.id) return -1;
      if (a.id > b.id) return 1;
      return 0;
    });

    const lastFinishMs = finished.length > 0
      ? Math.max(...finished.map((x) => x.finish.timeMs))
      : state.raceStartedAt
        ? Math.max(1000, Date.now() - (state.raceStartedAt + 3600))
        : 1000;

    const rows = [
      ...finished.map((x, idx) => ({
        rank: idx + 1,
        id: x.id,
        name: x.name,
        loadout: x.loadout,
        timeMs: Math.round(x.finish.timeMs),
        bestLapMs: Math.max(0, Math.round(x.finish.bestLapMs || 0)),
        isAI: x.isAI,
        dnf: false,
      })),
      ...unfinished.map((x, idx) => ({
        rank: finished.length + idx + 1,
        id: x.id,
        name: x.name,
        loadout: x.loadout,
        timeMs: Math.round(lastFinishMs + 1500 * (idx + 1)),
        bestLapMs: 0,
        isAI: x.isAI,
        dnf: true,
      })),
    ];

    state.resultsPublished = true;
    state.finishCountdownEndsAt = null;
    this._saveState(state);
    await this.ctx.storage.deleteAlarm();
    this._broadcast({ type: "race_results", rows }, null);
  }

  _sendErrorAndClose(ws, message, code) {
    try {
      ws.send(JSON.stringify({ type: "error", message }));
    } catch {}
    try {
      ws.close(code, message);
    } catch {}
  }

  async _handleDisconnect(ws) {
    const att = ws.deserializeAttachment();
    const playerId = att?.playerId;
    const roomCode = att?.roomCode || "";
    if (!playerId) return;

    const state = this._loadState(roomCode);
    const departing = state.players.find((p) => p.id === playerId);
    const wasHost = Boolean(departing?.isHost);
    const wasInRace = Boolean(state.inRace);

    state.players = state.players.filter((p) => p.id !== playerId);
    this._reconcilePlayers(state);

    let newHostId;
    if (state.players.length === 0) {
      state.inRace = false;
      state.aiRacers = [];
      this._resetRaceTracking(state);
      await this.ctx.storage.deleteAlarm();
    } else if (wasHost) {
      state.players.forEach((p, idx) => {
        p.isHost = idx === 0;
      });
      newHostId = state.players[0].id;
    }

    this._saveState(state);
    await this._syncDirectory(state);

    if (state.players.length > 0) {
      if (wasInRace && departing) {
        this._broadcast({ type: "player_left", id: playerId, newHostId }, ws);
      }
      this._broadcast({ type: "lobby", state }, ws);
      if (wasInRace && !state.resultsPublished) {
        const allHumansFinished = state.players.every((p) => Boolean(state.raceFinishes?.[p.id]));
        if (allHumansFinished) {
          await this.ctx.storage.deleteAlarm();
          await this._finalizeRaceResults(state);
        }
      }
    }
  }

  async webSocketClose(ws) {
    await this._handleDisconnect(ws);
  }

  async webSocketError(ws) {
    await this._handleDisconnect(ws);
  }
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/health") {
      return jsonResp({ ok: true, service: "shellshock-gp", version: "3.0.0" });
    }

    if (request.method === "GET" && url.pathname === "/api/rooms") {
      const dir = env.ROOM_DIRECTORY.getByName("global-v1");
      const rooms = await dir.listRooms();
      return jsonResp({ ok: true, rooms });
    }

    if (url.pathname.startsWith("/audio/")) {
      const assetRes = await env.ASSETS.fetch(request);
      const headers = new Headers(assetRes.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
      headers.set("Cache-Control", "public, max-age=86400");
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers,
      });
    }

    const wsMatch = url.pathname.match(/^\/ws\/room\/([A-Za-z0-9]{4,6})$/);
    if (wsMatch) {
      const code = wsMatch[1].toUpperCase();
      return env.RACE_ROOM.getByName(code).fetch(request);
    }

    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/ws/")) {
      return jsonResp({ ok: false, error: "Not found" }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
