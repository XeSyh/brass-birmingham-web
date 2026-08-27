import { useGame, selectAction } from "../store/gameStore";
import { getBuildOptions, getNetworkOptions, getSellTargets, getDevelopableTypes, incomeLevelOf, loanNewSpace } from "@brass/core";
import { useMemo } from "react";

const ACTIONS = [
  { id: "build", label: "建造", icon: "🏗", desc: "用牌在城市建工业建筑" },
  { id: "network", label: "网络", icon: "🛤", desc: "修建运河/铁路" },
  { id: "develop", label: "开发", icon: "🔧", desc: "弃低级建筑解锁高级" },
  { id: "sell", label: "出售", icon: "💰", desc: "出售商品翻面赚收入" },
  { id: "loan", label: "贷款", icon: "🏦", desc: "+£30，收入 -3 级" },
  { id: "scout", label: "侦察", icon: "🔍", desc: "弃3张换2张万能牌" },
  { id: "pass", label: "跳过", icon: "🚶", desc: "弃1张牌跳过行动" },
] as const;

export default function ActionBar() {
  const game = useGame((s) => s.game);
  const mySeat = useGame((s) => s.mySeat);
  const action = useGame((s) => s.action);
  const selectedCardId = useGame((s) => s.selectedCardId);
  const doubleRail = useGame((s) => s.doubleRail);
  const setDoubleRail = useGame((s) => s.setDoubleRail);
  const selectedTiles = useGame((s) => s.selectedTiles);
  const confirmSell = useGame((s) => s.confirmSell);
  const confirmSellPlan = useGame((s) => s.confirmSellPlan);
  const modal = useGame((s) => s.modal);
  const closeModal = useGame((s) => s.closeModal);
  const doPass2 = useGame((s) => s.doPass2);

  const legality = useMemo(() => {
    if (!game || mySeat === null) return {} as Record<string, { ok: boolean; reason?: string }>;
    const seat = mySeat;
    const out: Record<string, { ok: boolean; reason?: string }> = {};
    out.build = getBuildOptions(game, seat).length > 0 ? { ok: true } : { ok: false, reason: "没有可建造的目标" };
    out.network = getNetworkOptions(game, seat).length > 0 ? { ok: true } : { ok: false, reason: "没有可修建的线路" };
    out.sell = getSellTargets(game, seat).length > 0 ? { ok: true } : { ok: false, reason: "没有可出售的建筑" };
    out.develop = getDevelopableTypes(game, seat).length > 0 ? { ok: true } : { ok: false, reason: "没有可开发的建筑" };
    const p = game.players[seat];
    const income = incomeLevelOf(p.incomeSpace);
    out.loan = loanNewSpace(p.incomeSpace) !== null ? { ok: true } : { ok: false, reason: "收入已低于 -10" };
    const wild = p.hand.some((c) => c.type === "wildLocation" || c.type === "wildIndustry");
    out.scout = p.hand.length >= 3 && !wild && game.wildLocationPile.length > 0 && game.wildIndustryPile.length > 0
      ? { ok: true }
      : { ok: false, reason: wild ? "手牌中有万能牌" : "手牌不足 3 张或万能牌耗尽" };
    out.pass = p.hand.length > 0 ? { ok: true } : { ok: false, reason: "没有手牌" };
    return out;
  }, [game, mySeat, selectedCardId]);

  const myTurn = game && mySeat !== null && game.phase === "playing" && game.turnOrder[game.currentPlayer] === mySeat;

  return (
    <div className="flex flex-col justify-center gap-1 w-[230px] shrink-0">
      {action === "sell" && (
        <div className="flex items-center gap-2 text-xs mb-0.5">
          <span className="text-stone-400">已选 {selectedTiles.length} 个</span>
          <button
            onClick={() => confirmSell()}
            disabled={selectedTiles.length === 0}
            className="px-3 py-1 rounded bg-emerald-700 hover:bg-emerald-600 font-bold disabled:opacity-40"
          >
            确认出售
          </button>
          <button onClick={() => selectAction(null)} className="px-2 py-1 rounded bg-stone-700 hover:bg-stone-600">取消</button>
        </div>
      )}
      {action === "network" && game?.era === "rail" && (
        <label className="flex items-center gap-1.5 text-xs text-stone-400 mb-0.5 cursor-pointer">
          <input type="checkbox" checked={doubleRail} onChange={(e) => setDoubleRail(e.target.checked)} className="accent-amber-500" />
          双铁路模式（£15 + 1 啤酒）
          <span className="text-stone-600">（先点第一条再点第二条）</span>
        </label>
      )}
      <div className="flex gap-1">
        {ACTIONS.map((a) => {
          const leg = legality[a.id];
          const active = action === a.id;
          return (
            <button
              key={a.id}
              disabled={!myTurn || !leg?.ok}
              onClick={() => selectAction(active ? null : a.id)}
              title={leg?.reason ? `无法执行：${leg.reason}` : a.desc}
              className={`flex-1 rounded-md border px-1 py-1.5 flex flex-col items-center transition-all ${
                active
                  ? "border-brass-400 bg-brass-500/25 shadow-glow"
                  : myTurn && leg?.ok
                  ? "border-stone-600 bg-ink-800 hover:border-brass-500/60 hover:-translate-y-0.5"
                  : "border-stone-800 bg-ink-900/60 opacity-50"
              }`}
            >
              <span className="text-sm leading-none">{a.icon}</span>
              <span className="text-[10px] font-bold mt-0.5">{a.label}</span>
            </button>
          );
        })}
      </div>
      {action && (
        <div className="text-[10px] text-stone-500 leading-snug">
          {hint(action)}
        </div>
      )}
    </div>
  );
}

function hint(a: string): string {
  switch (a) {
    case "build": return "① 可选：点手牌过滤目标 → ② 点击版图上高亮的城市/槽位";
    case "network": return "点击高亮的线路修建连线（铁路时代可勾选双铁路）";
    case "sell": return "点击版图上高亮的建筑（可多选），再点「确认出售」";
    case "develop": return "在弹窗中选择 1-2 个厂（同行业可连升两级），消耗 1-2 铁，并选择弃牌";
    case "loan": return "确认后获得 £30，收入下降 3 级";
    case "scout": return "在弹窗中选择 3 张牌弃掉，换取 2 张万能牌";
    case "pass": return "弃掉 1 张牌，跳过本次行动";
  }
  return "";
}
