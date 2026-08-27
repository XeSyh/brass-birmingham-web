import type {
  ActionPayload, ActionResult, Card, GameState, IndustryType, PlacedTile, PlayerState,
} from "./types.js";
import { CONNECTIONS, CITIES, MERCHANT_LIST, isFarm, locationName, locationNameZh } from "./data/board.js";
import { INDUSTRY_NAMES, SELLABLE, TILE_DEFS } from "./data/industries.js";
import { buyFromMarket, marketTotal } from "./data/markets.js";
import { advanceIncomeSpaces, LOAN_AMOUNT, loanNewSpace } from "./data/income.js";
import {
  beerSources, coalMineSources, connectedLocations, consumeFromSource, currentPlayerId,
  discardCard, findTileById, flipTile, gain, ironWorkSources, log, merchantConnected,
  networkOf, nextUnusedTile, pay, type Source,
} from "./state.js";
import { actionsPerTurn } from "./state.js";

// ============================================================
// Helpers
// ============================================================

function fail(msg: string): ActionResult {
  return { ok: false, error: msg };
}

export function incomeLevelOf(space: number): number {
  const s = Math.max(0, Math.min(99, Math.round(space)));
  if (s <= 10) return s - 10;
  if (s <= 30) return Math.ceil((s - 10) / 2);
  if (s <= 60) return 10 + Math.ceil((s - 30) / 3);
  if (s <= 96) return 20 + Math.ceil((s - 60) / 4);
  return 30;
}

function hasWild(player: PlayerState): boolean {
  return player.hand.some((c) => c.type === "wildLocation" || c.type === "wildIndustry");
}

/** Short Chinese label of a card, e.g. 【地点·伯明翰】 or 【行业·煤】. */
export function cardLabelZh(card: Card): string {
  switch (card.type) {
    case "location": {
      const c = CITIES[card.city ?? ""];
      return `地点·${c ? c.nameZh : card.city}`;
    }
    case "industry":
      return `行业·${(card.industries ?? []).map((t) => INDUSTRY_NAMES[t].zh).join("+")}`;
    case "wildLocation": return "万能·地点";
    case "wildIndustry": return "万能·行业";
  }
}

function slotAllows(cityId: string, slotIndex: number, industry: IndustryType): boolean {
  const city = CITIES[cityId];
  return !!city && city.slots[slotIndex]?.includes(industry) === true;
}

function slotSingle(cityId: string, slotIndex: number): IndustryType | null {
  const slot = CITIES[cityId]?.slots[slotIndex];
  return slot && slot.length === 1 ? slot[0] : null;
}

function tileDef(type: IndustryType, level: number) {
  return TILE_DEFS.find((d) => d.type === type && d.level === level)!;
}

export function playerHasNothingOnBoard(state: GameState, playerId: number): boolean {
  for (const city of Object.values(state.cities)) {
    if (city.slots.some((s) => s && s.owner === playerId)) return false;
  }
  for (const farm of Object.values(state.farms)) {
    if (farm.tile && farm.tile.owner === playerId) return false;
  }
  for (const r of Object.values(state.routes)) {
    if (r[state.era] && r[state.era]!.owner === playerId) return false;
  }
  return true;
}

/** Can this card build `industry` in `cityId`? Also reports network bypass. */
function cardCanBuild(card: Card, cityId: string, industry: IndustryType, nothingOnBoard: boolean): { ok: boolean; reason?: string; bypassNetwork: boolean } {
  if (isFarm(cityId)) {
    if (industry !== "brewery") return { ok: false, reason: "农场只能建啤酒厂", bypassNetwork: false };
    if (card.type === "wildIndustry") return { ok: true, bypassNetwork: false };
    if (card.type === "industry" && card.industries?.includes("brewery")) return { ok: true, bypassNetwork: false };
    return { ok: false, reason: "农场啤酒厂需要啤酒行业牌或万能行业牌", bypassNetwork: false };
  }
  if (card.type === "location") {
    if (card.city !== cityId) return { ok: false, reason: "地点牌城市不符", bypassNetwork: false };
    return { ok: true, bypassNetwork: true };
  }
  if (card.type === "wildLocation") return { ok: true, bypassNetwork: true };
  if (card.type === "industry") {
    if (!card.industries?.includes(industry)) return { ok: false, reason: "行业牌类型不符", bypassNetwork: false };
    return { ok: true, bypassNetwork: nothingOnBoard };
  }
  if (card.type === "wildIndustry") return { ok: true, bypassNetwork: nothingOnBoard };
  return { ok: false, reason: "牌型错误", bypassNetwork: false };
}

// ============================================================
// Resource planning (coal / iron consumption)
// ============================================================

export interface ResourcePlan {
  money: number;         // market purchase cost
  coalMines: string[];   // mine tile ids to consume (free)
  ironWorks: string[];   // iron work tile ids to consume (free)
  marketCoal: number;    // coal cubes to buy from the market
  marketIron: number;    // iron cubes to buy from the market
  ok: boolean;
  reason?: string;
}

/**
 * PURE: compute how coal/iron would be sourced for a build at a location.
 * Does NOT mutate the state (mines/works are consumed free; the rest comes
 * from the market at the cheapest available price).
 */
export function planResources(
  state: GameState,
  fromLocation: string,
  playerId: number,
  needCoal: number,
  needIron: number,
): ResourcePlan {
  let money = 0;
  const coalMines: string[] = [];
  const ironWorks: string[] = [];
  let coalLeft = needCoal;
  let ironLeft = needIron;

  if (coalLeft > 0) {
    const mines = coalMineSources(state, fromLocation);
    for (const m of mines) {
      if (coalLeft <= 0) break;
      const ref = findTileById(state, m.tileId);
      if (ref) {
        const take = Math.min(coalLeft, ref.tile.cubes);
        coalLeft -= take;
        for (let i = 0; i < take; i++) coalMines.push(m.tileId);
      }
    }
    if (coalLeft > 0) {
      if (!merchantConnected(state, fromLocation)) {
        return { money: 0, coalMines: [], ironWorks: [], marketCoal: 0, marketIron: 0, ok: false, reason: "未连接市场，无法从市场购买煤" };
      }
      money += cheapestMarketCost(state.coalMarket, coalLeft);
      coalLeft = 0;
    }
  }

  if (ironLeft > 0) {
    const works = ironWorkSources(state);
    for (const w of works) {
      if (ironLeft <= 0) break;
      const ref = findTileById(state, w.tileId);
      if (ref) {
        const take = Math.min(ironLeft, ref.tile.cubes);
        ironLeft -= take;
        for (let i = 0; i < take; i++) ironWorks.push(w.tileId);
      }
    }
    if (ironLeft > 0) {
      money += cheapestMarketCost(state.ironMarket, ironLeft);
      ironLeft = 0;
    }
  }

  if (coalLeft > 0 || ironLeft > 0) return { money: 0, coalMines: [], ironWorks: [], marketCoal: 0, marketIron: 0, ok: false, reason: "资源不足" };
  return {
    money,
    coalMines,
    ironWorks,
    marketCoal: needCoal - coalMines.length,
    marketIron: needIron - ironWorks.length,
    ok: true,
  };
}

/** Execute a resource plan: pay market costs and consume cubes. */
export function executeResourcePlan(state: GameState, playerId: number, plan: ResourcePlan): void {
  pay(state, playerId, plan.money);
  if (plan.marketCoal > 0) buyFromMarket(state.coalMarket, plan.marketCoal);
  if (plan.marketIron > 0) buyFromMarket(state.ironMarket, plan.marketIron);
  for (const id of plan.coalMines) {
    const ref = findTileById(state, id);
    if (ref) {
      ref.tile.cubes--;
      if (ref.tile.cubes <= 0) flipTile(state, ref.tile);
    }
  }
  for (const id of plan.ironWorks) {
    const ref = findTileById(state, id);
    if (ref) {
      ref.tile.cubes--;
      if (ref.tile.cubes <= 0) flipTile(state, ref.tile);
    }
  }
}

/** PURE: total cost of buying n cubes from the market, cheapest first. */
function cheapestMarketCost(m: { slots: { price: number; qty: number }[]; emptyPrice: number }, n: number): number {
  let cost = 0;
  const remaining = n;
  let taken = 0;
  for (const s of m.slots) {
    if (taken >= remaining) break;
    const take = Math.min(s.qty, remaining - taken);
    cost += take * s.price;
    taken += take;
  }
  if (taken < remaining) cost += (remaining - taken) * m.emptyPrice;
  return cost;
}

function noCubesOfType(state: GameState, type: "coal" | "iron"): boolean {
  const marketEmpty = type === "coal" ? marketTotal(state.coalMarket) === 0 : marketTotal(state.ironMarket) === 0;
  if (!marketEmpty) return false;
  for (const city of Object.values(state.cities)) {
    for (const s of city.slots) {
      if (s && s.type === type && s.cubes > 0) return false;
    }
  }
  return true;
}

// ============================================================
// BUILD
// ============================================================

export interface BuildOption {
  cardId: string;
  cardType: Card["type"];
  cityId: string;
  industry: IndustryType;
  overbuild: boolean;
  cost: number;
}

export function getBuildOptions(state: GameState, playerId: number): BuildOption[] {
  const player = state.players[playerId];
  const options: BuildOption[] = [];
  const nothingOnBoard = playerHasNothingOnBoard(state, playerId);
  const net = networkOf(state, playerId);
  const types = ["coal", "iron", "cotton", "manufactured", "pottery", "brewery"] as IndustryType[];

  for (const card of player.hand) {
    for (const [cityId, city] of Object.entries(state.cities)) {
      const hasMyTile = city.slots.some((s) => s && s.owner === playerId);
      for (const industry of types) {
        const cardOk = cardCanBuild(card, cityId, industry, nothingOnBoard);
        if (!cardOk.ok) continue;
        if (!cardOk.bypassNetwork && !net.has(cityId)) continue;
        const tile = nextUnusedTile(player, industry);
        if (!tile) continue;
        const def = tile.def;
        if (state.era === "canal" && !def.canalEra) continue;
        if (state.era === "rail" && !def.railEra) continue;

        let canBuild = false;
        let overbuild = false;
        // vacant slot with the industry icon (single-icon preferred)
        const vacantSingle = city.slots.some((s, i) => s === null && slotSingle(cityId, i) === industry);
        for (let i = 0; i < city.slots.length; i++) {
          if (city.slots[i] !== null) continue;
          if (!slotAllows(cityId, i, industry)) continue;
          if (vacantSingle && !slotSingle(cityId, i)) continue;
          canBuild = true;
          break;
        }
        // overbuild own tile of the same industry (higher level)
        if (city.slots.some((s) => s && s.owner === playerId && s.type === industry && s.level < def.level)) {
          canBuild = true;
          overbuild = true;
        }
        // overbuild opponent coal/iron when no cubes remain anywhere
        if (city.slots.some((s) => s && s.owner !== playerId && s.type === industry && (s.type === "coal" || s.type === "iron") && s.level < def.level && noCubesOfType(state, s.type))) {
          canBuild = true;
          overbuild = true;
        }
        if (!canBuild) continue;
        if (state.era === "canal" && hasMyTile && !overbuild) continue;

        const res = planResources(state, cityId, playerId, def.coalCost, def.ironCost);
        if (!res.ok) continue;
        const cost = def.cost + res.money;
        if (player.money < cost) continue;
        options.push({ cardId: card.id, cardType: card.type, cityId, industry, overbuild, cost });
      }
    }
    // farm breweries
    for (const [farmId, farm] of Object.entries(state.farms)) {
      if (farm.tile) continue;
      const cardOk = cardCanBuild(card, farmId, "brewery", nothingOnBoard);
      if (!cardOk.ok) continue;
      if (!cardOk.bypassNetwork && !net.has(farmId)) continue;
      const tile = nextUnusedTile(player, "brewery");
      if (!tile) continue;
      const def = tile.def;
      if (state.era === "canal" && !def.canalEra) continue;
      if (state.era === "rail" && !def.railEra) continue;
      const res = planResources(state, farmId, playerId, def.coalCost, def.ironCost);
      if (!res.ok) continue;
      const cost = def.cost + res.money;
      if (player.money < cost) continue;
      options.push({ cardId: card.id, cardType: card.type, cityId: farmId, industry: "brewery", overbuild: false, cost });
    }
  }
  return options;
}

export function resolveBuild(state: GameState, playerId: number, payload: Extract<ActionPayload, { type: "build" }>): ActionResult {
  const player = state.players[playerId];
  const { cardId, cityId, industry } = payload;
  const nothingOnBoard = playerHasNothingOnBoard(state, playerId);
  const net = networkOf(state, playerId);

  const card = player.hand.find((c) => c.id === cardId);
  if (!card) return fail("手中没有这张牌");
  const cardOk = cardCanBuild(card, cityId, industry, nothingOnBoard);
  if (!cardOk.ok) return fail(cardOk.reason ?? "牌不能用于此处建造");
  if (!cardOk.bypassNetwork && !net.has(cityId)) return fail("该地点不在你的网络中（可用该地点的地点牌或万能地点牌）");

  const tile = nextUnusedTile(player, industry);
  if (!tile) return fail("该行业的建筑牌已用完");
  const def = tile.def;
  if (state.era === "canal" && !def.canalEra) return fail("该建筑不能在运河时代建造");
  if (state.era === "rail" && !def.railEra) return fail("该建筑不能在铁路时代建造");

  let slotIndex: number | null = null;
  let replaced: PlacedTile | null = null;

  if (isFarm(cityId)) {
    if (state.farms[cityId].tile) return fail("农场已有建筑");
  } else {
    const city = state.cities[cityId];
    // 1) overbuild own tile (same industry, lower level)
    for (let i = 0; i < city.slots.length; i++) {
      const s = city.slots[i];
      if (s && s.owner === playerId && s.type === industry && s.level < def.level) {
        slotIndex = i;
        replaced = s;
        break;
      }
    }
    // 2) overbuild opponent coal/iron (only when no cubes remain anywhere)
    if (slotIndex === null) {
      for (let i = 0; i < city.slots.length; i++) {
        const s = city.slots[i];
        if (s && s.owner !== playerId && s.type === industry && (s.type === "coal" || s.type === "iron") && s.level < def.level) {
          if (noCubesOfType(state, s.type)) {
            slotIndex = i;
            replaced = s;
            break;
          }
        }
      }
    }
    // 3) vacant slot (single-icon preferred)
    if (slotIndex === null) {
      const vacantSingle = city.slots.some((s, i) => s === null && slotSingle(cityId, i) === industry);
      for (let i = 0; i < city.slots.length; i++) {
        if (city.slots[i] !== null) continue;
        if (!slotAllows(cityId, i, industry)) continue;
        if (vacantSingle && !slotSingle(cityId, i)) continue;
        slotIndex = i;
        break;
      }
    }
    if (slotIndex === null) return fail("该城市没有可用的空槽位");
    if (state.era === "canal" && !replaced && city.slots.some((s) => s && s.owner === playerId)) {
      return fail("运河时代每座城市最多建 1 个建筑");
    }
  }

  const res = planResources(state, cityId, playerId, def.coalCost, def.ironCost);
  if (!res.ok) return fail(res.reason ?? "资源不足");
  const cost = def.cost + res.money;
  if (player.money < cost) return fail(`资金不足（需 £${cost}）`);

  discardCard(state, playerId, cardId);
  pay(state, playerId, cost);
  executeResourcePlan(state, playerId, res);

  const placed: PlacedTile = {
    id: `tile-${state.seq}`,
    owner: playerId,
    type: industry,
    level: def.level,
    era: state.era,
    flipped: false,
    cubes: 0,
    linkVP: def.linkVP,
    vp: def.vp,
    income: def.income,
  };

  if (replaced && replaced.cubes > 0) {
    log(state, playerId, "system", `覆盖 ${tileName(replaced)}，${replaced.cubes} 个资源返回供应堆`);
  }

  if (isFarm(cityId)) {
    state.farms[cityId].tile = placed;
  } else {
    state.cities[cityId].slots[slotIndex!] = placed;
  }
  tile.used = true;

  // production
  if (industry === "coal" || industry === "iron") {
    const market = industry === "coal" ? state.coalMarket : state.ironMarket;
    let cubes = def.cubes;
    if (industry === "coal" && !merchantConnected(state, cityId)) {
      placed.cubes = cubes;
      log(state, playerId, "build", `打出【${cardLabelZh(card)}】 ${tileName(placed)} 建成于 ${locationNameZh(cityId)}（未连接市场，${cubes} 个煤留在牌上）`);
    } else {
      for (let i = market.slots.length - 1; i >= 0 && cubes > 0; i--) {
        if (market.slots[i].qty === 0) {
          market.slots[i].qty = 1;
          gain(state, playerId, market.slots[i].price);
          cubes--;
        }
      }
      placed.cubes = cubes;
      if (cubes > 0) {
        log(state, playerId, "build", `打出【${cardLabelZh(card)}】 ${tileName(placed)} 建成于 ${locationNameZh(cityId)}（${def.cubes - cubes} 个产出售出，${cubes} 个留在牌上）`);
      } else {
        flipTile(state, placed);
        log(state, playerId, "build", `打出【${cardLabelZh(card)}】 ${tileName(placed)} 建成于 ${locationNameZh(cityId)} 并立即翻面（产出全部售出）`);
      }
    }
  } else if (industry === "brewery") {
    placed.cubes = state.era === "canal" ? 1 : 2;
    log(state, playerId, "build", `打出【${cardLabelZh(card)}】 ${tileName(placed)} 建成于 ${locationNameZh(cityId)}（放置 ${placed.cubes} 桶啤酒）`);
  } else {
    log(state, playerId, "build", `打出【${cardLabelZh(card)}】 ${tileName(placed)} 建成于 ${locationNameZh(cityId)}`);
  }
  return { ok: true, log: `建造 ${tileName(placed)} @ ${locationName(cityId)}` };
}

// ============================================================
// NETWORK
// ============================================================

export interface NetworkOption {
  cardId: string;
  routeId: string;
  secondRouteId?: string;
  cost: number;
}

export function getNetworkOptions(state: GameState, playerId: number): NetworkOption[] {
  const player = state.players[playerId];
  const options: NetworkOption[] = [];
  const nothingOnBoard = playerHasNothingOnBoard(state, playerId);
  const net = networkOf(state, playerId);
  const key = state.era;
  const singleCost = state.era === "canal" ? 3 : 5;

  if (player.hand.length === 0 || player.linksLeft <= 0) return options;

  const legalRoutes: string[] = [];
  for (const conn of CONNECTIONS) {
    const route = state.routes[conn.id];
    if (route[key]) continue;
    if (!(net.has(conn.a) || net.has(conn.b)) && !nothingOnBoard) continue;
    const needCoal = state.era === "rail" ? 1 : 0;
    const res = planResources(state, conn.a, playerId, needCoal, 0);
    if (!res.ok) continue;
    if (player.money < singleCost + res.money) continue;
    legalRoutes.push(conn.id);
  }

  for (const card of player.hand) {
    for (const routeId of legalRoutes) {
      options.push({ cardId: card.id, routeId, cost: singleCost });
    }
    if (state.era === "rail" && player.linksLeft >= 2) {
      for (const r1 of legalRoutes) {
        for (const r2 of legalRoutes) {
          if (r1 === r2) continue;
          const c1 = CONNECTIONS.find((c) => c.id === r1)!;
          const c2 = CONNECTIONS.find((c) => c.id === r2)!;
          if (!c2.rail) continue;
          const tmpNet = new Set([...net, c1.a, c1.b]);
          if (!(tmpNet.has(c2.a) || tmpNet.has(c2.b)) && !nothingOnBoard) continue;
          if (!beerAvailableForDoubleRail(state, playerId, c2)) continue;
          const res = planResources(state, c1.a, playerId, 2, 0);
          if (!res.ok) continue;
          if (player.money < 15 + res.money) continue;
          options.push({ cardId: card.id, routeId: r1, secondRouteId: r2, cost: 15 });
        }
      }
    }
  }
  return options;
}

function beerAvailableForDoubleRail(state: GameState, playerId: number, second: { a: string; b: string }): boolean {
  for (const city of Object.values(state.cities)) {
    for (const slot of city.slots) {
      if (slot && slot.type === "brewery" && !slot.flipped && slot.cubes > 0) {
        if (slot.owner === playerId) return true;
        const conn = connectedLocations(state, city.id);
        if (conn.has(second.a) || conn.has(second.b)) return true;
      }
    }
  }
  for (const farm of Object.values(state.farms)) {
    if (farm.tile && farm.tile.type === "brewery" && !farm.tile.flipped && farm.tile.cubes > 0) {
      if (farm.tile.owner === playerId) return true;
      const conn = connectedLocations(state, farm.id);
      if (conn.has(second.a) || conn.has(second.b)) return true;
    }
  }
  return false;
}

export function resolveNetwork(state: GameState, playerId: number, payload: Extract<ActionPayload, { type: "network" }>): ActionResult {
  const player = state.players[playerId];
  const { cardId, routeId, secondRouteId } = payload;
  const card = player.hand.find((c) => c.id === cardId);
  if (!card) return fail("手中没有这张牌");
  const key = state.era;
  const conn1 = CONNECTIONS.find((c) => c.id === routeId);
  if (!conn1) return fail("连线不存在");
  const route1 = state.routes[routeId];
  if (route1[key]) return fail("该线路已有连线");
  const nothingOnBoard = playerHasNothingOnBoard(state, playerId);
  const net = networkOf(state, playerId);

  if (state.era === "canal") {
    if (!conn1.canal) return fail("该线路没有运河线");
    if (!(net.has(conn1.a) || net.has(conn1.b)) && !nothingOnBoard) return fail("运河必须与你的网络相邻");
    if (secondRouteId) return fail("运河时代每次只能建 1 条运河");
    if (player.linksLeft < 1) return fail("连线牌用完");
    const res = planResources(state, conn1.a, playerId, 0, 0);
    const cost = 3 + res.money;
    if (player.money < cost) return fail("资金不足");
    discardCard(state, playerId, cardId);
    pay(state, playerId, cost);
    route1.canal = { owner: playerId, era: "canal" };
    player.linksLeft--;
    log(state, playerId, "network", `打出【${cardLabelZh(card)}】 建造运河 ${locationName(conn1.a)}—${locationName(conn1.b)}`);
    return { ok: true, log: `运河 ${locationName(conn1.a)}—${locationName(conn1.b)}` };
  }

  // rail era
  if (!conn1.rail) return fail("该线路没有铁路线");
  if (!(net.has(conn1.a) || net.has(conn1.b)) && !nothingOnBoard) return fail("铁路必须与你的网络相邻");
  if (player.linksLeft < 1) return fail("连线牌用完");

  if (secondRouteId) {
    const conn2 = CONNECTIONS.find((c) => c.id === secondRouteId);
    if (!conn2) return fail("第二条线路不存在");
    const route2 = state.routes[secondRouteId];
    if (route2.rail) return fail("第二条线路已有铁路");
    if (!conn2.rail) return fail("第二条线路没有铁路线");
    if (player.linksLeft < 2) return fail("连线牌不足");
    const tmpNet = new Set([...net, conn1.a, conn1.b]);
    if (!(tmpNet.has(conn2.a) || tmpNet.has(conn2.b)) && !nothingOnBoard) return fail("第二条铁路必须与网络相邻");
    if (!beerAvailableForDoubleRail(state, playerId, conn2)) return fail("双铁路需要 1 桶啤酒（来自啤酒厂）");
    const res = planResources(state, conn1.a, playerId, 2, 0);
    if (!res.ok) return fail(res.reason ?? "煤不足");
    const cost = 15 + res.money;
    if (player.money < cost) return fail("资金不足");
    const consumed = consumeBreweryForDoubleRail(state, playerId, conn2);
    if (!consumed) return fail("没有可用的啤酒厂");
    discardCard(state, playerId, cardId);
    pay(state, playerId, cost);
    executeResourcePlan(state, playerId, res);
    route1.rail = { owner: playerId, era: "rail" };
    route2.rail = { owner: playerId, era: "rail" };
    player.linksLeft -= 2;
    log(state, playerId, "network", `打出【${cardLabelZh(card)}】 建造双铁路 ${locationName(conn1.a)}—${locationName(conn1.b)} 与 ${locationName(conn2.a)}—${locationName(conn2.b)}（耗 1 啤酒）`);
    return { ok: true, log: "双铁路建成" };
  }

  const res = planResources(state, conn1.a, playerId, 1, 0);
  if (!res.ok) return fail(res.reason ?? "煤不足");
  const cost = 5 + res.money;
  if (player.money < cost) return fail("资金不足");
  discardCard(state, playerId, cardId);
  pay(state, playerId, cost);
  executeResourcePlan(state, playerId, res);
  route1.rail = { owner: playerId, era: "rail" };
  player.linksLeft--;
  log(state, playerId, "network", `打出【${cardLabelZh(card)}】 建造铁路 ${locationName(conn1.a)}—${locationName(conn1.b)}`);
  return { ok: true, log: `铁路 ${locationName(conn1.a)}—${locationName(conn1.b)}` };
}

function consumeBreweryForDoubleRail(state: GameState, playerId: number, second: { a: string; b: string }): boolean {
  const sources: Source[] = beerSources(state, second.a, playerId, []);
  if (sources.length === 0) return false;
  consumeFromSource(state, sources[0]);
  return true;
}

// ============================================================
// DEVELOP
// ============================================================

export function getDevelopableTypes(state: GameState, playerId: number): IndustryType[] {
  const player = state.players[playerId];
  const out: IndustryType[] = [];
  for (const type of ["coal", "iron", "cotton", "manufactured", "pottery", "brewery"] as IndustryType[]) {
    const tile = nextUnusedTile(player, type);
    if (tile && tile.def.developable) out.push(type);
  }
  return out;
}

export function canDevelop(state: GameState, playerId: number): boolean {
  const player = state.players[playerId];
  if (player.hand.length === 0) return false;
  if (getDevelopableTypes(state, playerId).length === 0) return false;
  const res = planResources(state, "birmingham", playerId, 0, 1);
  return res.ok;
}

export function resolveDevelop(state: GameState, playerId: number, payload: Extract<ActionPayload, { type: "develop" }>): ActionResult {
  const player = state.players[playerId];
  const { cardId, industries } = payload;
  if (industries.length < 1 || industries.length > 2) return fail("开发需选择 1-2 个行业");
  const card = player.hand.find((c) => c.id === cardId);
  if (!card) return fail("手中没有这张牌");
  const toRemove: { type: IndustryType; level: number }[] = [];
  for (const type of industries) {
    const tile = nextUnusedTile(player, type);
    if (!tile) return fail(`${INDUSTRY_NAMES[type].zh} 没有可开发的建筑`);
    if (!tile.def.developable) return fail(`${INDUSTRY_NAMES[type].zh} L${tile.def.level} 带灯泡标记，不能开发`);
    toRemove.push({ type, level: tile.def.level });
  }
  const res = planResources(state, "birmingham", playerId, 0, industries.length);
  if (!res.ok) return fail("铁不足");
  if (player.money < res.money) return fail("资金不足");
  discardCard(state, playerId, cardId);
  pay(state, playerId, res.money);
  executeResourcePlan(state, playerId, res);
  const removed: string[] = [];
  for (const r of toRemove) {
    const tile = nextUnusedTile(player, r.type);
    if (tile) {
      tile.used = true;
      removed.push(`${INDUSTRY_NAMES[r.type].zh} L${tile.def.level}`);
    }
  }
  const names = removed.join("、");
  log(state, playerId, "develop", `打出【${cardLabelZh(card)}】 开发：移除 ${names}（耗铁 ${industries.length}）`);
  return { ok: true, log: `开发 ${names}` };
}

// ============================================================
// SELL
// ============================================================

export interface SellTarget {
  tileId: string;
  cityId: string;
  industry: IndustryType;
  beerNeeded: number;
  merchants: { id: string; locationId: string; hasBeer: boolean; bonus: string }[];
}

export function getSellTargets(state: GameState, playerId: number): SellTarget[] {
  const out: SellTarget[] = [];
  for (const city of Object.values(state.cities)) {
    for (const slot of city.slots) {
      const t = slot;
      if (!t || t.owner !== playerId || t.flipped || !SELLABLE.includes(t.type)) continue;
      const conn = connectedLocations(state, city.id);
      const merchants: SellTarget["merchants"] = [];
      for (const m of state.merchants) {
        if (!conn.has(m.locationId)) continue;
        const buys = m.tile.buys;
        if (buys === "blank") continue;
        if (buys !== "any" && !buys.includes(t.type)) continue;
        merchants.push({ id: m.id, locationId: m.locationId, hasBeer: m.hasBeer, bonus: merchantBonusLabel(m.locationId) });
      }
      if (merchants.length === 0) continue;
      const beerNeeded = tileDef(t.type, t.level).beerCost;
      out.push({ tileId: t.id, cityId: city.id, industry: t.type, beerNeeded, merchants });
    }
  }
  return out;
}

function merchantBonusLabel(locationId: string): string {
  const m = MERCHANT_LIST.find((x) => x.id === locationId)!;
  const bonusText: Record<string, string> = {
    vp: `+${m.bonusAmount} VP`,
    money: `+${m.bonusAmount} £`,
    income: `+${m.bonusAmount} 收入格`,
    develop: "免费开发 1 个",
  };
  return `${m.nameZh}（${bonusText[m.bonusType]}）`;
}

export function resolveSell(state: GameState, playerId: number, payload: Extract<ActionPayload, { type: "sell" }>): ActionResult {
  const player = state.players[playerId];
  const { cardId, plan } = payload;
  if (plan.length === 0) return fail("未选择出售的建筑");
  const card = player.hand.find((c) => c.id === cardId);
  if (!card) return fail("手中没有这张牌");

  interface Entry { tile: PlacedTile; cityId: string; merchantId?: string; useMerchantBeer: boolean; beerNeeded: number }
  const validated: Entry[] = [];
  for (const entry of plan) {
    const ref = findTileById(state, entry.tileId);
    if (!ref || ref.tile.owner !== playerId || ref.tile.flipped) return fail("建筑不存在或不可出售");
    const t = ref.tile;
    if (!SELLABLE.includes(t.type)) return fail("该建筑不可出售");
    const cityId = ref.cityId ?? "";
    const conn = connectedLocations(state, cityId);
    if (entry.merchantId) {
      const m = state.merchants.find((x) => x.id === entry.merchantId);
      if (!m || !conn.has(m.locationId)) return fail("商人未连接");
      const buys = m.tile.buys;
      if (buys === "blank" || (buys !== "any" && !buys.includes(t.type))) return fail("该商人不收购此商品");
    } else {
      const any = state.merchants.some(
        (m) => conn.has(m.locationId) && m.tile.buys !== "blank" && (m.tile.buys === "any" || m.tile.buys.includes(t.type)),
      );
      if (!any) return fail("没有连接的收购商人");
    }
    validated.push({ tile: t, cityId, merchantId: entry.merchantId, useMerchantBeer: !!entry.useMerchantBeer, beerNeeded: tileDef(t.type, t.level).beerCost });
  }

  // beer feasibility across all entries
  const beerPool: Source[] = [];
  for (const v of validated) {
    let need = v.beerNeeded;
    if (v.useMerchantBeer && v.merchantId) {
      const m = state.merchants.find((x) => x.id === v.merchantId);
      if (m && m.hasBeer) need--;
    }
    if (need > 0) {
      const sources = beerSources(state, v.cityId, playerId, []);
      if (sources.length < need) return fail("啤酒不足，无法出售");
      for (let i = 0; i < need; i++) beerPool.push(sources[i]);
    }
  }

  discardCard(state, playerId, cardId);
  const soldNames: string[] = [];
  for (const v of validated) {
    let beerNeeded = v.beerNeeded;
    let bonusNote = "";
    if (v.useMerchantBeer && v.merchantId) {
      const m = state.merchants.find((x) => x.id === v.merchantId);
      if (m && m.hasBeer) {
        m.hasBeer = false;
        beerNeeded--;
        bonusNote = applyMerchantBonus(state, playerId, m.locationId);
      }
    }
    if (beerNeeded > 0) {
      const sources = beerSources(state, v.cityId, playerId, []);
      for (let i = 0; i < beerNeeded && i < sources.length; i++) consumeFromSource(state, sources[i]);
    }
    flipTile(state, v.tile);
    soldNames.push(`${tileName(v.tile)}${bonusNote ? "（" + bonusNote + "）" : ""}`);
  }
  log(state, playerId, "sell", `打出【${cardLabelZh(card)}】 出售：${soldNames.join("、")}`);
  return { ok: true, log: soldNames.join("、") };
}

function applyMerchantBonus(state: GameState, playerId: number, locationId: string): string {
  const m = MERCHANT_LIST.find((x) => x.id === locationId)!;
  const player = state.players[playerId];
  switch (m.bonusType) {
    case "vp":
      player.vp += m.bonusAmount;
      return `+${m.bonusAmount} VP`;
    case "money":
      player.money += m.bonusAmount;
      return `+${m.bonusAmount} £`;
    case "income":
      player.incomeSpace = advanceIncomeSpaces(player.incomeSpace, m.bonusAmount);
      return `+${m.bonusAmount} 收入格`;
    case "develop": {
      for (const type of ["coal", "iron", "cotton", "manufactured", "pottery", "brewery"] as IndustryType[]) {
        const t = nextUnusedTile(player, type);
        if (t && t.def.developable) {
          t.used = true;
          return `免费开发 ${INDUSTRY_NAMES[type].zh} L${t.def.level}`;
        }
      }
      return "免费开发（无可用）";
    }
  }
}

// ============================================================
// LOAN / SCOUT / PASS
// ============================================================

export function resolveLoan(state: GameState, playerId: number, payload: Extract<ActionPayload, { type: "loan" }>): ActionResult {
  const player = state.players[playerId];
  const card = player.hand.find((c) => c.id === payload.cardId);
  if (!card) return fail("手中没有这张牌");
  const newSpace = loanNewSpace(player.incomeSpace);
  if (newSpace === null) return fail("收入已低于 -10，不能贷款");
  discardCard(state, playerId, payload.cardId);
  player.money += LOAN_AMOUNT;
  player.incomeSpace = newSpace;
  log(state, playerId, "loan", `打出【${cardLabelZh(card)}】 贷款 £${LOAN_AMOUNT}，收入降至 ${incomeLevelOf(player.incomeSpace)}`);
  return { ok: true, log: "贷款 £30" };
}

export function resolveScout(state: GameState, playerId: number, payload: Extract<ActionPayload, { type: "scout" }>): ActionResult {
  const player = state.players[playerId];
  if (hasWild(player)) return fail("手牌中有万能牌，不能侦察");
  if (state.wildLocationPile.length === 0 || state.wildIndustryPile.length === 0) return fail("万能牌已耗尽");
  const card = player.hand.find((c) => c.id === payload.cardId);
  if (!card) return fail("手中没有这张牌");
  const extras = payload.extraCardIds.slice(0, 2);
  if (extras.length !== 2) return fail("侦察需额外弃 2 张牌");
  if (extras.includes(payload.cardId)) return fail("牌重复");
  for (const id of extras) {
    if (!player.hand.some((c) => c.id === id)) return fail("手中没有这张牌");
  }
  discardCard(state, playerId, payload.cardId);
  for (const id of extras) discardCard(state, playerId, id);
  const wl = state.wildLocationPile.pop()!;
  const wi = state.wildIndustryPile.pop()!;
  player.hand.push(wl, wi);
  log(state, playerId, "scout", `打出【${cardLabelZh(card)}】+2 张牌 侦察：获得万能地点牌 + 万能行业牌`);
  return { ok: true, log: "侦察获得 2 张万能牌" };
}

export function resolvePass(state: GameState, playerId: number, payload: Extract<ActionPayload, { type: "pass" }>): ActionResult {
  const player = state.players[playerId];
  const card = player.hand.find((c) => c.id === payload.cardId);
  if (!card) return fail("手中没有这张牌");
  discardCard(state, playerId, payload.cardId);
  log(state, playerId, "pass", `打出【${cardLabelZh(card)}】 跳过行动`);
  return { ok: true, log: "跳过" };
}

// ============================================================
// Dispatcher
// ============================================================

export function applyAction(state: GameState, playerId: number, payload: ActionPayload): ActionResult {
  if (state.phase !== "playing") return fail("游戏已结束");
  if (playerId !== currentPlayerId(state)) return fail("还没轮到你");
  const max = actionsPerTurn(state);
  if (state.actionsTaken >= max) return fail("本回合行动次数已用完");
  if (payload.type === "pass" && state.players[playerId].hand.length === 0) return fail("没有手牌可以弃");

  let result: ActionResult;
  switch (payload.type) {
    case "build": result = resolveBuild(state, playerId, payload); break;
    case "network": result = resolveNetwork(state, playerId, payload); break;
    case "develop": result = resolveDevelop(state, playerId, payload); break;
    case "sell": result = resolveSell(state, playerId, payload); break;
    case "loan": result = resolveLoan(state, playerId, payload); break;
    case "scout": result = resolveScout(state, playerId, payload); break;
    case "pass": result = resolvePass(state, playerId, payload); break;
  }
  if (result.ok) {
    state.actionsTaken++;
  }
  return result;
}

export function tileName(tile: PlacedTile): string {
  const names: Record<IndustryType, string> = {
    coal: "煤矿", iron: "铁厂", cotton: "棉纺厂", manufactured: "制造厂", pottery: "陶器厂", brewery: "啤酒厂",
  };
  return `${names[tile.type]} L${tile.level}`;
}
