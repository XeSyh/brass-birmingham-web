import { useGame } from "../store/gameStore";
import { useMemo, useRef, useEffect } from "react";
import { PLAYER_COLORS } from "@brass/core";

export default function LogPanel() {
  const game = useGame((s) => s.game);
  const replayIndex = useGame((s) => s.replayIndex);
  const ref = useRef<HTMLDivElement>(null);

  const log = useMemo(() => {
    const view = replayIndex !== null ? useGame.getState().history[replayIndex] ?? game : game;
    if (!view) return [];
    return view.log.slice(-120).reverse();
  }, [game, replayIndex]);

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [log.length]);

  return (
    <div className="border-t border-stone-800 bg-ink-900/80 h-[180px] flex flex-col">
      <div className="px-3 py-1.5 text-xs font-bold text-stone-400 flex items-center justify-between">
        <span>📜 行动日志</span>
        {replayIndex !== null && <span className="text-brass-300">回放模式（第 {replayIndex + 1} 步）</span>}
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
            }`}>{entry.message}</span>
          </div>
        ))}
        {log.length === 0 && <div className="text-stone-600 text-xs">暂无日志</div>}
      </div>
    </div>
  );
}
