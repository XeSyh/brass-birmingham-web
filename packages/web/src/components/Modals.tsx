import { useState } from "react";
import { useGame } from "../store/gameStore";
import type { IndustryType } from "@brass/core";
import {
  getDevelopableTypes, getSellTargets, incomeLevelOf, INDUSTRY_NAMES, loanNewSpace,
  CITIES, REGION_COLORS, INDUSTRY_COLORS,
} from "@brass/core";
import { regionFor, cardIndustries } from "./Hand";

export function Modals() {
  const modal = useGame((s) => s.modal);
  const game = useGame((s) => s.game);
  const mySeat = useGame((s) => s.mySeat);
  const closeModal = useGame((s) => s.closeModal);
  const chooseIndustry = useGame((s) => s.chooseIndustry);
  const confirmDevelop = useGame((s) => s.confirmDevelop);
  const confirmLoan = useGame((s) => s.confirmLoan);
  const confirmScout = useGame((s) => s.confirmScout);
  const confirmSellPlan = useGame((s) => s.confirmSellPlan);

  if (!modal || !game || mySeat === null) return null;
  const seat = mySeat;
  const player = game.players[seat];
  const close = () => closeModal();

  return (
    <div className="fixed inset-0 z-40 bg-black/60 flex items-center justify-center p-4" onClick={close}>
      <div className="card p-5 w-full max-w-md fade-in bg-ink-900" onClick={(e) => e.stopPropagation()}>
        {modal.kind === "industry" && (
          <IndustryPicker
            options={modal.options}
            onPick={(industry, cardId) => chooseIndustry(modal.cityId, industry, cardId)}
            onCancel={close}
          />
        )}
        {modal.kind === "develop" && (
          <DevelopModal
            developable={getDevelopableTypes(game, seat)}
            ironInfo={ironInfo(game, seat)}
            onConfirm={(types) => confirmDevelop(types)}
            onCancel={close}
          />
        )}
        {modal.kind === "loan" && (
          <div>
            <h3 className="font-display text-xl font-bold text-brass-200 mb-3">🏦 贷款</h3>
            <p className="text-sm text-stone-300 mb-2">
              从银行获得 <b className="text-emerald-300">£30</b>，收入下降 3 级（不可偿还）。
            </p>
            <p className="text-sm text-stone-400 mb-4">
              当前收入：<b>{incomeLevelOf(player.incomeSpace)}</b>
              {loanNewSpace(player.incomeSpace) !== null && (
                <> → <b className="text-red-300">{incomeLevelOf(loanNewSpace(player.incomeSpace)!)}</b></>
              )}
              <br />
              需弃 1 张手牌。
            </p>
            <div className="flex gap-2 justify-end">
              <button onClick={close} className="px-4 py-2 rounded bg-stone-700 hover:bg-stone-600">取消</button>
              <button onClick={() => confirmLoan()} className="px-4 py-2 rounded bg-emerald-700 hover:bg-emerald-600 font-bold">确认贷款</button>
            </div>
          </div>
        )}
        {modal.kind === "scout" && <ScoutModal onConfirm={(ids) => confirmScout(ids)} onCancel={close} />}
        {modal.kind === "sell" && <SellModal plan={modal.plan} onConfirm={(plan) => confirmSellPlan(plan)} onCancel={close} />}
        {modal.kind === "score" && <ScoreModal />}
        {modal.kind === "replay" && <ReplayModal onClose={close} />}
        {modal.kind === "help" && (
          <div>
            <h3 className="font-display text-xl font-bold text-brass-200 mb-3">帮助</h3>
            <p className="text-sm text-stone-300 whitespace-pre-line leading-relaxed">{helpText}</p>
            <div className="flex justify-end mt-4">
              <button onClick={close} className="px-4 py-2 rounded bg-stone-700 hover:bg-stone-600">关闭</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ironInfo(game: any, seat: number) {
  const { ironMarket } = game;
  let price = 0;
  for (const s of ironMarket.slots) {
    if (s.qty > 0) { price = s.price; break; }
  }
  return price > 0 ? price : ironMarket.emptyPrice;
}

function IndustryPicker({ options, onPick, onCancel }: {
  options: { industry: IndustryType; overbuild: boolean; cost: number; cardId: string }[];
  onPick: (i: IndustryType, cardId: string) => void;
  onCancel: () => void;
}) {
  return (
    <div>
      <h3 className="font-display text-xl font-bold text-brass-200 mb-3">选择要建造的行业</h3>
      <div className="space-y-2">
        {options.map((o) => (
          <button
            key={o.industry}
            onClick={() => onPick(o.industry, o.cardId)}
            className="w-full flex items-center gap-3 bg-ink-800 hover:bg-ink-700 rounded-md px-3 py-2.5 border border-stone-700"
          >
            <span className="text-xl">{INDUSTRY_NAMES[o.industry].icon}</span>
            <span className="font-bold">{INDUSTRY_NAMES[o.industry].zh}</span>
            <span className="text-xs text-stone-400">{INDUSTRY_NAMES[o.industry].en}</span>
            {o.overbuild && <span className="text-[10px] text-amber-300 bg-amber-900/40 rounded px-1.5 py-0.5">覆盖</span>}
            <span className="flex-1" />
            <span className="text-sm font-bold text-emerald-300">£{o.cost}</span>
          </button>
        ))}
      </div>
      <div className="flex justify-end mt-4">
        <button onClick={onCancel} className="px-4 py-2 rounded bg-stone-700 hover:bg-stone-600">取消</button>
      </div>
    </div>
  );
}

function DevelopModal({ developable, ironInfo, onConfirm, onCancel }: {
  developable: IndustryType[];
  ironInfo: number;
  onConfirm: (types: IndustryType[]) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState<IndustryType[]>([]);
  const toggle = (t: IndustryType) => {
    setSelected((s) => (s.includes(t) ? s.filter((x) => x !== t) : s.length < 2 ? [...s, t] : s));
  };
  return (
    <div>
      <h3 className="font-display text-xl font-bold text-brass-200 mb-1">🔧 开发</h3>
      <p className="text-xs text-stone-400 mb-3">
        弃 1 张牌，每移除 1 个建筑消耗 1 铁（市场价 £{ironInfo}/个，或从铁厂免费获取）。
        移除后不可再建造，用于解锁更高级建筑。
      </p>
      <div className="grid grid-cols-2 gap-2 mb-4">
        {developable.map((t) => (
          <button
            key={t}
            onClick={() => toggle(t)}
            className={[
              selected.includes(t) ? "border-brass-400 bg-brass-500/20" : "border-stone-700 bg-ink-800 hover:border-stone-500",
              "flex items-center gap-2 rounded-md px-3 py-2 border",
            ].join(" ")}
          >
            <span>{INDUSTRY_NAMES[t].icon}</span>
            <span className="text-sm font-bold">{INDUSTRY_NAMES[t].zh}</span>
          </button>
        ))}
      </div>
      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="px-4 py-2 rounded bg-stone-700 hover:bg-stone-600">取消</button>
        <button
          onClick={() => selected.length > 0 && onConfirm(selected)}
          disabled={selected.length === 0}
          className="px-4 py-2 rounded bg-brass-600 hover:bg-brass-500 text-ink-950 font-bold disabled:opacity-40"
        >
          确认（{selected.length} 个，耗铁 {selected.length}）
        </button>
      </div>
    </div>
  );
}

function ScoutModal({ onConfirm, onCancel }: { onConfirm: (ids: string[]) => void; onCancel: () => void }) {
  const game = useGame((s) => s.game);
  const mySeat = useGame((s) => s.mySeat);
  const [selected, setSelected] = useState<string[]>([]);
  if (!game || mySeat === null) return null;
  const player = game.players[mySeat];
  const toggle = (id: string) => {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 3 ? [...s, id] : s));
  };
  return (
    <div>
      <h3 className="font-display text-xl font-bold text-brass-200 mb-1">🔍 侦察</h3>
      <p className="text-xs text-stone-400 mb-3">弃 3 张手牌，获得 1 张万能地点牌 + 1 张万能行业牌（手中有万能牌时不可侦察）。</p>
      <div className="grid grid-cols-3 gap-2 mb-4 max-h-64 overflow-y-auto nice-scroll">
        {player.hand.map((c) => {
          const region = regionFor(c);
          const inds = cardIndustries(c);
          const strip = region
            ? { colors: [region.fill] }
            : inds
            ? { colors: inds.map((t) => INDUSTRY_COLORS[t]) }
            : null;
          return (
            <button
              key={c.id}
              onClick={() => toggle(c.id)}
              className={[
                selected.includes(c.id) ? "border-brass-400 bg-brass-500/20" : "border-stone-700 bg-ink-800",
                "relative rounded-md px-2 py-2 border text-xs overflow-hidden",
              ].join(" ")}
            >
              {strip && (
                <span className="absolute top-0 left-0 right-0 h-1.5 flex">
                  {strip.colors.map((col, i) => (
                    <span key={i} className="h-full" style={{ background: col, width: `${100 / strip.colors.length}%` }} />
                  ))}
                </span>
              )}
              <div className="text-base">{cardIcon2(c)}</div>
              <div className="font-bold mt-1" style={region ? { color: region.fill } : inds ? { color: INDUSTRY_COLORS[inds[0]] } : undefined}>{cardTitle(c)}</div>
              <div className="text-stone-500">{cardSub(c)}</div>
            </button>
          );
        })}
      </div>
      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="px-4 py-2 rounded bg-stone-700 hover:bg-stone-600">取消</button>
        <button
          onClick={() => selected.length === 3 && onConfirm(selected)}
          disabled={selected.length !== 3}
          className="px-4 py-2 rounded bg-brass-600 hover:bg-brass-500 text-ink-950 font-bold disabled:opacity-40"
        >
          确认（{selected.length}/3）
        </button>
      </div>
    </div>
  );
}

function cardTitle(c: any): string {
  if (c.type === "location") return CITIES[c.city]?.nameZh ?? c.city ?? "";
  if (c.type === "industry") return (c.industries ?? []).map((t: string) => INDUSTRY_NAMES[t as IndustryType]?.zh ?? t).join("+");
  return c.type === "wildLocation" ? "万能·地点" : "万能·行业";
}

const SCOUT_ICONS: Record<string, string> = { coal: "⛏", iron: "⚙", cotton: "🧵", manufactured: "📦", pottery: "🏺", brewery: "🍺" };

function cardIcon2(c: any): string {
  if (c.type === "location") return "🏙";
  if (c.type === "industry") {
    const inds = cardIndustries(c) ?? [];
    return inds.length ? inds.map((t) => SCOUT_ICONS[t] ?? "🏭").join("") : "🏭";
  }
  return c.type === "wildLocation" ? "⭐" : "✨";
}
function cardSub(c: any): string {
  if (c.type === "location") return "地点牌";
  if (c.type === "industry") return "行业牌";
  return "万能牌";
}

type SellPlanShape = { tileId: string; merchantId?: string; useMerchantBeer?: boolean }[];

function SellModal({ plan, onConfirm, onCancel }: {
  plan: SellPlanShape;
  onConfirm: (plan: SellPlanShape) => void;
  onCancel: () => void;
}) {
  const game = useGame((s) => s.game);
  const mySeat = useGame((s) => s.mySeat);
  if (!game || mySeat === null) return null;
  const targets = getSellTargets(game, mySeat);
  const beerAvailable = (tileId: string) => {
    const t = targets.find((x) => x.tileId === tileId);
    return t ? t.beerNeeded : 0;
  };
  return (
    <div>
      <h3 className="font-display text-xl font-bold text-brass-200 mb-3">💰 确认出售</h3>
      <div className="space-y-2 mb-4 max-h-60 overflow-y-auto nice-scroll">
        {plan.map((entry) => {
          const t = targets.find((x) => x.tileId === entry.tileId);
          if (!t) return null;
          const m = t.merchants.find((x) => x.id === entry.merchantId);
          return (
            <div key={entry.tileId} className="bg-ink-800 rounded-md px-3 py-2 border border-stone-700 text-sm">
              <div className="flex items-center gap-2">
                <span>{INDUSTRY_NAMES[t.industry].icon}</span>
                <b>{INDUSTRY_NAMES[t.industry].zh}</b>
                <span className="text-stone-500 text-xs">@{t.cityId}</span>
                <span className="flex-1" />
                <span className="text-xs text-stone-400">啤酒 ×{beerAvailable(entry.tileId)}</span>
              </div>
              <div className="text-xs text-stone-400 mt-1">
                商人：{m ? m.bonus : "（未指定）"}
                {entry.useMerchantBeer ? " · 用商人啤酒 ✓" : ""}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-stone-500 mb-3">出售后建筑翻面：获得收入（空格数），时代结束时计入 VP。啤酒从己方啤酒厂（任意位置）、相连的其他玩家啤酒厂或商人处消耗。</p>
      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="px-4 py-2 rounded bg-stone-700 hover:bg-stone-600">取消</button>
        <button onClick={() => onConfirm(plan)} className="px-4 py-2 rounded bg-emerald-700 hover:bg-emerald-600 font-bold">确认出售</button>
      </div>
    </div>
  );
}

function ScoreModal() {
  const game = useGame((s) => s.game);
  const closeModal = useGame((s) => s.closeModal);
  const leaveGame = useGame((s) => s.leaveGame);
  const openReplay = useGame((s) => s.openReplay);
  if (!game?.finalScores) return null;
  const scores = [...game.finalScores].sort((a, b) => b.totalVP - a.totalVP);
  const winnerIds = game.winnerIds ?? [];
  return (
    <div className="max-w-lg">
      <h3 className="font-display text-2xl font-black text-brass-200 mb-4 text-center">🏆 游戏结束</h3>
      <div className="space-y-2 mb-4">
        {scores.map((s, i) => {
          const isWinner = winnerIds.includes(s.player);
          const p = game.players[s.player];
          return (
            <div key={s.player} className={"rounded-md px-4 py-2.5 border " + (isWinner ? "border-brass-400 bg-brass-500/15" : "border-stone-700 bg-ink-800")}>
              <div className="flex items-center gap-2">
                <span className="text-stone-500 w-5">{i + 1}.</span>
                <span className="w-3 h-3 rounded-full" style={{ background: p.color }} />
                <span className="font-bold">{p.name}</span>
                {isWinner && <span className="text-brass-300 text-xs font-bold">👑 获胜</span>}
                <span className="flex-1" />
                <span className="font-display text-xl font-black text-brass-200">{s.totalVP} VP</span>
              </div>
              <div className="text-xs text-stone-400 mt-1 pl-7">
                连线 +{s.linkVP} · 建筑 +{s.industryVP} · 收入 {s.income} · 金钱 £{s.money}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-stone-500 mb-4 text-center">平局判定：先比收入，再比金钱。</p>
      <div className="flex gap-2 justify-center">
        <button onClick={() => openReplay()} className="px-4 py-2 rounded bg-stone-700 hover:bg-stone-600">查看回放</button>
        <button onClick={() => leaveGame()} className="px-6 py-2 rounded bg-brass-600 hover:bg-brass-500 text-ink-950 font-bold">返回大厅</button>
      </div>
    </div>
  );
}

function ReplayModal({ onClose }: { onClose: () => void }) {
  const history = useGame((s) => s.history);
  const replayIndex = useGame((s) => s.replayIndex);
  const setReplayIndex = useGame((s) => s.setReplayIndex);
  const idx = replayIndex ?? history.length - 1;
  return (
    <div className="max-w-lg">
      <h3 className="font-display text-xl font-bold text-brass-200 mb-3">🎬 回放</h3>
      <p className="text-xs text-stone-400 mb-3">拖动滑块逐步查看本局历史（共 {history.length} 个状态快照）。回放中仅查看，不能操作。</p>
      <input
        type="range"
        min={0}
        max={Math.max(0, history.length - 1)}
        value={idx}
        onChange={(e) => setReplayIndex(Number(e.target.value))}
        className="w-full accent-amber-500"
      />
      <div className="flex justify-between text-xs text-stone-500 mt-1 mb-4">
        <span>开局</span>
        <span>步骤 {idx + 1}/{history.length}</span>
        <span>当前</span>
      </div>
      <div className="flex gap-2 justify-end">
        <button onClick={() => setReplayIndex(Math.max(0, idx - 1))} className="px-3 py-1.5 rounded bg-stone-700 hover:bg-stone-600 text-sm">◀ 上一步</button>
        <button onClick={() => setReplayIndex(Math.min(history.length - 1, idx + 1))} className="px-3 py-1.5 rounded bg-stone-700 hover:bg-stone-600 text-sm">下一步 ▶</button>
        <button onClick={onClose} className="px-4 py-1.5 rounded bg-brass-600 hover:bg-brass-500 text-ink-950 font-bold text-sm">关闭</button>
      </div>
    </div>
  );
}

const helpText = `工业革命：伯明翰 · 网页版玩法简述

回合：每回合 2 个行动（运河时代第 1 轮为 1 个行动），每个行动需弃 1 张手牌；回合结束补牌至 8 张。

六种行动：
· 建造：用地点牌/行业牌/万能牌在对应城市建造工业建筑。地点牌可直接在牌面城市建造；行业牌需目标城市在你的网络内（你建有建筑或相邻连线的城市）。运河时代每城限 1 个建筑；铁路时代不限。
· 网络：运河时代花 £3 建 1 条运河；铁路时代花 £5 建 1 条铁路（耗 1 煤），或 £15 建 2 条（额外耗 1 啤酒）。连线必须与你的网络相邻。
· 开发：弃牌并耗铁移除玩家板上的低级建筑，解锁更高级建筑（带灯泡标记的陶器不能开发）。
· 出售：将已建的棉纺厂/制造厂/陶器翻面（需连接商人并消耗啤酒），获得收入；时代结束翻面建筑计 VP。
· 贷款：弃牌获得 £30，收入下降 3 级（最低 -10）。
· 侦察：弃 3 张牌，获得万能地点 + 万能行业各 1（手中有万能牌时不可）。
· 跳过：弃 1 张牌跳过行动。

煤/铁消耗：优先从相连的未翻面煤矿/铁厂免费获取，否则从市场购买（煤需连接市场图标；铁无需）。市场空时煤 £8/铁 £6。

时代结束：结算连线得分（按相邻地点中的连线图标计）与翻面建筑 VP；移除全部连线与 1 级建筑；商人啤酒补满；弃牌堆重洗为新牌库，每人补 8 张。

终局：铁路时代结束后总分最高者胜；平局依次比收入、金钱。`;