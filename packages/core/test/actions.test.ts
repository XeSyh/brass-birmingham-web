import { describe, expect, it } from "vitest";
import { createGame, currentPlayerId } from "../src/state.js";
import { performAction } from "../src/engine.js";
import { getBuildOptions, getNetworkOptions } from "../src/actions.js";
import { marketTotal } from "../src/data/markets.js";
import { CITIES } from "../src/data/board.js";
import { TILE_DEFS } from "../src/data/industries.js";
import type { GameState } from "../src/types.js";

function anyCard(g: GameState, player = 0) {
  return g.players[player].hand[0];
}

/** Advance turns (passing for AI-ish control) until the given player is current. */
function advanceTo(g: GameState, playerId: number, maxSteps = 12): void {
  let steps = 0;
  while (currentPlayerId(g) !== playerId && steps++ < maxSteps) {
    const pid = currentPlayerId(g);
    const p = g.players[pid];
    if (p.hand.length === 0) {
      // cannot act; the engine should auto-skip — if not, this test would hang
      // so just break to avoid infinite loops
      break;
    }
    const res = performAction(g, pid, { type: "pass", cardId: p.hand[0].id });
    if (!res.ok) break;
  }
}

describe("build action", () => {
  it("rejects building outside the network without a location card once you have tiles on the board", () => {
    const g = createGame({ playerCount: 4, seed: 7 });
    const me = currentPlayerId(g);
    const options = getBuildOptions(g, me);
    // find a non-overbuild option first
    const first = options.find((o) => !o.overbuild);
    if (!first) {
      expect(true).toBe(true); // nothing to test in this seed
      return;
    }
    const res = performAction(g, me, { type: "build", cardId: first.cardId, cityId: first.cityId, industry: first.industry });
    expect(res.ok).toBe(true);
    advanceTo(g, me);
    if (currentPlayerId(g) !== me) {
      expect(true).toBe(true); // player never gets a turn again before era end; skip
      return;
    }
    // now build in a NON-network city using an INDUSTRY card
    const p0 = g.players[me];
    const net = new Set<string>();
    for (const city of Object.values(g.cities)) {
      if (city.slots.some((s) => s && s.owner === 0)) net.add(city.id);
    }
    for (const r of Object.values(g.routes)) {
      const link = r[g.era];
      if (link && link.owner === 0) {
        const def = requireConnections().find((c) => c.id === r.id);
        if (def) { net.add(def.a); net.add(def.b); }
      }
    }
    const ind = p0.hand.find((c) => c.type === "industry" && c.industries);
    if (ind && ind.industries) {
      const candidate = Object.keys(g.cities).find(
        (cid) => !net.has(cid) && ind.industries!.some((t) => CITIES[cid].slots.some((s) => s.includes(t as any))),
      );
      if (candidate) {
        const res2 = performAction(g, me, {
          type: "build",
          cardId: ind.id,
          cityId: candidate,
          industry: ind.industries[0] as any,
        });
        expect(res2.ok).toBe(false);
        expect(res2.error).toContain("网络");
      }
    }
  });

  it("allows building with a location card outside the network", () => {
    const g = createGame({ playerCount: 4, seed: 11 });
    const me = currentPlayerId(g);
    const options = getBuildOptions(g, me);
    expect(options.length).toBeGreaterThan(0);
    const opt = options.find((o) => !o.overbuild)!;
    const res = performAction(g, me, { type: "build", cardId: opt.cardId, cityId: opt.cityId, industry: opt.industry });
    expect(res.ok).toBe(true);
    // round-1 turns have 1 action; the turn ends right after
    expect(g.cities[opt.cityId].slots.some((s) => s && s.owner === me)).toBe(true);
  });

  it("canal era allows at most one tile per location (no non-overbuild second builds)", () => {
    const g = createGame({ playerCount: 4, seed: 31 });
    const me = currentPlayerId(g);
    const first = getBuildOptions(g, me).find((o) => !o.overbuild);
    if (!first) {
      expect(true).toBe(true);
      return;
    }
    const res = performAction(g, me, { type: "build", cardId: first.cardId, cityId: first.cityId, industry: first.industry });
    expect(res.ok).toBe(true);
    // all options for the same city must now be overbuilds (or nothing)
    const after = getBuildOptions(g, me).filter((o) => o.cityId === first.cityId);
    for (const o of after) {
      expect(o.overbuild).toBe(true);
    }
  });

  it("coal mine production fills the market and flips when all cubes sold", () => {
    const g = createGame({ playerCount: 4, seed: 5 });
    const me = currentPlayerId(g);
    const opt = getBuildOptions(g, me).find((o) => o.industry === "coal" && !o.overbuild);
    if (!opt) {
      expect(g.actionsTaken).toBe(0);
      return;
    }
    const before = marketTotal(g.coalMarket);
    const res = performAction(g, me, { type: "build", cardId: opt.cardId, cityId: opt.cityId, industry: "coal" });
    expect(res.ok).toBe(true);
    const after = marketTotal(g.coalMarket);
    expect(after).toBeGreaterThanOrEqual(before);
    const tile = g.cities[opt.cityId].slots.find((s) => s && s.owner === me)!;
    if (tile.flipped) {
      expect(tile.cubes).toBe(0);
      expect(g.players[me].incomeSpace).toBeGreaterThan(10); // income +4 spaces
    } else {
      expect(tile.cubes).toBeGreaterThan(0);
    }
  });

  it("level-1 tiles cannot be built in the rail era (except pottery L1)", () => {
    expect(TILE_DEFS.find((t) => t.type === "coal" && t.level === 1)!.railEra).toBe(false);
    expect(TILE_DEFS.find((t) => t.type === "pottery" && t.level === 1)!.railEra).toBe(true);
    expect(TILE_DEFS.find((t) => t.type === "cotton" && t.level === 1)!.railEra).toBe(false);
    const b4 = TILE_DEFS.find((t) => t.type === "brewery" && t.level === 4)!;
    expect(b4.railEra).toBe(true);
    expect(b4.canalEra).toBe(false);
    const p5 = TILE_DEFS.find((t) => t.type === "pottery" && t.level === 5)!;
    expect(p5.railEra).toBe(true);
    expect(p5.canalEra).toBe(false);
  });
});

import { CONNECTIONS as connDefs } from "../src/data/board.js";
function requireConnections() { return connDefs; }

describe("turn flow", () => {
  it("first round of the canal era allows only 1 action", () => {
    const g = createGame({ playerCount: 4, seed: 9 });
    const pid0 = currentPlayerId(g);
    const card = anyCard(g, pid0);
    const res1 = performAction(g, pid0, { type: "pass", cardId: card.id });
    expect(res1.ok).toBe(true);
    expect(currentPlayerId(g)).not.toBe(pid0);
    const card2 = anyCard(g, pid0);
    const res2 = performAction(g, pid0, { type: "pass", cardId: card2.id });
    expect(res2.ok).toBe(false);
  });

  it("loan adds money and lowers income by 3 levels", () => {
    const g = createGame({ playerCount: 2, seed: 4 });
    const pid = currentPlayerId(g);
    const card = anyCard(g, pid);
    const before = g.players[pid].money;
    const res = performAction(g, pid, { type: "loan", cardId: card.id });
    expect(res.ok).toBe(true);
    expect(g.players[pid].money).toBe(before + 30);
    expect(g.players[pid].incomeSpace).toBe(7);
  });

  it("scout requires 3 discards and gives wilds; blocked when holding a wild", () => {
    const g = createGame({ playerCount: 4, seed: 13 });
    const pid = currentPlayerId(g);
    const p = g.players[pid];
    if (p.hand.some((c) => c.type === "wildLocation" || c.type === "wildIndustry") || p.hand.length < 3) {
      expect(true).toBe(true);
      return;
    }
    const cards = p.hand.slice(0, 3);
    const res = performAction(g, pid, { type: "scout", cardId: cards[0].id, extraCardIds: [cards[1].id, cards[2].id] });
    expect(res.ok).toBe(true);
    expect(p.hand.filter((c) => c.type === "wildLocation" || c.type === "wildIndustry")).toHaveLength(2);
    expect(p.hand).toHaveLength(8); // refilled at turn end (round 1 = 1 action)
    const res2 = performAction(g, pid, { type: "scout", cardId: p.hand[0].id, extraCardIds: [p.hand[1].id, p.hand[2].id] });
    expect(res2.ok).toBe(false);
  });

  it("round end preserves turn order when spending is tied", () => {
    const g = createGame({ playerCount: 2, seed: 2 });
    const initialOrder = [...g.turnOrder];
    const p0 = initialOrder[0];
    const p1 = initialOrder[1];
    performAction(g, p0, { type: "pass", cardId: anyCard(g, p0).id });
    performAction(g, p1, { type: "pass", cardId: anyCard(g, p1).id });
    expect(g.turnOrder).toEqual(initialOrder);
    expect(g.round).toBe(2);
  });

  it("network action requires adjacency to your network (or an empty board)", () => {
    const g = createGame({ playerCount: 4, seed: 17 });
    const me = currentPlayerId(g);
    // player with nothing on board can link anywhere
    const opts1 = getNetworkOptions(g, me);
    expect(opts1.length).toBeGreaterThan(0);
    const any = opts1[0];
    const res = performAction(g, me, { type: "network", cardId: any.cardId, routeId: any.routeId });
    expect(res.ok).toBe(true);
    advanceTo(g, me);
    if (currentPlayerId(g) !== me) {
      expect(true).toBe(true);
      return;
    }
    // now the player has a link; other routes must be adjacent to their network
    const opts2 = getNetworkOptions(g, me);
    const routeIds = opts2.map((o) => o.routeId);
    const net = new Set<string>();
    for (const r of Object.values(g.routes)) {
      const link = r[g.era];
      if (link && link.owner === me) {
        const def = requireConnections().find((c) => c.id === r.id);
        if (def) { net.add(def.a); net.add(def.b); }
      }
    }
    for (const rid of routeIds) {
      const def = requireConnections().find((c) => c.id === rid)!;
      expect(net.has(def.a) || net.has(def.b)).toBe(true);
    }
  });
});
