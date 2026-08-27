import { useGame } from "../store/gameStore";
import { useMemo, useRef, useEffect, useState } from "react";
import { PLAYER_COLORS } from "@brass/core";

export default function LogPanel() {
  const game = useGame((s) => s.game);
  const replayIndex = useGame((s) => s.replayIndex);
  const ref = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<number | "all">("all");

  const log = useMemo(() => {
    const view = replayIndex !== null ? useGame.getState().history[replayIndex] ?? game : game;
    if (!view) return [];
    const entries = view.log.slice(-200).reverse();
    return filter === "all" ? entries : entries.filter((e) => e.player === filter);
  }, [game, replayIndex, filter]);

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [log.length]);

  if (!game) return null;

  return (
    <div className="border-t border-stone-800 bg-ink-900/80 h-[220px] flex flex-col">
      <div className="px-3 py-1.5 text-xs font-bold text-stone-400 flex items-center justify-between">
        <span>📜 行动日志（含打出的牌）</span>
        {replayIndex !== null && <span className="text-brass-300">回放第 {replayIndex + 1} 步</span>}
      </div>
      <div className="px-2 pb-1 flex gap-1 flex-wrap">
        <button
          onClick={() => setFilter("all")}
          className={`text-[10px] px-2 py-0.5 rounded ${
            filter === "all" ? "bg-brass-600 text-ink-950 font-bold" : "bg-stone-800 text-stone-400"
          }`}
        >
          全部
        </button>
        {game.players.map((p) => (
          <button
            key={p.id}
            onClick={() => setFilter(filter === p.id ? "all" : p.id)}
            className={`text-[10px] px-2 py-0.5 rounded ${
              filter === p.id ? "font-bold" : "bg-stone-800 text-stone-400"
            }`}
            style={filter === p.id ? { background: p.color, color: "#101216" } : undefined}
          >
            {p.name}
          </button>
        ))}
      </div>
      <div ref={ref} className="flex-1 overflow-y-auto nice-scroll px-3 pb-2 space-y-0.5">
        {log.map((entry, i) => (
          <div key={i} className="text-[11px] leading-snug flex gap-1.5">
            <span className="text-stone-600 shrink-0 w-7 text-right">{entry.round}</span>
            {entry.player >= 0 ? (
              <span className="shrink-0 w-2 h-2 rounded-full mt-1" style={{ background: PLAYER_COLORS[entry.player] ?? "#666" }} />
            ) : (
              <span className="shrink-0 w-2" />
            )}
            <span className={`${
              entry.action === "eraEnd" ? "text-brass-300 font-bold"
              : entry.action === "gameEnd" ? "text-amber-300 font-bold"
              : entry.player < 0 ? "text-stone-500"
              : "text-stone-300"
            }`}>
              {entry.player >= 0 && (
                <span className="font-bold" style={{ color: PLAYER_COLORS[entry.player] ?? "#888" }}>
                  {game.players[entry.player]?.name ?? `P${entry.player}`}
                </span>
              )}
              {entry.player >= 0 ? " " : ""}
              {entry.message}
            </span>
          </div>
        ))}
        {log.length === 0 && <div className="text-stone-600 text-xs">该玩家暂无记录</div>}
      </div>
    </div>
  );
}
