import type { IndustryType, TileDef } from "../types.js";

// ============================================================
// Industry tile data — transcribed from the physical components
// (verified against TTS mod data and the Steam digital game dump).
// count = copies of this tile per player (stacks on the player mat).
// ============================================================

export const INDUSTRY_ORDER: IndustryType[] = [
  "coal", "iron", "cotton", "manufactured", "pottery", "brewery",
];

export const INDUSTRY_NAMES: Record<IndustryType, { en: string; zh: string; icon: string }> = {
  coal:        { en: "Coal Mine",       zh: "煤矿",   icon: "⛏️" },
  iron:        { en: "Iron Works",      zh: "铁厂",   icon: "⚙️" },
  cotton:      { en: "Cotton Mill",     zh: "棉纺厂", icon: "🧵" },
  manufactured:{ en: "Manufacturer",    zh: "制造厂", icon: "📦" },
  pottery:     { en: "Pottery",         zh: "陶器厂", icon: "🏺" },
  brewery:     { en: "Brewery",         zh: "啤酒厂", icon: "🍺" },
};

export const INDUSTRY_COLORS: Record<IndustryType, string> = {
  coal:         "#4a4a4a",
  iron:         "#c96f0a",
  cotton:       "#e8d5b7",
  manufactured: "#8b6914",
  pottery:      "#b3453e",
  brewery:      "#d4a017",
};

export const SELLABLE: IndustryType[] = ["cotton", "manufactured", "pottery"];
export const PRODUCER: IndustryType[] = ["coal", "iron", "brewery"];

const T = (
  type: IndustryType, level: number, cost: number,
  coalCost: number, ironCost: number, beerCost: number,
  vp: number, income: number, linkVP: number, cubes: number,
  canalEra: boolean, railEra: boolean, developable: boolean, count: number,
): TileDef => ({ type, level, cost, coalCost, ironCost, beerCost, vp, income, linkVP, cubes, canalEra, railEra, developable, count });

// Levels/costs/income/VP from the physical tiles:
export const TILE_DEFS: TileDef[] = [
  // ---- Coal mines: 7 tiles per player ----
  T("coal", 1, 5, 0, 0, 0, 1, 4, 2, 2, true,  false, true, 1),
  T("coal", 2, 7, 0, 0, 0, 2, 7, 1, 3, true,  true,  true, 2),
  T("coal", 3, 8, 0, 1, 0, 3, 6, 1, 4, true,  true,  true, 2),
  T("coal", 4, 10, 0, 1, 0, 4, 5, 1, 5, true,  true,  true, 2),
  // ---- Iron works: 4 tiles ----
  T("iron", 1, 5, 1, 0, 0, 3, 3, 1, 4, true,  false, true, 1),
  T("iron", 2, 7, 1, 0, 0, 5, 3, 1, 4, true,  true,  true, 1),
  T("iron", 3, 9, 1, 0, 0, 7, 2, 1, 5, true,  true,  true, 1),
  T("iron", 4, 12, 1, 0, 0, 9, 1, 1, 6, true,  true,  true, 1),
  // ---- Cotton mills: 11 tiles ----
  T("cotton", 1, 12, 0, 0, 1, 5, 5, 1, 0, true,  false, true, 3),
  T("cotton", 2, 14, 1, 0, 1, 5, 4, 2, 0, true,  true,  true, 2),
  T("cotton", 3, 16, 1, 1, 1, 9, 3, 1, 0, true,  true,  true, 3),
  T("cotton", 4, 18, 1, 1, 1, 12, 2, 1, 0, true,  true,  true, 3),
  // ---- Manufacturers: 11 tiles ----
  T("manufactured", 1, 8, 1, 0, 1, 3, 5, 2, 0, true,  false, true, 1),
  T("manufactured", 2, 10, 0, 1, 1, 5, 1, 1, 0, true,  true,  true, 2),
  T("manufactured", 3, 12, 2, 0, 0, 4, 4, 0, 0, true,  true,  true, 1),
  T("manufactured", 4, 8, 0, 1, 1, 3, 6, 1, 0, true,  true,  true, 1),
  T("manufactured", 5, 16, 1, 0, 2, 8, 2, 2, 0, true,  true,  true, 2),
  T("manufactured", 6, 20, 0, 0, 1, 7, 6, 1, 0, true,  true,  true, 1),
  T("manufactured", 7, 16, 1, 1, 0, 9, 4, 0, 0, true,  true,  true, 1),
  T("manufactured", 8, 20, 0, 2, 1, 11, 1, 1, 0, true,  true,  true, 2),
  // ---- Potteries: 5 tiles (L1/L3 have the lightbulb icon) ----
  T("pottery", 1, 17, 0, 1, 1, 10, 5, 1, 0, true,  true,  false, 1),
  T("pottery", 2, 0, 1, 0, 1, 1, 1, 1, 0, true,  true,  true, 1),
  T("pottery", 3, 22, 2, 0, 2, 11, 5, 1, 0, true,  true,  false, 1),
  T("pottery", 4, 0, 1, 0, 1, 1, 1, 1, 0, true,  true,  true, 1),
  T("pottery", 5, 24, 2, 0, 2, 20, 5, 1, 0, false, true,  true, 1),
  // ---- Breweries: 7 tiles (beer barrels: 1 canal era / 2 rail era) ----
  T("brewery", 1, 5, 0, 1, 0, 4, 4, 2, 1, true,  false, true, 2),
  T("brewery", 2, 7, 0, 1, 0, 5, 5, 2, 1, true,  true,  true, 2),
  T("brewery", 3, 9, 0, 1, 0, 7, 5, 2, 1, true,  true,  true, 2),
  T("brewery", 4, 9, 0, 1, 0, 10, 5, 2, 2, false, true,  true, 1),
];

export function tileDefsFor(type: IndustryType): TileDef[] {
  return TILE_DEFS.filter((t) => t.type === type).sort((a, b) => a.level - b.level);
}

/** Build a player's tile stack: copies expanded in level order. */
export function buildTileStack(type: IndustryType): TileDef[] {
  const out: TileDef[] = [];
  for (const def of tileDefsFor(type)) {
    for (let i = 0; i < def.count; i++) out.push(def);
  }
  return out;
}
