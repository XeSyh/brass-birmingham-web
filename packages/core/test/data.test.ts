import { describe, expect, it } from "vitest";
import { CITIES, CONNECTIONS, MERCHANTS, FARMS, ALL_LOCATIONS, REGION_COLORS } from "../src/data/board.js";
import { TILE_DEFS, buildTileStack, INDUSTRY_ORDER, PRODUCER, SELLABLE } from "../src/data/industries.js";
import { COAL_MARKET_PRICES, IRON_MARKET_PRICES, COAL_MARKET_INITIAL, IRON_MARKET_INITIAL, makeCoalMarket, makeIronMarket, marketTotal } from "../src/data/markets.js";
import { deckSpecFor, WILD_INDUSTRY_COUNT, WILD_LOCATION_COUNT } from "../src/data/deck.js";
import { incomeLevelFromSpace, incomeHighestSpaceOfLevel, advanceIncomeSpaces, loanNewSpace, INITIAL_MONEY, INITIAL_INCOME_SPACE, MAX_INCOME_SPACE } from "../src/data/income.js";
import type { IndustryType } from "../src/types.js";

describe("board data model integrity", () => {
  it("every city has 1-4 slots, all with valid industry icons", () => {
    const valid = new Set(INDUSTRY_ORDER);
    for (const city of Object.values(CITIES)) {
      expect(city.slots.length).toBeGreaterThanOrEqual(1);
      expect(city.slots.length).toBeLessThanOrEqual(4);
      for (const slot of city.slots) {
        expect(slot.length).toBeGreaterThanOrEqual(1);
        expect(slot.length).toBeLessThanOrEqual(2);
        for (const t of slot) expect(valid.has(t)).toBe(true);
      }
    }
  });

  it("every industry appears on the board and every region has cities", () => {
    const present = new Set<IndustryType>();
    for (const city of Object.values(CITIES)) {
      for (const slot of city.slots) for (const t of slot) present.add(t);
    }
    expect(present.size).toBe(6); // all six industries are buildable somewhere
    expect(Object.keys(REGION_COLORS).length).toBe(5);
    for (const region of Object.keys(REGION_COLORS)) {
      expect(Object.values(CITIES).some((c) => c.region === region)).toBe(true);
    }
  });

  it("every connection references real endpoints and is unique", () => {
    const all = new Set(ALL_LOCATIONS);
    const ids = new Set<string>();
    for (const conn of CONNECTIONS) {
      expect(all.has(conn.a)).toBe(true);
      expect(all.has(conn.b)).toBe(true);
      expect(ids.has(conn.id)).toBe(false);
      ids.add(conn.id);
      expect(conn.canal || conn.rail).toBe(true); // at least one line type
      if (conn.viaBrewery) expect(conn.viaBrewery in FARMS).toBe(true);
    }
    // every city is reachable in at least one era (connected graph)
    const adj = new Map<string, string[]>();
    for (const conn of CONNECTIONS) {
      for (const key of [conn.canal ? "c" : "", conn.rail ? "r" : ""]) {
        if (!key) continue;
        for (const [a, b] of [[conn.a, conn.b], [conn.b, conn.a]]) {
          const list = adj.get(key + a) ?? [];
          list.push(b);
          adj.set(key + a, list);
        }
      }
    }
    // the rail network must reach every city; the canal network must reach
    // every city except those that only have rail lines (e.g. Uttoxeter)
    const railOnly = new Set<string>();
    for (const conn of CONNECTIONS) {
      if (!conn.canal) {
        railOnly.add(conn.a);
        railOnly.add(conn.b);
      }
    }
    for (const era of ["c", "r"]) {
      const seen = new Set<string>([era + Object.keys(CITIES)[0]]);
      const queue = [...seen];
      while (queue.length) {
        const cur = queue.shift()!;
        for (const n of adj.get(cur) ?? []) {
          if (!seen.has(era + n)) { seen.add(era + n); queue.push(era + n); }
        }
      }
      for (const cityId of Object.keys(CITIES)) {
        if (era === "c" && railOnly.has(cityId)) continue;
        expect(seen.has(era + cityId), `${era} network must reach ${cityId}`).toBe(true);
      }
    }
  });

  it("merchant definitions are consistent", () => {
    for (const m of Object.values(MERCHANTS)) {
      expect(m.slots).toBeGreaterThan(0);
      expect([2, 3, 4]).toContain(m.minPlayers);
      expect(["vp", "money", "income", "develop"]).toContain(m.bonusType);
    }
    // total slots = 9 (one merchant tile per slot in a 4p game)
    expect(Object.values(MERCHANTS).reduce((s, m) => s + m.slots, 0)).toBe(9);
  });
});

describe("industry tile data integrity", () => {
  it("tile stacks match the physical component counts (45 per player)", () => {
    let total = 0;
    for (const type of INDUSTRY_ORDER) {
      const stack = buildTileStack(type);
      expect(stack.length).toBeGreaterThan(0);
      total += stack.length;
      // levels are non-decreasing in the stack
      for (let i = 1; i < stack.length; i++) {
        expect(stack[i].level).toBeGreaterThanOrEqual(stack[i - 1].level);
      }
    }
    expect(total).toBe(45);
  });

  it("production tiles have cubes; sellable tiles have beer costs; no cross-contamination", () => {
    for (const t of TILE_DEFS) {
      if (PRODUCER.includes(t.type)) {
        expect(t.cubes).toBeGreaterThan(0);
        expect(t.beerCost).toBe(0);
      } else {
        expect(t.cubes).toBe(0);
        // sellable tiles may need 0, 1 or 2 beer (manufactured L3/L7 need none)
        if (SELLABLE.includes(t.type)) expect(t.beerCost).toBeGreaterThanOrEqual(0);
      }
      // every tile is buildable in at least one era
      expect(t.canalEra || t.railEra).toBe(true);
    }
  });

  it("level-1 tiles (except pottery) are canal-only; pottery L5 & brewery L4 are rail-only", () => {
    for (const type of INDUSTRY_ORDER) {
      const l1 = TILE_DEFS.find((t) => t.type === type && t.level === 1)!;
      if (type === "pottery") {
        expect(l1.railEra).toBe(true);
      } else {
        expect(l1.railEra).toBe(false);
        expect(l1.canalEra).toBe(true);
      }
    }
    expect(TILE_DEFS.find((t) => t.type === "pottery" && t.level === 5)!.canalEra).toBe(false);
    expect(TILE_DEFS.find((t) => t.type === "brewery" && t.level === 4)!.canalEra).toBe(false);
  });

  it("pottery lightbulb tiles are exactly L1 and L3", () => {
    const locked = TILE_DEFS.filter((t) => t.type === "pottery" && !t.developable).map((t) => t.level);
    expect(locked.sort()).toEqual([1, 3]);
  });
});

describe("market data integrity", () => {
  it("coal market: 14 slots, prices £1-7 twice each; setup fills 13 (one £1 open)", () => {
    expect(COAL_MARKET_PRICES).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
    expect(COAL_MARKET_INITIAL).toBe(13);
    const m = makeCoalMarket();
    expect(marketTotal(m)).toBe(13);
    // the open space must be one of the £1 slots
    const open = m.slots.filter((s) => s.qty === 0);
    expect(open).toHaveLength(1);
    expect(open[0].price).toBe(1);
  });

  it("iron market: 10 slots, prices £1-5 twice each; setup fills 8 (both £1 open)", () => {
    expect(IRON_MARKET_PRICES).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(IRON_MARKET_INITIAL).toBe(8);
    const m = makeIronMarket();
    expect(marketTotal(m)).toBe(8);
    const open = m.slots.filter((s) => s.qty === 0);
    expect(open).toHaveLength(2);
    expect(open.every((s) => s.price === 1)).toBe(true);
  });
});

describe("deck composition integrity", () => {
  it("4-player deck totals exactly 64 location+industry cards", () => {
    const s = deckSpecFor(4);
    const loc = Object.values(s.locationCounts).reduce((a, b) => a + b, 0);
    const ind = s.industry.iron + s.industry.coal + s.industry.pottery + s.industry.brewery;
    expect(loc + ind + s.dualCottonManufacturer).toBe(64);
    expect(WILD_LOCATION_COUNT).toBe(4);
    expect(WILD_INDUSTRY_COUNT).toBe(4);
  });

  it("2p removes blue+teal cities; 3p removes teal only", () => {
    const s2 = deckSpecFor(2);
    const s3 = deckSpecFor(3);
    const s4 = deckSpecFor(4);
    for (const cityId of Object.keys(CITIES)) {
      const region = CITIES[cityId].region;
      const in2 = cityId in s2.locationCounts;
      const in3 = cityId in s3.locationCounts;
      const in4 = cityId in s4.locationCounts;
      if (region === "derbyshire") { expect(in2).toBe(false); expect(in3).toBe(false); expect(in4).toBe(true); }
      else if (region === "staffordshire") { expect(in2).toBe(false); expect(in3).toBe(true); expect(in4).toBe(true); }
      else { expect(in2).toBe(true); expect(in3).toBe(true); expect(in4).toBe(true); }
    }
  });
});

describe("income track integrity", () => {
  it("space -> level -> space round-trips at level boundaries", () => {
    for (const space of [0, 5, 10, 11, 20, 30, 31, 45, 60, 61, 80, 96, 97, 99]) {
      const level = incomeLevelFromSpace(space);
      const top = incomeHighestSpaceOfLevel(level);
      expect(top).toBeGreaterThanOrEqual(space);
      expect(incomeLevelFromSpace(top)).toBe(level);
      expect(advanceIncomeSpaces(space, 0)).toBe(space);
    }
    expect(advanceIncomeSpaces(99, 5)).toBe(MAX_INCOME_SPACE);
    expect(loanNewSpace(10)).toBe(7); // level 0 -> -3
    expect(loanNewSpace(0)).toBeNull(); // -10 floor
  });

  it("starting setup constants", () => {
    expect(INITIAL_MONEY).toBe(17);
    expect(INITIAL_INCOME_SPACE).toBe(10);
    expect(incomeLevelFromSpace(INITIAL_INCOME_SPACE)).toBe(0);
  });
});
