import { useState } from "react";
import type { RoomConfig } from "@brass/core";
import { connectLocal, connectOnlineCreate, connectOnlineJoin } from "../store/gameStore";

type Mode = "solo" | "hotseat" | "online";

export default function Lobby() {
  const [name, setName] = useState(localStorage.getItem("brass-name") ?? "玩家");
  const [mode, setMode] = useState<Mode>("solo");
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(2);
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const saveName = (n: string) => {
    setName(n);
    localStorage.setItem("brass-name", n);
  };

  const startLocal = () => {
    const config: RoomConfig = {
      mode: mode === "solo" ? "solo" : "hotseat",
      playerCount,
      aiCount: mode === "solo" ? playerCount - 1 : 0,
    };
    connectLocal(config, name);
  };

  const createOnline = async () => {
    setBusy(true);
    setErr(null);
    const config: RoomConfig = { mode: "online", playerCount, aiCount: 0 };
    const res = await connectOnlineCreate(name, config);
    setBusy(false);
    if (!res.ok) setErr(res.error ?? "创建失败");
  };

  const joinOnline = async () => {
    setBusy(true);
    setErr(null);
    const pid = localStorage.getItem("brass-player-id") ?? undefined;
    const res = await connectOnlineJoin(roomCode.trim().toUpperCase(), name, pid);
    setBusy(false);
    if (!res.ok) setErr(res.error ?? "加入失败");
  };

  const modes: { id: Mode; title: string; desc: string }[] = [
    { id: "solo", title: "单人游戏", desc: "与 AI 对战（可 2-4 人局补足 AI）" },
    { id: "hotseat", title: "本地热座", desc: "同一台设备轮流游玩" },
    { id: "online", title: "线上房间", desc: "创建/加入房间联机对战" },
  ];

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,#2a2417_0%,#101216_60%)]">
      <div className="w-full max-w-3xl fade-in">
        <header className="text-center mb-8">
          <div className="text-5xl mb-2">🏭</div>
          <h1 className="font-display text-4xl font-black text-brass-300 tracking-wide">
            工业革命：伯明翰
          </h1>
          <p className="text-stone-400 mt-1 text-sm">Brass: Birmingham · 网页版 · 自制实现（非官方）</p>
        </header>

        <div className="card p-6 space-y-6">
          <div>
            <label className="block text-sm text-stone-400 mb-1">你的名字</label>
            <input
              value={name}
              onChange={(e) => saveName(e.target.value)}
              maxLength={12}
              className="w-full bg-ink-900 border border-stone-700 rounded-md px-3 py-2 focus:outline-none focus:border-brass-500"
            />
          </div>

          <div>
            <div className="text-sm text-stone-400 mb-2">游戏模式</div>
            <div className="grid grid-cols-3 gap-2">
              {modes.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  className={`rounded-lg border px-3 py-3 text-left transition-all ${
                    mode === m.id ? "border-brass-500 bg-brass-500/10 shadow-glow" : "border-stone-700 hover:border-stone-500"
                  }`}
                >
                  <div className="font-bold text-brass-200">{m.title}</div>
                  <div className="text-xs text-stone-400 mt-1 leading-snug">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-sm text-stone-400 mb-2">玩家人数</div>
            <div className="flex gap-2">
              {([2, 3, 4] as const).map((n) => (
                <button
                  key={n}
                  onClick={() => setPlayerCount(n)}
                  className={`px-5 py-2 rounded-md border font-bold ${
                    playerCount === n ? "border-brass-500 bg-brass-500/15 text-brass-200" : "border-stone-700 text-stone-300 hover:border-stone-500"
                  }`}
                >
                  {n} 人
                </button>
              ))}
            </div>
            <p className="text-xs text-stone-500 mt-2">
              2 人局：移除蓝、青色地点牌；3 人局：移除青色地点牌；商人槽位按人数启用（规则书）。
            </p>
          </div>

          <div className="flex flex-wrap gap-3 items-center">
            {mode === "online" ? (
              <>
                <button
                  onClick={createOnline}
                  disabled={busy}
                  className="px-5 py-2.5 rounded-md bg-brass-600 hover:bg-brass-500 text-ink-950 font-bold disabled:opacity-50"
                >
                  创建房间
                </button>
                <div className="flex items-center gap-2 flex-1 min-w-[260px]">
                  <input
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="输入房间码"
                    maxLength={5}
                    className="flex-1 bg-ink-900 border border-stone-700 rounded-md px-3 py-2 tracking-widest uppercase focus:outline-none focus:border-brass-500"
                  />
                  <button
                    onClick={joinOnline}
                    disabled={busy || roomCode.length < 4}
                    className="px-5 py-2.5 rounded-md bg-stone-700 hover:bg-stone-600 font-bold disabled:opacity-40"
                  >
                    加入
                  </button>
                </div>
              </>
            ) : (
              <button
                onClick={startLocal}
                disabled={busy}
                className="px-8 py-2.5 rounded-md bg-brass-600 hover:bg-brass-500 text-ink-950 font-bold text-lg disabled:opacity-50"
              >
                开始游戏
              </button>
            )}
          </div>

          {err && <div className="text-red-400 text-sm">⚠ {err}</div>}
        </div>

        <footer className="text-center text-xs text-stone-600 mt-6 leading-relaxed">
          规则实现基于官方规则书（v2018.11）与实体组件数据，美术均为自制占位素材。
          <br />
          行动：建造 / 网络 / 开发 / 出售 / 贷款 / 侦察 / 跳过；每回合 2 行动（运河时代首回合 1 行动）。
        </footer>
      </div>
    </div>
  );
}
