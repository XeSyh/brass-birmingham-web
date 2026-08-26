import express from "express";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import cors from "cors";
import type { ActionPayload, RoomConfig } from "@brass/core";
import { aiChooseAction, runAiTurn, currentPlayerId, actionsPerTurn, performAction } from "@brass/core";
import { RoomManager } from "./rooms.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3001);

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});

const rooms = new RoomManager();

// ---------- HTTP ----------
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, ts: Date.now() });
});

app.get("/api/room/:code", (req, res) => {
  const info = rooms.roomInfo(req.params.code);
  res.json(info ?? { error: "房间不存在" });
});

// Serve the built web app when available
const webDist = path.resolve(__dirname, "../../web/dist");
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(webDist, "index.html")));
}

// ---------- Socket.IO ----------
interface SocketData {
  playerId?: string;
  roomCode?: string;
  name?: string;
}

function uuid(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

io.on("connection", (socket) => {
  const data = socket.data as SocketData;

  socket.on("createRoom", (payload: { name: string; config: RoomConfig }, ack) => {
    try {
      const playerId = uuid();
      const room = rooms.createRoom(playerId, payload.name || "玩家", payload.config);
      data.playerId = playerId;
      data.roomCode = room.code;
      data.name = payload.name;
      socket.join(room.code);
      rooms.setConnected(room.code, playerId, true, socket.id);
      ack?.({ ok: true, playerId, room: rooms.roomInfo(room.code) });
      broadcastRoom(room.code);
    } catch (err) {
      ack?.({ ok: false, error: String(err) });
    }
  });

  socket.on("joinRoom", (payload: { code: string; name: string; playerId?: string }, ack) => {
    const playerId = payload.playerId && payload.playerId.startsWith("p-") ? payload.playerId : uuid();
    const res = rooms.joinRoom(payload.code, playerId, payload.name || "玩家");
    if ("error" in res) {
      ack?.({ ok: false, error: res.error });
      return;
    }
    data.playerId = playerId;
    data.roomCode = res.room.code;
    socket.join(res.room.code);
    rooms.setConnected(res.room.code, playerId, true, socket.id);
    ack?.({ ok: true, playerId, rejoined: res.rejoined, room: rooms.roomInfo(res.room.code) });
    broadcastRoom(res.room.code);
    // if a game is running, send the current state
    if (res.room.game) {
      socket.emit("state", res.room.game);
    }
  });

  socket.on("setReady", (payload: { ready: boolean }, ack) => {
    if (!data.roomCode || !data.playerId) return;
    rooms.setReady(data.roomCode, data.playerId, payload.ready);
    broadcastRoom(data.roomCode);
    ack?.({ ok: true });
  });

  socket.on("startGame", (_payload, ack) => {
    if (!data.roomCode || !data.playerId) return;
    const room = rooms.getRoom(data.roomCode);
    if (!room) return;
    if (room.host !== data.playerId) {
      ack?.({ ok: false, error: "只有房主可以开始游戏" });
      return;
    }
    const res = rooms.startGame(data.roomCode);
    if (!res.ok) {
      ack?.({ ok: false, error: res.reason });
      return;
    }
    ack?.({ ok: true, game: res.game! });
    io.to(data.roomCode).emit("state", res.game!);
    broadcastRoom(data.roomCode);
    scheduleAiTurns(data.roomCode);
  });

  socket.on("action", (payload: ActionPayload, ack) => {
    if (!data.roomCode || !data.playerId) return;
    const room = rooms.getRoom(data.roomCode);
    if (!room?.game || room.game.phase !== "playing") {
      ack?.({ ok: false, error: "游戏未进行中" });
      return;
    }
    const seat = room.players[data.playerId]?.seat;
    if (seat === undefined) {
      ack?.({ ok: false, error: "玩家不在房间中" });
      return;
    }
    const res = rooms.applyAction(data.roomCode, data.playerId, payload);
    if (!res.ok) {
      ack?.({ ok: false, error: res.error ?? "行动失败" });
      return;
    }
    ack?.({ ok: true, game: res.game! });
    io.to(data.roomCode).emit("state", res.game!);
    if (res.game!.phase === "finished") {
      broadcastRoom(data.roomCode);
      return;
    }
    scheduleAiTurns(data.roomCode);
  });

  socket.on("leaveRoom", () => {
    if (data.roomCode && data.playerId) {
      rooms.setConnected(data.roomCode, data.playerId, false);
      broadcastRoom(data.roomCode);
    }
  });

  socket.on("disconnect", () => {
    if (data.roomCode && data.playerId) {
      rooms.setConnected(data.roomCode, data.playerId, false);
      broadcastRoom(data.roomCode);
    }
  });
});

function broadcastRoom(code: string) {
  const info = rooms.roomInfo(code);
  if (info) io.to(code).emit("room", info);
}

// ---------- AI auto-play ----------
const aiTimers = new Map<string, NodeJS.Timeout>();

function scheduleAiTurns(code: string) {
  if (aiTimers.has(code)) return; // already scheduled
  const tick = () => {
    aiTimers.delete(code);
    const room = rooms.getRoom(code);
    if (!room?.game) return;
    if (room.game.phase !== "playing") {
      broadcastRoom(code);
      return;
    }
    const actor = rooms.nextActor(code);
    if (!actor || !actor.isAI) return; // human's turn
    // play the full AI turn with small delays between actions
    let seat = actor.seat;
    const game = room.game;
    const actions = collectAiActions(game, seat);
    let i = 0;
    const step = () => {
      if (i >= actions.length) {
        io.to(code).emit("state", game);
        if (game.phase === "finished") {
          broadcastRoom(code);
          return;
        }
        scheduleAiTurns(code);
        return;
      }
      const payload = actions[i];
      const res = rooms.applyAction(code, room.order[seat], payload);
      i++;
      if (res.ok) {
        io.to(code).emit("state", game);
        // the action may have ended the AI's turn and moved to another AI
        const next = rooms.nextActor(code);
        if (next && next.isAI && next.seat !== seat) {
          // continue with the next AI in the same batch
          const nextActions = collectAiActions(game, next.seat);
          seat = next.seat;
          actions.length = 0;
          actions.push(...nextActions);
        }
      }
      setTimeout(step, 500);
    };
    setTimeout(step, 500);
  };
  aiTimers.set(code, setTimeout(tick, 300));
}

/** Preview an AI's turn on a clone to collect its payload sequence. */
function collectAiActions(game: any, seat: number): ActionPayload[] {
  const out: ActionPayload[] = [];
  const clone = structuredClone(game);
  runAiTurn(clone, seat, Math.random, (payload) => out.push(payload));
  return out;
}

// periodic cleanup
setInterval(() => rooms.cleanupStale(), 3600 * 1000);

httpServer.listen(PORT, () => {
  console.log(`[brass-server] listening on http://localhost:${PORT}`);
});
