import type { ActionPayload, GameState, IndustryType, SellPlanEntry } from "./types.js";
import { CONNECTIONS, CITIES, isCity, isFarm, locationName } from "./data/board.js";
import { INDUSTRY_NAMES, SELLABLE } from "./data/industries.js";
import { beerSources, connectedLocations, findTileById, networkOf, nextUnusedTile } from "./state.js";
import { getBuildOptions, getDevelopableTypes, getNetworkOptions, getSellTargets, incomeLevelOf, planResources, type BuildOption, type NetworkOption } from "./actions.js";
import { currentPlayerId, actionsPerTurn } from "./state.js";

// ============================================================
// Greedy heuristic AI
// ============================================================

export interface AiChoice {
  payload: ActionPayload | null;
  label: string;
}

/** Pick the next action for an AI player (or null if nothing can be done). */
export function aiChooseAction(state: GameState, playerId: number, rng: () => number = Math.random): AiChoice {
  const player = state.players[playerId];
  const candidates: { score: number; payload: ActionPayload; label: string }[] = [];
  const actionsLeft = actionsPerTurn(state) - state.actionsTaken;

  // ---------- BUILD ----------
  for (const opt of getBuildOptions(state, playerId)) {
    candidates.push({ score: scoreBuild(state, playerId, opt), payload: { type: "build", cardId: opt.cardId, cityId: opt.cityId, industry: opt.industry }, label: `建造 ${INDUSTRY_NAMES[opt.industry].zh}@${cityLabel(opt.cityId)}` });
  }

  // ---------- NETWORK ----------
  for (const opt of getNetworkOptions(state, playerId)) {
    candidates.push({ score: scoreNetwork(state, playerId, opt), payload: { type: "network", cardId: opt.cardId, routeId: opt.routeId, ...(opt.secondRouteId ? { secondRouteId: opt.secondRouteId } : {}) }, label: opt.secondRouteId ? "双铁路" : `连线 ${opt.routeId}` });
  }

  // ---------- SELL ----------
  const sellPlan = buildSellPlan(state, playerId);
  if (sellPlan) {
    const targets = getSellTargets(state, playerId);
    let score = 0;
    for (const entry of sellPlan.plan) {
      const ref = findTileById(state, entry.tileId);
      if (ref) {
        score += ref.tile.income * 2 + ref.tile.vp * 1.2;
        const t = targets.find((x) => x.tileId === entry.tileId);
        if (t && entry.merchantId) {
          const m = t.merchants.find((x) => x.locationId === entry.merchantId);
          if (m) score += merchantBonusScore(m.bonus);
        }
      }
    }
    if (score > 0) {
      candidates.push({ score, payload: { type: "sell", cardId: sellPlan.cardId, plan: sellPlan.plan }, label: `出售 ${sellPlan.plan.length} 个建筑` });
    }
  }

  // ---------- DEVELOP ----------
  const developTypes = getDevelopableTypes(state, playerId);
  if (developTypes.length > 0 && player.hand.length > 0) {
    const scored: { type: IndustryType; value: number }[] = [];
    for (const type of developTypes) {
      const tile = nextUnusedTile(player, type);
      if (!tile) continue;
      const copiesAtLowest = player.tiles[type].filter((t) => !t.used && t.def.level === tile.def.level).length;
      const next = player.tiles[type].find((t) => !t.used && t.def.level > tile.def.level);
      // value = unlocked next tile (divided by copies that must be cleared),
      // minus what we give up; big bonus when the tile cannot be built in
      // the current era (e.g. level-1 coal in the rail era).
      const eraLocked = state.era === "rail" && !tile.def.railEra;
      let value: number;
      if (next) {
        const unlock = next.def.income * 2 + next.def.vp * 1.2 + next.def.cost * 0.1;
        value = unlock / copiesAtLowest - (tile.def.income * 0.5 + tile.def.vp * 0.2);
        if (eraLocked) value += 8;
      } else {
        value = eraLocked ? 4 : -2;
      }
      scored.push({ type, value });
    }
    scored.sort((a, b) => b.value - a.value);
    const first = scored[0];
    if (first && first.value > 1) {
      const second = scored[1];
      const wantTwo = !!second && second.value > 3;
      const planN = planResources(state, "birmingham", playerId, 0, wantTwo ? 2 : 1);
      const affordableN = planN.ok && player.money >= planN.money;
      if (wantTwo && affordableN) {
        const industries: IndustryType[] = [first.type, second.type];
        candidates.push({
          score: (first.value + second.value) * 0.8,
          payload: { type: "develop", cardId: player.hand[0].id, industries },
          label: `开发 ${industries.map((t) => INDUSTRY_NAMES[t].zh).join("+")}`,
        });
      } else {
        const plan1 = planResources(state, "birmingham", playerId, 0, 1);
        if (plan1.ok && player.money >= plan1.money) {
          const industries: IndustryType[] = [first.type];
          candidates.push({
            score: first.value * 0.8,
            payload: { type: "develop", cardId: player.hand[0].id, industries },
            label: `开发 ${INDUSTRY_NAMES[first.type].zh}`,
          });
        }
      }
    }
  }

  // ---------- LOAN ----------
  if (player.hand.length > 0 && actionsLeft > 0) {
    const level = incomeLevelOf(player.incomeSpace);
    if (player.money <= 10 && level > -8) {
      candidates.push({ score: player.money <= 4 ? 60 : 30, payload: { type: "loan", cardId: worstCard(state, playerId) }, label: "贷款 £30" });
    }
  }

  // ---------- SCOUT ----------
  if (player.hand.length >= 3 && !hasWild(player) && actionsLeft > 0) {
    const wildAvailable = state.wildLocationPile.length > 0 && state.wildIndustryPile.length > 0;
    if (wildAvailable && usefulHandScore(state, playerId) < 2) {
      const cards = [...player.hand].sort((a, b) => cardUsefulness(state, playerId, a) - cardUsefulness(state, playerId, b));
      candidates.push({
        score: 12,
        payload: { type: "scout", cardId: cards[0].id, extraCardIds: [cards[1].id, cards[2].id] },
        label: "侦察",
      });
    }
  }

  // ---------- PASS ----------
  if (player.hand.length > 0) {
    candidates.push({ score: 0, payload: { type: "pass", cardId: worstCard(state, playerId) }, label: "跳过" });
  }

  if (candidates.length === 0) {
    return { payload: null, label: "无法行动" };
  }

  // ε-greedy: 8% chance to pick a random top-3 candidate
  const sorted = candidates.sort((a, b) => b.score - a.score);
  if (rng() < 0.08 && sorted.length > 1) {
    const pool = sorted.slice(0, Math.min(3, sorted.length));
    const pick = pool[Math.floor(rng() * pool.length)];
    return { payload: pick.payload, label: pick.label };
  }
  const best = sorted[0];
  return { payload: best.payload, label: best.label };
}

function cityLabel(id: string): string {
  if (isCity(id)) return CITIES[id].nameZh;
  if (isFarm(id)) return "农场啤酒厂";
  return id;
}

function hasWild(player: { hand: { type: string }[] }): boolean {
  return player.hand.some((c) => c.type === "wildLocation" || c.type === "wildIndustry");
}

function merchantBonusScore(bonus: string): number {
  if (bonus.includes("VP")) return 4;
  if (bonus.includes("£")) return 2;
  if (bonus.includes("收入")) return 3;
  if (bonus.includes("开发")) return 3;
  return 0;
}

function scoreBuild(state: GameState, playerId: number, opt: BuildOption): number {
  const player = state.players[playerId];
  const defs = requireTileDefs();
  const def = defs.find((d) => d.type === opt.industry && d.level === nextUnusedTile(player, opt.industry)?.def.level);
  if (!def) return 0;
  let score = def.income * 2 + def.vp * 1.2 + def.linkVP * 2 - opt.cost * 0.25;
  // production tiles are valuable early
  if (state.era === "canal") {
    if (opt.industry === "coal" || opt.industry === "iron") score += 10;
    if (opt.industry === "brewery") score += 4;
  }
  // sellable tiles: worth more when beer is around and merchants are connected
  if (SELLABLE.includes(opt.industry)) {
    const conn = connectedLocations(state, opt.cityId);
    const merchantOk = state.merchants.some((m) => conn.has(m.locationId) && m.tile.buys !== "blank" && (m.tile.buys === "any" || m.tile.buys.includes(opt.industry)));
    if (merchantOk) score += 6;
    else score -= 3;
    const beer = beerSources(state, opt.cityId, playerId, []);
    if (beer.length > 0) score += 4;
    // pottery is expensive; only build when it can be sold
    if (opt.industry === "pottery" && !merchantOk) score -= 8;
  }
  if (opt.overbuild) score += 1;
  // prefer expanding the network via new cities only when using location cards
  const net = networkOf(state, playerId);
  if (!net.has(opt.cityId)) score += 2; // new city
  return score;
}

function scoreNetwork(state: GameState, playerId: number, opt: NetworkOption): number {
  const conn = CONNECTIONS.find((c) => c.id === opt.routeId)!;
  const net = networkOf(state, playerId);
  let newLocs = 0;
  for (const loc of [conn.a, conn.b]) {
    if (!net.has(loc)) newLocs++;
  }
  let score = newLocs * 5 - opt.cost * 0.2;
  if (opt.secondRouteId) {
    const conn2 = CONNECTIONS.find((c) => c.id === opt.secondRouteId)!;
    for (const loc of [conn2.a, conn2.b]) {
      if (!net.has(loc) && loc !== conn.a && loc !== conn.b) newLocs++;
    }
    score = newLocs * 5 - 15 * 0.2 + 3;
  }
  // value: access to coal sources / merchants
  for (const loc of [conn.a, conn.b]) {
    if (isCity(loc)) {
      const city = state.cities[loc];
      if (city.slots.some((s) => s === null)) score += 2;
    }
    const m = state.merchants.find((x) => x.locationId === loc);
    if (m) score += 4;
  }
  return score;
}

/** Build a legal multi-sell plan; returns null when nothing sellable. */
export function buildSellPlan(state: GameState, playerId: number): { cardId: string; plan: SellPlanEntry[] } | null {
  const player = state.players[playerId];
  if (player.hand.length === 0) return null;
  const targets = getSellTargets(state, playerId);
  if (targets.length === 0) return null;

  const plan: SellPlanEntry[] = [];
  const consumedTiles = new Set<string>();
  const consumedMerchants = new Set<string>();

  for (const t of targets) {
    let need = t.beerNeeded;
    let merchantId: string | undefined;
    let useMerchantBeer = false;
    // prefer a merchant with beer (bonus), else any merchant
    const withBeer = t.merchants.filter((m) => m.hasBeer && !consumedMerchants.has(m.id));
    const chosen = withBeer[0] ?? t.merchants[0];
    merchantId = chosen?.id;
    if (chosen && chosen.hasBeer && !consumedMerchants.has(chosen.id)) {
      useMerchantBeer = true;
      need--;
      consumedMerchants.add(chosen.id);
    }
    if (need > 0) {
      const sources = beerSources(state, t.cityId, playerId, []);
      const available = sources.filter((s) => s.kind === "tile" && !consumedTiles.has(s.tileId!)).length;
      if (available < need) continue; // can't sell this tile
      let take = 0;
      for (const s of sources) {
        if (take >= need) break;
        if (s.kind === "tile" && !consumedTiles.has(s.tileId!)) {
          consumedTiles.add(s.tileId!);
          take++;
        }
      }
    }
    plan.push({ tileId: t.tileId, merchantId, useMerchantBeer });
  }
  if (plan.length === 0) return null;
  return { cardId: player.hand[0].id, plan };
}

function usefulHandScore(state: GameState, playerId: number): number {
  const player = state.players[playerId];
  let sum = 0;
  for (const c of player.hand) sum += cardUsefulness(state, playerId, c);
  return sum / Math.max(1, player.hand.length);
}

function cardUsefulness(state: GameState, playerId: number, card: { type: string; city?: string; industries?: string[] }): number {
  if (card.type === "wildLocation" || card.type === "wildIndustry") return 3;
  const net = networkOf(state, playerId);
  if (card.type === "location") {
    return card.city && net.has(card.city) ? 2 : 1.5;
  }
  if (card.type === "industry") {
    const player = state.players[playerId];
    const any = (card.industries ?? []).some((t) => {
      const tile = nextUnusedTile(player, t as IndustryType);
      return !!tile && tile.def.developable;
    });
    return any ? 2 : 1;
  }
  return 1;
}

function worstCard(state: GameState, playerId: number): string {
  const player = state.players[playerId];
  let worst = player.hand[0];
  let worstScore = Infinity;
  for (const c of player.hand) {
    const s = cardUsefulness(state, playerId, c);
    if (s < worstScore) {
      worstScore = s;
      worst = c;
    }
  }
  return worst.id;
}

import { TILE_DEFS as _TILE_DEFS } from "./data/industries.js";
function requireTileDefs() { return _TILE_DEFS; }

/** Run a full AI-controlled turn (all actions). Mutates state. */
export function runAiTurn(state: GameState, playerId: number, rng: () => number = Math.random, onAction?: (payload: ActionPayload, label: string) => void): void {
  const { performAction } = requireEngine();
  let guard = 0;
  while (state.phase === "playing" && currentPlayerId(state) === playerId && state.players[playerId].hand.length > 0 && guard++ < 10) {
    const max = actionsPerTurn(state);
    if (state.actionsTaken >= max) break;
    const choice = aiChooseAction(state, playerId, rng);
    if (!choice.payload) break;
    const res = performAction(state, playerId, choice.payload);
    if (!res.ok) {
      // safety: if the chosen action fails, fall back to pass or break
      const p = state.players[playerId];
      if (p.hand.length > 0 && state.actionsTaken < max) {
        const passCardId = p.hand[0].id;
        const passRes = performAction(state, playerId, { type: "pass", cardId: passCardId });
        if (!passRes.ok) break;
        onAction?.({ type: "pass", cardId: passCardId }, "跳过");
      } else {
        break;
      }
      continue;
    }
    onAction?.(choice.payload, choice.label);
  }
}

import { performAction as _performAction } from "./engine.js";
function requireEngine() { return { performAction: _performAction }; }
