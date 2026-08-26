import type { ActionPayload, GameState, RoomConfig, RoomInfo, RoomPlayerInfo } from "@brass/core";
import { createGame, performAction, currentPlayerId, actionsPerTurn } from "@brass/core";
import { loadRooms, saveRooms } from "./persistence.js";

// ============================================================
// Room management: codes, players, reconnection, game hosting.
// ============================================================

export interface ServerRoom {
  code: string;
  host: string; // host player id
  config: RoomConfig;
  players: Record<string, ServerPlayer>;
  order: string[]; // player ids in seat order (0..playerCount-1)
  started: boolean;
  game: GameState | null;
  createdAt: number;
  lastActivity: number;
}

export interface ServerPlayer {
  id: string;
  name: string;
  seat: number;
  isAI: boolean;
  ready: boolean;
  connected: boolean;
  socketId?: string;
}

const COLORS = ["#e0524a", "#e8b53a", "#9a6bd6", "#d9d0c2"];
const AI_NAMES = ["AI·红", "AI·黄", "AI·紫", "AI·白"];

export class RoomManager {
  private rooms = new Map<string, ServerRoom>();

  constructor() {
    // restore persisted rooms (best-effort)
    const saved = loadRooms<Record<string, ServerRoom>>();
    for (const [code, room] of Object.entries(saved)) {
      if (room && room.code) this.rooms.set(code, room);
    }
    this.persist();
  }

  private persist() {
    const plain: Record<string, unknown> = {};
    for (const [code, room] of this.rooms) {
      plain[code] = {
        ...room,
        players: Object.fromEntries(Object.entries(room.players).map(([id, p]) => [id, { ...p, socketId: undefined }])),
      };
    }
    saveRooms(plain);
  }

  createRoom(hostId: string, hostName: string, config: RoomConfig): ServerRoom {
    const code = this.generateCode();
    const room: ServerRoom = {
      code,
      host: hostId,
      config,
      players: {},
      order: [],
      started: false,
      game: null,
      createdAt: Date.now(),
      lastActivity: Date.now(),
    };
    const seats = config.playerCount;
    // host takes seat 0
    room.players[hostId] = {
      id: hostId, name: hostName, seat: 0, isAI: false, ready: false, connected: true,
    };
    room.order = [hostId];
    // Solo mode: fill every other seat with AI right away.
    if (config.mode === "solo") {
      for (let i = 1; i < seats; i++) {
        const aiId = `ai-${code}-${i}`;
        room.players[aiId] = {
          id: aiId, name: AI_NAMES[i], seat: i, isAI: true, ready: true, connected: true,
        };
        room.order.push(aiId);
      }
    }
    // Online/hotseat: humans join first; AI fill happens at game start.
    this.rooms.set(code, room);
    this.persist();
    return room;
  }

  getRoom(code: string): ServerRoom | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  joinRoom(code: string, playerId: string, name: string): { room: ServerRoom; player: ServerPlayer; rejoined: boolean } | { error: string } {
    const room = this.getRoom(code);
    if (!room) return { error: "房间不存在" };
    if (room.started) {
      // reconnection: existing player with the same id
      const existing = room.players[playerId];
      if (existing) {
        existing.connected = true;
        this.persist();
        return { room, player: existing, rejoined: true };
      }
      return { error: "游戏已开始，无法加入" };
    }
    const existing = room.players[playerId];
    if (existing) {
      existing.connected = true;
      existing.name = name;
      this.persist();
      return { room, player: existing, rejoined: true };
    }
    if (room.order.length >= room.config.playerCount) {
      return { error: "房间已满" };
    }
    const seat = room.order.length;
    const player: ServerPlayer = {
      id: playerId, name, seat, isAI: false, ready: false, connected: true,
    };
    room.players[playerId] = player;
    room.order.push(playerId);
    room.lastActivity = Date.now();
    this.persist();
    return { room, player, rejoined: false };
  }

  setReady(code: string, playerId: string, ready: boolean) {
    const room = this.getRoom(code);
    if (!room) return;
    const p = room.players[playerId];
    if (p) {
      p.ready = ready;
      this.persist();
    }
  }

  setConnected(code: string, playerId: string, connected: boolean, socketId?: string) {
    const room = this.getRoom(code);
    if (!room) return;
    const p = room.players[playerId];
    if (p) {
      p.connected = connected;
      if (socketId) p.socketId = socketId;
    }
  }

  canStart(code: string): { ok: boolean; reason?: string } {
    const room = this.getRoom(code);
    if (!room) return { ok: false, reason: "房间不存在" };
    if (room.started) return { ok: false, reason: "游戏已开始" };
    const humans = Object.values(room.players).filter((p) => !p.isAI);
    if (humans.length < 1) return { ok: false, reason: "需要至少 1 名真人玩家" };
    if (room.order.length < 1) return { ok: false, reason: "座位未满" };
    const notReady = Object.values(room.players).filter((p) => !p.isAI && !p.ready);
    if (notReady.length > 0) return { ok: false, reason: "有玩家未准备" };
    return { ok: true };
  }

  startGame(code: string): { ok: boolean; reason?: string; game?: GameState } {
    const check = this.canStart(code);
    if (!check.ok) return { ok: false, reason: check.reason };
    const room = this.getRoom(code)!;
    // fill any missing seats with AI
    const seats = room.config.playerCount;
    const occupied = room.order.length;
    for (let i = occupied; i < seats; i++) {
      const aiId = `ai-${code}-${i}`;
      if (room.players[aiId]) continue;
      room.players[aiId] = {
        id: aiId, name: AI_NAMES[i], seat: i, isAI: true, ready: true, connected: true,
      };
      room.order.push(aiId);
    }
    const seatOrder = room.order.slice(0, seats);
    const names = seatOrder.map((id) => room.players[id].name);
    const ais = seatOrder.map((id) => room.players[id].isAI);
    const game = createGame({
      playerCount: room.config.playerCount,
      names,
      ais,
      seed: Math.floor(Math.random() * 100000) + 1,
    });
    room.game = game;
    room.started = true;
    this.persist();
    return { ok: true, game };
  }

  /** Apply a player action (authoritative). Returns result + updated state. */
  applyAction(code: string, playerId: string, payload: ActionPayload): { ok: boolean; error?: string; game?: GameState } {
    const room = this.getRoom(code);
    if (!room || !room.game) return { ok: false, error: "游戏不存在" };
    const seat = room.players[playerId]?.seat;
    if (seat === undefined) return { ok: false, error: "玩家不在房间中" };
    const res = performAction(room.game, seat, payload);
    if (res.ok) {
      room.lastActivity = Date.now();
      this.persist();
    }
    return { ok: res.ok, error: res.error, game: room.game };
  }

  roomInfo(code: string): RoomInfo | null {
    const room = this.getRoom(code);
    if (!room) return null;
    const players: RoomPlayerInfo[] = room.order
      .filter((id) => room.players[id])
      .map((id) => {
        const p = room.players[id];
        return {
          id,
          name: p.name,
          seat: p.seat,
          isAI: p.isAI,
          ready: p.ready,
          color: COLORS[p.seat] ?? "#888",
        };
      });
    return {
      code: room.code,
      host: room.host,
      config: room.config,
      players,
      started: room.started,
      gameOver: room.game?.phase === "finished",
      winnerIds: room.game?.winnerIds,
      finalScores: room.game?.finalScores,
    };
  }

  /** Which seat should act next (for AI auto-play). */
  nextActor(code: string): { seat: number; isAI: boolean } | null {
    const room = this.getRoom(code);
    if (!room || !room.game || room.game.phase !== "playing") return null;
    const seat = currentPlayerId(room.game);
    return { seat, isAI: room.players[room.order[seat]]?.isAI ?? false };
  }

  actionsLeft(code: string): number {
    const room = this.getRoom(code);
    if (!room?.game) return 0;
    return actionsPerTurn(room.game) - room.game.actionsTaken;
  }

  private generateCode(): string {
    const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    for (let tries = 0; tries < 100; tries++) {
      let code = "";
      for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
      if (!this.rooms.has(code)) return code;
    }
    return `R${Date.now().toString(36).toUpperCase()}`;
  }

  cleanupStale(maxAgeMs = 24 * 3600 * 1000) {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      if (now - room.lastActivity > maxAgeMs) this.rooms.delete(code);
    }
    this.persist();
  }
}
