import { useGame } from "../store/gameStore";
import { marketTotal } from "@brass/core";

export default function MarketPanel() {
  const game = useGame((s) => s.game);
  if (!game) return null;

  const coal = game.coalMarket;
  const iron = game.ironMarket;
  const beerCount = game.merchants.filter((m) => m.hasBeer).length;
  const beerTotal = game.merchants.filter((m) => m.tile.buys !== "blank").length;

  return (
    <div className="card p-3">
      <div className="text-xs font-bold text-stone-400 mb-2">市场 Markets</div>

      <div className="mb-2">
        <div className="flex justify-between text-[11px] mb-1">
          <span>⛏ 煤 Coal</span>
          <span className="text-stone-500">空市价 £{coal.emptyPrice} · {marketTotal(coal)} 个</span>
        </div>
        <div className="flex gap-[2px]">
          {coal.slots.map((s, i) => (
            <div key={i} className="flex-1 text-center">
              <div className={`h-4 rounded-sm ${
                s.qty > 0 ? "bg-stone-700 border border-stone-500" : "bg-ink-950 border border-dashed border-stone-700"
              }`} />
              <div className="text-[8px] text-stone-500 mt-0.5">{s.price}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-2">
        <div className="flex justify-between text-[11px] mb-1">
          <span>⚙ 铁 Iron</span>
          <span className="text-stone-500">空市价 £{iron.emptyPrice} · {marketTotal(iron)} 个</span>
        </div>
        <div className="flex gap-[2px]">
          {iron.slots.map((s, i) => (
            <div key={i} className="flex-1 text-center">
              <div className={`h-4 rounded-sm ${
                s.qty > 0 ? "bg-orange-900 border border-orange-600" : "bg-ink-950 border border-dashed border-stone-700"
              }`} />
              <div className="text-[8px] text-stone-500 mt-0.5">{s.price}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-between text-[11px]">
        <span>🍺 商人啤酒 Beer</span>
        <span className="text-stone-500">{beerCount}/{beerTotal} 桶</span>
      </div>
      <div className="flex gap-1 mt-1 flex-wrap">
        {game.merchants.filter((m) => m.tile.buys !== "blank").map((m) => (
          <div key={m.id} className="flex items-center gap-1 text-[10px] bg-ink-900 rounded px-1.5 py-0.5 border border-stone-800">
            <span className={`w-2 h-2 rounded-full ${
              m.hasBeer ? "bg-amber-400" : "bg-stone-700"
            }`} />
            <span className="text-stone-400">{merchantZh(m.locationId)}</span>
            <span className="text-stone-500">{buysLabel(m.tile.buys)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const MERCHANT_ZH: Record<string, string> = {
  shrewsbury: "什鲁斯伯里", gloucester: "格洛斯特", oxford: "牛津", warrington: "沃灵顿", nottingham: "诺丁汉",
};

function merchantZh(id: string): string {
  return MERCHANT_ZH[id] ?? id;
}

function buysLabel(buys: any): string {
  if (buys === "any") return "全收";
  if (buys === "blank") return "—";
  const names: Record<string, string> = { cotton: "棉", manufactured: "制", pottery: "陶" };
  return buys.map((t: string) => names[t] ?? t).join("/");
}
