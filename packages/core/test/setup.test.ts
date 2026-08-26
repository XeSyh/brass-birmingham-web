import { describe, expect, it } from "vitest";
import { createGame } from "../src/state.js";
import { deckSpecFor, buildDeck } from "../src/data/deck.js";
import { COAL_MARKET_PRICES, IRON_MARKET_PRICES, marketTotal } from "../src/data/markets.js";
import { tileDefsFor } from "../src/data/industries.js";
import { CITIES, CONNECTIONS, MERCHANT_LIST } from "../src/data/board.js";
import { incomeLevelFromSpace, loanNewSpace, incomeHighestSpaceOfLevel } from "../src/data/income.js";

describe("game setup", () => {
  it("creates a 4-player game with correct initial values", () => {
    const g = createGame({ playerCount: 4, seed: 42 });
    expect(g.players).toHaveLength(4);
    for (const p of g.players) {
      expect(p.money).toBe(17);
      expect(p.hand).toHaveLength(8);
      expect(p.discard).toHaveLength(1);
      expect(p.incomeSpace).toBe(10);
      expect(p.vp).toBe(0);
      expect(p.linksLeft).toBe(14);
      expect(p.spent).toBe(0);
    }
    // turn order is a permutation
    expect([...g.turnOrder].sort()).toEqual([0, 1, 2, 3]);
    // markets
    expect(marketTotal(g.coalMarket)).toBe(13);
    expect(marketTotal(g.ironMarket)).toBe(8);
    // deck
    expect(g.deck.length + 32 + 4).toBe(64); // dealt hands + discard piles
    // wild piles
    expect(g.wildLocationPile).toHaveLength(4);
    expect(g.wildIndustryPile).toHaveLength(4);
  });

  it("merchant slots depend on player count", () => {
    const g2 = createGame({ playerCount: 2, seed: 1 });
    expect(g2.merchants).toHaveLength(1 + 2 + 2); // Shrewsbury + Gloucester + Oxford
    const g3 = createGame({ playerCount: 3, seed: 1 });
    expect(g3.merchants).toHaveLength(1 + 2 + 2 + 2); // + Warrington
    const g4 = createGame({ playerCount: 4, seed: 1 });
    expect(g4.merchants).toHaveLength(1 + 2 + 2 + 2 + 2); // + Nottingham
    // blank tiles have no beer
    for (const g of [g2, g3, g4]) {
      for (const m of g.merchants) {
        expect(m.hasBeer).toBe(m.tile.buys !== "blank");
      }
    }
  });

  it("deck composition matches the 64-card total", () => {
    expect(buildDeck(4)).toHaveLength(64);
    const d2 = buildDeck(2);
    const d3 = buildDeck(3);
    expect(d2.length).toBeLessThan(d3.length);
    expect(d3.length).toBeLessThan(64);
    // 2p removes blue+teal cities
    for (const c of d2) {
      if (c.type === "location") {
        const region = CITIES[c.city!].region;
        expect(["derbyshire", "staffordshire"]).not.toContain(region);
      }
    }
    // 3p removes teal (derbyshire) but keeps blue (staffordshire)
    const hasLeek = d3.some((c) => c.type === "location" && c.city === "leek");
    const hasDerby = d3.some((c) => c.type === "location" && c.city === "derby");
    expect(hasLeek).toBe(true);
    expect(hasDerby).toBe(false);
  });

  it("market prices arrays are as designed", () => {
    expect(COAL_MARKET_PRICES).toHaveLength(14);
    expect(IRON_MARKET_PRICES).toHaveLength(10);
  });

  it("tile stacks have the physical counts", () => {
    expect(tileDefsFor("coal").reduce((s, t) => s + t.count, 0)).toBe(7);
    expect(tileDefsFor("iron").reduce((s, t) => s + t.count, 0)).toBe(4);
    expect(tileDefsFor("cotton").reduce((s, t) => s + t.count, 0)).toBe(11);
    expect(tileDefsFor("manufactured").reduce((s, t) => s + t.count, 0)).toBe(11);
    expect(tileDefsFor("pottery").reduce((s, t) => s + t.count, 0)).toBe(5);
    expect(tileDefsFor("brewery").reduce((s, t) => s + t.count, 0)).toBe(7);
    // pottery L1/L3 not developable
    expect(tileDefsFor("pottery").find((t) => t.level === 1)!.developable).toBe(false);
    expect(tileDefsFor("pottery").find((t) => t.level === 3)!.developable).toBe(false);
  });

  it("board has 20 cities, 5 merchant locations and 39 connections", () => {
    expect(Object.keys(CITIES)).toHaveLength(20);
    expect(MERCHANT_LIST).toHaveLength(5);
    expect(CONNECTIONS).toHaveLength(39);
  });

  it("income track mapping is consistent", () => {
    expect(incomeLevelFromSpace(10)).toBe(0);
    expect(incomeLevelFromSpace(11)).toBe(1);
    expect(incomeLevelFromSpace(30)).toBe(10);
    expect(incomeLevelFromSpace(99)).toBe(30);
    expect(incomeLevelFromSpace(0)).toBe(-10);
    // loan: space 10 (level 0) - 3 levels -> level -3 -> space 7
    expect(loanNewSpace(10)).toBe(7);
    expect(incomeHighestSpaceOfLevel(30)).toBe(99);
    // loan below -10 not allowed
    expect(loanNewSpace(0)).toBeNull();
  });

  it("all city slots reference valid industry types and every route endpoints exist", () => {
    const valid = ["coal", "iron", "cotton", "manufactured", "pottery", "brewery"];
    for (const city of Object.values(CITIES)) {
      for (const slot of city.slots) {
        for (const t of slot) expect(valid).toContain(t);
      }
    }
    const all = new Set([...Object.keys(CITIES), ...MERCHANT_LIST.map((m) => m.id), "northern", "southern"]);
    for (const c of CONNECTIONS) {
      expect(all.has(c.a)).toBe(true);
      expect(all.has(c.b)).toBe(true);
    }
  });
});
