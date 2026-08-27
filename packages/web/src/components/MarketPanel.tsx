import { useGame } from "../store/gameStore";
import { marketTotal, TILE_DEFS, type GameState } from "@brass/core";

const GOODS = [
  { type: "cotton", name: "棉纺厂", icon: "🧵" },
  { type: "manufactured", name: "制造厂", icon: "📦" },
  { type: "pottery", name: "陶器厂", icon: "🏺" },
] as const;

const MERCHANT_ZH: Record<string, string> = {
  shrewsbury: "什鲁斯伯里", gloucester: "格洛斯特", oxford: "牛津", warrington: "沃灵顿", nottingham: "诺丁汉",
};

export default function MarketPanel() {
  const game = useGame((s) => s.game);
  if (!game) return null;

  const coal = game.coalMarket;
  const iron = game.ironMarket;
  const beerCount = game.merchants.filter((m) => m.hasBeer).length;
  const beerTotal = game.merchants.filter((m) => m.tile.buys !== "blank").length;
  const activeMerchants = game.merchants.filter((m) => m.tile.buys !== "blank");

  const buysGood = (m: GameState["merchants"][number], good: string) =>
    m.tile.buys === "any" || (m.tile.buys !== "blank" && m.tile.buys.includes(good as any));

  return (
    <div className="card p-3 space-y-3">
      <div className="text-xs font-bold text-stone-400">市场 Markets</div>

      {/* coal */}
      <div>
        <div className="flex justify-between text-[11px] mb-1">
          <span>⛏ 煤 Coal</span>
          <span className="text-stone-500">空市 £{coal.emptyPrice} · 存量 {marketTotal(coal)}</span>
        </div>
        <div className="flex gap-[2px]">
          {coal.slots.map((s, i) => (
            <div key={i} className="flex-1 text-center" title={`价格 £${s.price}`}>
              <div className={`h-5 rounded-sm ${
                s.qty > 0 ? "bg-stone-700 border border-stone-500" : "bg-ink-950 border border-dashed border-stone-700"
              }`} />
              <div className="text-[8px] text-stone-500 mt-0.5">{s.price}</div>
            </div>
          ))}
        </div>
      </div>

      {/* iron */}
      <div>
        <div className="flex justify-between text-[11px] mb-1">
          <span>⚙ 铁 Iron</span>
          <span className="text-stone-500">空市 £{iron.emptyPrice} · 存量 {marketTotal(iron)}</span>
        </div>
        <div className="flex gap-[2px]">
          {iron.slots.map((s, i) => (
            <div key={i} className="flex-1 text-center" title={`价格 £${s.price}`}>
              <div className={`h-5 rounded-sm ${
                s.qty > 0 ? "bg-orange-900 border border-orange-600" : "bg-ink-950 border border-dashed border-stone-700"
              }`} />
              <div className="text-[8px] text-stone-500 mt-0.5">{s.price}</div>
            </div>
          ))}
        </div>
      </div>

      {/* goods sold to merchants */}
      <div>
        <div className="text-[11px] mb-1 flex items-center justify-between">
          <span>💰 商品出售（按规则：连接收购商人 + 啤酒）</span>
          <span className="text-stone-500 text-[10px]">🍺 {beerCount}/{beerTotal} 桶</span>
        </div>
        <div className="space-y-1">
          {GOODS.map((g) => {
            const buyers = activeMerchants.filter((m) => buysGood(m, g.type));
            return (
              <div key={g.type} className="flex items-center gap-1.5 text-[11px] bg-ink-900 rounded px-2 py-1 border border-stone-800">
                <span>{g.icon}</span>
                <span className="font-bold w-12">{g.name}</span>
                <span className="text-stone-500 text-[10px]">需啤酒×{beerNeed(g.type)}</span>
                <span className="flex-1" />
                <span className="text-stone-400 text-[10px]">
                  {buyers.length > 0
                    ? buyers.map((m) => merchantZh(m.locationId)).join("、")
                    : "（无收购商人）"}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* merchant slots detail */}
      <div>
        <div className="text-[11px] mb-1">🏪 商人槽位（消耗其啤酒可得奖励）</div>
        <div className="space-y-1">
          {game.merchants.map((m) => (
            <div key={m.id} className="flex items-center gap-1.5 text-[10px] bg-ink-900 rounded px-2 py-1 border border-stone-800">
              <span className={`w-2 h-2 rounded-full shrink-0 ${
                m.hasBeer ? "bg-amber-400" : "bg-stone-700"
              }`} title={m.hasBeer ? "有啤酒" : "啤酒已耗尽"} />
              <span className="font-bold text-stone-300">{merchantZh(m.locationId)}</span>
              <span className="text-stone-500">{bonusText(m.locationId)}</span>
              <span className="flex-1" />
              <span className="text-stone-400">{buysLabel(m.tile.buys)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function beerNeed(type: string): string {
  const costs = TILE_DEFS.filter((t) => t.type === type).map((t) => t.beerCost);
  const min = Math.min(...costs);
  const max = Math.max(...costs);
  return min === max ? String(min) : `${min}~2`;
}

function merchantZh(id: string): string {
  return MERCHANT_ZH[id] ?? id;
}

function buysLabel(buys: any): string {
  if (buys === "any") return "全收";
  if (buys === "blank") return "不收购";
  const names: Record<string, string> = { cotton: "🧵棉", manufactured: "📦制", pottery: "🏺陶" };
  return buys.map((t: string) => names[t] ?? t).join("·");
}

function bonusText(locationId: string): string {
  const m = requireMerchants().find((x) => x.id === locationId)!;
  switch (m.bonusType) {
    case "vp": return `+${m.bonusAmount}VP`;
    case "money": return `+${m.bonusAmount}£`;
    case "income": return `+${m.bonusAmount}收入`;
    case "develop": return "免费开发";
    default: return "";
  }
}

import { MERCHANTS } from "@brass/core";
function requireMerchants() { return Object.values(MERCHANTS); }
