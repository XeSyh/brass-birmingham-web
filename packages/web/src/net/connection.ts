import type { ActionPayload, GameState, RoomConfig, RoomInfo } from "@brass/core";
import { createGame, runAiTurn, currentPlayerId, performAction } from "@brass/core";
import { io, type Socket } from "socket.io-client";

// ============================================================
// Game connection abstraction: local (solo/hotseat) vs online.
// ============================================================

export interface GameConnection {
  readonly mode: "local" | "online";
  getState(): GameState | null;
  getRoom(): RoomInfo | null;
  sendAction(payload: ActionPayload): Promise<{ ok: boolean; error?: string }>;
  start(): void;
  setReady(ready: boolean): void;
  leave(): void;
  subscribe(fn: (game: GameState | null, room: RoomInfo | null) => void): () => void;
}

// ---------------- Local (solo / hotseat) ----------------

export class LocalGameConnection implements GameConnection {
  readonly mode = "local" as const;
  private game: GameState | null = null;
  private room: RoomInfo | null = null;
  private listeners = new Set<(game: GameState | null, room: RoomInfo | null) => void>();
  private aiTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private config: RoomConfig, private myName: string) {}

  private emit() {
    for (const fn of this.listeners) fn(this.game, this.room);
  }

  start() {
    const playerCount = this.config.playerCount;
    const aiCount = this.config.mode === "solo" ? playerCount - 1 : (this.config.aiCount ?? 0);
    const names: string[] = [this.myName];
    const ais: boolean[] = [false];
    const AI_NAMES = ["AI·红", "AI·黄", "AI·紫", "AI·白"];
    for (let i = 1; i < playerCount; i++) {
      const isAI = i <= aiCount;
      names.push(isAI ? AI_NAMES[i] : `玩家${i + 1}`);
      ais.push(isAI);
    }
    this.game = createGame({ playerCount, names, ais, seed: Math.floor(Math.random() * 100000) + 1 });
    this.room = {
      code: "LOCAL",
      host: this.myName,
      config: this.config,
      players: names.map((n, i) => ({ id: `seat-${i}`, name: n, seat: i, isAI: ais[i], ready: true, color: ["#e0524a", "#e8b53a", "#9a6bd6", "#d9d0c2"][i] })),
      started: true,
    };
    this.emit();
    this.playAiIfNeeded();
  }

  getState() { return this.game; }
  getRoom() { return this.room; }
  setReady() {}
  leave() {
    if (this.aiTimer) clearTimeout(this.aiTimer);
    this.game = null;
    this.emit();
  }

  async sendAction(payload: ActionPayload): Promise<{ ok: boolean; error?: string }> {
    if (!this.game) return { ok: false, error: "游戏未开始" };
    const seat = currentPlayerId(this.game);
    const res = performAction(this.game, seat, payload);
    if (res.ok) {
      this.emit();
      this.playAiIfNeeded();
    }
    return { ok: res.ok, error: res.error };
  }

  private playAiIfNeeded() {
    if (!this.game || this.game.phase !== "playing") return;
    const seat = currentPlayerId(this.game);
    const isAI = this.game.players[seat].isAI;
    if (!isAI) return;
    if (this.aiTimer) clearTimeout(this.aiTimer);
    // run the AI turn in a few steps so the UI can follow
    const game = this.game;
    const steps: (() => void)[] = [];
    const clone = structuredClone(game);
    runAiTurn(clone, seat, Math.random, (payload) => {
      steps.push(() => {
        performAction(game, seat, payload);
      });
    });
    const stepThrough = (i: number) => {
      if (i >= steps.length) {
        this.emit();
        this.playAiIfNeeded();
        return;
      }
      steps[i]();
      this.emit();
      this.aiTimer = setTimeout(() => stepThrough(i + 1), 550);
    };
    this.aiTimer = setTimeout(() => stepThrough(0), 400);
  }

  subscribe(fn: (game: GameState | null, room: RoomInfo | null) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

// ---------------- Online (Socket.IO) ----------------

export class OnlineGameConnection implements GameConnection {
  readonly mode = "online" as const;
  private socket: Socket;
  private game: GameState | null = null;
  private room: RoomInfo | null = null;
  private listeners = new Set<(game: GameState | null, room: RoomInfo | null) => void>();
  private connected = false;

  private emit() {
    for (const fn of this.listeners) fn(this.game, this.room);
  }

  constructor(private url = "/") {
    this.socket = io(url, { autoConnect: false, transports: ["websocket", "polling"] });
    this.socket.on("connect", () => {
      this.connected = true;
      this.emit();
    });
    this.socket.on("disconnect", () => {
      this.connected = false;
      this.emit();
    });
    this.socket.on("room", (info: RoomInfo) => {
      this.room = info;
      this.emit();
    });
    this.socket.on("state", (game: GameState) => {
      this.game = game;
      this.emit();
    });
  }

  getState() { return this.game; }
  getRoom() { return this.room; }

  createRoom(name: string, config: RoomConfig): Promise<{ ok: boolean; playerId?: string; error?: string }> {
    return new Promise((resolve) => {
      this.socket.connect();
      this.socket.emit("createRoom", { name, config }, (res: any) => {
        if (res?.ok) this.room = res.room;
        resolve({ ok: !!res?.ok, playerId: res?.playerId, error: res?.error });
      });
    });
  }

  joinRoom(code: string, name: string, playerId?: string): Promise<{ ok: boolean; playerId?: string; rejoined?: boolean; error?: string }> {
    return new Promise((resolve) => {
      this.socket.connect();
      this.socket.emit("joinRoom", { code, name, playerId }, (res: any) => {
        if (res?.ok) this.room = res.room;
        resolve({ ok: !!res?.ok, playerId: res?.playerId, rejoined: res?.rejoined, error: res?.error });
      });
    });
  }

  start(): void {
    this.socket.emit("startGame", {}, (res: any) => {
      if (!res?.ok) {
        this.notifyError(res?.error ?? "无法开始游戏");
      }
    });
  }

  setReady(ready: boolean): void {
    this.socket.emit("setReady", { ready });
  }

  sendAction(payload: ActionPayload): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      this.socket.emit("action", payload, (res: any) => {
        resolve({ ok: !!res?.ok, error: res?.error });
      });
    });
  }

  leave(): void {
    this.socket.emit("leaveRoom");
    this.socket.disconnect();
    this.game = null;
    this.room = null;
    this.emit();
  }

  private notifyError(msg: string) {
    for (const fn of this.listeners) {
      // piggyback errors through a special event by exposing a method
      this.errorListeners.forEach((f) => f(msg));
    }
  }
  private errorListeners = new Set<(msg: string) => void>();
  onError(fn: (msg: string) => void) {
    this.errorListeners.add(fn);
    return () => this.errorListeners.delete(fn);
  }

  get connectedState() { return this.connected; }

  subscribe(fn: (game: GameState | null, room: RoomInfo | null) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
