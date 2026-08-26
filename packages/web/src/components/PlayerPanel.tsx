import { useGame } from "../store/gameStore";
import { INDUSTRY_NAMES, incomeLevelOf, remainingTiles, type GameState, type PlayerState } from "@brass/core";

const INDUSTRY_ORDER = ["coal", "iron", "cotton", "manufactured", "pottery", "brewery"] as const;

export default function PlayerPanel({ seat }: { seat: number }) {
  const game = useGame((s) => s.game);
  const mySeat = useGame((s) => s.mySeat);
  const replayIndex = useGame((s) => s.replayIndex);
  const view = replayIndex !== null ? useGame.getState().history[replayIndex] ?? game : game;
  if (!view) return null;
  const p = view.players[seat];
  if (!p) return null;
  const isCurrent = view.phase === "playing" && view.turnOrder[view.currentPlayer] === seat;
  const isMe = seat === mySeat;
  const income = incomeLevelOf(p.incomeSpace);

  return (
    <div className={`card p-2.5 ${
      isCurrent ? "ring-2 ring-brass-400/80" : ""
    }`} style={{ borderColor: isCurrent ? p.color : undefined }}>
      <div className="flex items-center gap-2">
        <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ background: p.color }} />
        <span className="font-bold text-sm">{p.name}{isMe ? "（你）" : ""}{p.isAI ? " ·AI" : ""}</span>
        {isCurrent && <span className="text-[10px] text-brass-300 font-bold ml-auto animate-pulse">行动中…</span>}
      </div>
      <div className="grid grid-cols-4 gap-1 mt-2 text-center">
        <Stat label="金钱" value={`£${p.money}`} />
        <Stat label="收入" value={income >= 0 ? `+${income}` : String(income)} warn={income < 0} />
        <Stat label="VP" value={String(p.vp)} />
        <Stat label="手牌" value={String(p.hand.length)} />
      </div>

      {/* income track mini */}
      <div className="mt-2 flex items-center gap-1">
        <div className="flex-1 relative h-2 rounded-full bg-gradient-to-r from-red-900 via-stone-700 to-emerald-800">
          <div
            className="absolute top-[-3px] w-3 h-3 rounded-full bg-white border-2"
            style={{ borderColor: p.color, left: `calc(${((p.incomeSpace) / 99) * 100}% - 6px)` }}
          />
        </div>
        <span className="text-[9px] text-stone-500 w-8 text-right">{-10}…{30}</span>
      </div>

      {/* remaining industry tiles */}
      <div className="mt-2 grid grid-cols-6 gap-1">
        {INDUSTRY_ORDER.map((t) => {
          const info = remainingTiles(p)[t];
          return (
            <div key={t} className="text-center" title={`${INDUSTRY_NAMES[t].zh}：剩 ${info.count} 个，下一级 L${info.nextLevel ?? "-"}`}>
              <div className="text-[13px]">{INDUSTRY_NAMES[t].icon}</div>
              <div className="text-[9px] text-stone-500">{info.count > 0 ? `L${info.nextLevel}` : "—"}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="bg-ink-900 rounded px-1 py-1">
      <div className="text-[9px] text-stone-500">{label}</div>
      <div className={`text-xs font-bold ${
        warn ? "text-red-400" : "text-stone-100"
      }`}>{value}</div>
    </div>
  );
}
