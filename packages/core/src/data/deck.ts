import type { Card, CardType } from "../types.js";
import { CITIES } from "./board.js";

// ============================================================
// Deck composition by player count (from physical components:
// 64 location+industry cards, 8 wild cards).
// 2 players: blue (Staffordshire) + teal (Derbyshire) location cards removed
// 3 players: teal (Derbyshire) location cards removed
// Some industry / dual cards are marked with player-count icons too.
// ============================================================

const LOCATION_COUNTS_4P: Record<string, number> = {
  belper: 2, derby: 3, leek: 2, stokeOnTrent: 3, stone: 2, uttoxeter: 2,
  stafford: 2, burtonOnTrent: 2, cannock: 2, tamworth: 1, walsall: 1,
  coalbrookdale: 3, dudley: 2, kidderminster: 2, wolverhampton: 2,
  worcester: 2, birmingham: 3, coventry: 3, nuneaton: 1, redditch: 1,
};

export const WILD_LOCATION_COUNT = 4;
export const WILD_INDUSTRY_COUNT = 4;

export interface DeckSpec {
  locationCounts: Record<string, number>;
  industry: { iron: number; coal: number; pottery: number; brewery: number };
  dualCottonManufacturer: number;
}

export function deckSpecFor(playerCount: number): DeckSpec {
  const locationCounts: Record<string, number> = {};
  for (const [city, n] of Object.entries(LOCATION_COUNTS_4P)) {
    const region = CITIES[city]?.region;
    if (playerCount === 2 && (region === "staffordshire" || region === "derbyshire")) continue;
    if (playerCount === 3 && region === "derbyshire") continue;
    locationCounts[city] = n;
  }
  if (playerCount === 2) {
    return { locationCounts, industry: { iron: 4, coal: 2, pottery: 2, brewery: 5 }, dualCottonManufacturer: 0 };
  }
  if (playerCount === 3) {
    return { locationCounts, industry: { iron: 4, coal: 2, pottery: 2, brewery: 5 }, dualCottonManufacturer: 6 };
  }
  return { locationCounts, industry: { iron: 4, coal: 3, pottery: 3, brewery: 5 }, dualCottonManufacturer: 8 };
}

let cardSeq = 0;

export function buildDeck(playerCount: number): Card[] {
  const spec = deckSpecFor(playerCount);
  const cards: Card[] = [];
  const add = (type: CardType, city?: string, industries?: string[]) => {
    cards.push({ id: `card-${cardSeq++}`, type, city, industries: industries as any });
  };
  for (const [city, n] of Object.entries(spec.locationCounts)) {
    for (let i = 0; i < n; i++) add("location", city);
  }
  for (let i = 0; i < spec.industry.iron; i++) add("industry", undefined, ["iron"]);
  for (let i = 0; i < spec.industry.coal; i++) add("industry", undefined, ["coal"]);
  for (let i = 0; i < spec.industry.pottery; i++) add("industry", undefined, ["pottery"]);
  for (let i = 0; i < spec.industry.brewery; i++) add("industry", undefined, ["brewery"]);
  for (let i = 0; i < spec.dualCottonManufacturer; i++) add("industry", undefined, ["cotton", "manufactured"]);
  return cards;
}

export function buildWildLocationPile(): Card[] {
  const out: Card[] = [];
  for (let i = 0; i < WILD_LOCATION_COUNT; i++) out.push({ id: `wildloc-${cardSeq++}`, type: "wildLocation" });
  return out;
}

export function buildWildIndustryPile(): Card[] {
  const out: Card[] = [];
  for (let i = 0; i < WILD_INDUSTRY_COUNT; i++) out.push({ id: `wildind-${cardSeq++}`, type: "wildIndustry" });
  return out;
}

/** Short human label for a card. */
export function cardLabel(card: Card): string {
  switch (card.type) {
    case "location": return `地点·${card.city}`;
    case "industry": return `行业·${(card.industries ?? []).join("+")}`;
    case "wildLocation": return "万能·地点";
    case "wildIndustry": return "万能·行业";
  }
}
