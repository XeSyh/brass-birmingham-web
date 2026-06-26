import type { MarketRow } from "../types.js";

// ============================================================
// Markets
// ============================================================

/** Coal market: 14 spaces, two per price £1-£7. Setup: 13 cubes (one £1 open). */
export const COAL_MARKET_PRICES = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7];
export const COAL_MARKET_INITIAL = 13;
export const COAL_EMPTY_PRICE = 8;

/** Iron market: 10 spaces, two per price £1-£5. Setup: 8 cubes (both £1 open). */
export const IRON_MARKET_PRICES = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5];
export const IRON_MARKET_INITIAL = 8;
export const IRON_EMPTY_PRICE = 6;

export function makeMarket(name: "coal" | "iron", prices: number[], initial: number, emptyPrice: number): MarketRow {
  return {
    name,
    slots: prices.map((price) => ({ price, qty: 0 })),
    emptyPrice,
  };
}

export function makeCoalMarket(): MarketRow {
  const m = makeMarket("coal", COAL_MARKET_PRICES, COAL_MARKET_INITIAL, COAL_EMPTY_PRICE);
  fillInitial(m, COAL_MARKET_INITIAL);
  return m;
}

export function makeIronMarket(): MarketRow {
  const m = makeMarket("iron", IRON_MARKET_PRICES, IRON_MARKET_INITIAL, IRON_EMPTY_PRICE);
  fillInitial(m, IRON_MARKET_INITIAL);
  return m;
}

function fillInitial(m: MarketRow, count: number) {
  // Setup: fill the more expensive spaces first, leaving cheap spaces open.
  for (let i = m.slots.length - 1; i >= 0 && count > 0; i--) {
    m.slots[i].qty = 1;
    count--;
  }
}

// ---------- market operations ----------

/** Total quantity in the market. */
export function marketTotal(m: MarketRow): number {
  return m.slots.reduce((s, x) => s + x.qty, 0);
}

/** Cheapest available price (or emptyPrice when empty). */
export function cheapestPrice(m: MarketRow): number {
  for (const s of m.slots) if (s.qty > 0) return s.price;
  return m.emptyPrice;
}

/** Most expensive occupied price (used when selling into the market). */
export function mostExpensiveOccupiedPrice(m: MarketRow): number {
  for (let i = m.slots.length - 1; i >= 0; i--) if (m.slots[i].qty > 0) return m.slots[i].price;
  return 0;
}

/**
 * Buy `qty` cubes from the market, cheapest first.
 * Returns the total cost. Falls back to emptyPrice when the market is empty.
 */
export function buyFromMarket(m: MarketRow, qty: number): number {
  let cost = 0;
  for (let i = 0; i < qty; i++) {
    let bought = false;
    for (let j = 0; j < m.slots.length; j++) {
      if (m.slots[j].qty > 0) {
        m.slots[j].qty--;
        cost += m.slots[j].price;
        bought = true;
        break;
      }
    }
    if (!bought) cost += m.emptyPrice;
  }
  return cost;
}

/**
 * Sell `qty` cubes into the market, most expensive spaces first.
 * Returns { sold, revenue } — unsold cubes stay on the tile.
 */
export function sellToMarket(m: MarketRow, qty: number): { sold: number; revenue: number } {
  let sold = 0;
  let revenue = 0;
  for (let i = m.slots.length - 1; i >= 0 && sold < qty; i--) {
    const space = m.slots[i];
    // each space holds at most 1 cube in the physical game
    if (space.qty === 0) {
      space.qty = 1;
      sold++;
      revenue += space.price;
    }
  }
  return { sold, revenue };
}
