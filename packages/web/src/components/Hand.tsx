import { useGame, selectCard, selectAction } from "../store/gameStore";
import { CITIES, MERCHANTS, FARMS, REGION_COLORS, INDUSTRY_COLORS, type IndustryType } from "@brass/core";

const INDUSTRY_CARD_ICONS: Record<string, string> = {
  coal: "⛏", iron: "⚙", cotton: "🧵", manufactured: "📦", pottery: "🏺", brewery: "🍺",
};

export default function Hand() {
  const game = useGame((s) => s.game);
  const mySeat = useGame((s) => s.mySeat);
  const action = useGame((s) => s.action);
  const selectedCardId = useGame((s) => s.selectedCardId);
  const replayIndex = useGame((s) => s.replayIndex);

  const view = replayIndex !== null ? useGame.getState().history[replayIndex] ?? game : game;
  if (!view || mySeat === null) return null;

  const isMyTurn = view.phase === "playing" && view.turnOrder[view.currentPlayer] === mySeat && replayIndex === null;
  const player = view.players[mySeat];
  const wildInHand = player.hand.some((c) => c.type === "wildLocation" || c.type === "wildIndustry");

  return (
    <div className="flex gap-1.5 overflow-x-auto nice-scroll pb-1 items-end h-[86px]">
      {player.hand.map((card) => {
        const selected = selectedCardId === card.id;
        const clickable = isMyTurn && (action === "build" || action === "network");
        const region = regionFor(card);
        const inds = cardIndustries(card);
        const strip = region
          ? { colors: [region.fill], border: region.border }
          : inds
          ? { colors: inds.map((t) => INDUSTRY_COLORS[t]), border: "#3a3f4a" }
          : null;
        return (
          <button
            key={card.id}
            onClick={() => {
              if (!clickable) return;
              selectCard(selected ? null : card.id);
            }}
            className={`relative w-16 h-[76px] shrink-0 rounded-md border-2 overflow-hidden flex flex-col items-center justify-center gap-0.5 transition-all ${
              selected
                ? "border-brass-400 bg-brass-500/20 shadow-glow"
                : clickable
                ? "border-stone-600 bg-ink-800 hover:border-stone-400 hover:-translate-y-0.5"
                : "border-stone-700 bg-ink-800/60"
            }`}
            title={cardLabel(card)}
          >
            {/* colored top strip: region color for location cards, industry
                color(s) for industry cards */}
            {strip && (
              <span className="absolute top-0 left-0 right-0 h-2.5 flex" style={{ borderBottom: `1px solid ${strip.border}` }}>
                {strip.colors.map((c, i) => (
                  <span key={i} className="h-full" style={{ background: c, width: `${100 / strip.colors.length}%` }} />
                ))}
              </span>
            )}
            <span className="text-lg leading-none mt-1">{cardIcon(card)}</span>
            <span
              className="text-[9px] font-bold leading-tight text-center px-0.5"
              style={region ? { color: region.fill } : inds ? { color: INDUSTRY_COLORS[inds[0]] } : undefined}
            >
              {cardTitle(card)}
            </span>
            <span className="text-[8px] text-stone-500 leading-none">{cardSub(card)}</span>
            {selected && <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-brass-400 text-ink-950 text-[10px] font-black flex items-center justify-center z-10">✓</span>}
          </button>
        );
      })}
      {wildInHand && (
        <div className="self-center text-[10px] text-amber-300/80 px-1 whitespace-nowrap">⚠ 手中有万能牌时不能侦察</div>
      )}
      {player.hand.length === 0 && (
        <div className="self-center text-xs text-stone-600 px-2">手牌为空{view.deck.length === 0 ? "（牌库已耗尽）" : ""}</div>
      )}
    </div>
  );
}

function cardIcon(c: any): string {
  switch (c.type) {
    case "location": return "🏙";
    case "industry": {
      const inds = cardIndustries(c) ?? [];
      if (inds.length === 0) return "🏭";
      return inds.map((t) => INDUSTRY_CARD_ICONS[t] ?? "🏭").join("");
    }
    case "wildLocation": return "⭐";
    case "wildIndustry": return "✨";
    default: return "🃏";
  }
}

/** Industry types of an industry card (single or dual), or null. */
export function cardIndustries(c: any): IndustryType[] | null {
  if (c.type !== "industry" || !c.industries || c.industries.length === 0) return null;
  return c.industries as IndustryType[];
}

function cardTitle(c: any): string {
  switch (c.type) {
    case "location": {
      const city = CITIES[c.city];
      return city ? city.nameZh : c.city;
    }
    case "industry": {
      const names: Record<string, string> = { coal: "煤", iron: "铁", cotton: "棉", manufactured: "制", pottery: "陶", brewery: "啤" };
      return (c.industries ?? []).map((t: string) => names[t] ?? t).join("/");
    }
    case "wildLocation": return "万能·地点";
    case "wildIndustry": return "万能·行业";
    default: return "";
  }
}

function cardSub(c: any): string {
  switch (c.type) {
    case "location": {
      const city = CITIES[c.city];
      if (!city) return c.city;
      const region = REGION_COLORS[city.region];
      return region ? region.label : city.name;
    }
    case "industry": return "行业牌";
    case "wildLocation": return "任意地点";
    case "wildIndustry": return "任意行业";
    default: return "";
  }
}

/** Region color of a location card (matches the board), or null. */
export function regionFor(c: any): { fill: string; border: string; label: string } | null {
  if (c.type !== "location") return null;
  const city = CITIES[c.city];
  if (!city) return null;
  return REGION_COLORS[city.region] ?? null;
}

export function cardLabel(c: any): string {
  return `${cardTitle(c)}（${cardSub(c)}）`;
}
