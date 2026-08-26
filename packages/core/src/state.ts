import type {
  Card, CityState, Era, FarmState, GameState, IndustryType, MerchantSlotState,
  PlacedTile, PlayerState, RouteState,
} from "./types.js";
import { PLAYER_COLORS, PLAYER_NAMES } from "./types.js";
import { CITIES, CONNECTIONS, FARMS, MERCHANT_LIST, MERCHANT_IDS, isFarm, isMerchant } from "./data/board.js";
import { buildTileStack, PRODUCER, SELLABLE, TILE_DEFS } from "./data/industries.js";
import { buildDeck, buildWildIndustryPile, buildWildLocationPile } from "./data/deck.js";
import { makeCoalMarket, makeIronMarket } from "./data/markets.js";
import { advanceIncomeSpaces, INITIAL_INCOME_SPACE, INITIAL_MONEY } from "./data/income.js";
import { makeRng, shuffle, type Rng } from "./rng.js";

export const HAND_SIZE = 8;
export const LINKS_PER_PLAYER = 14;

export interface CreateGameOptions {
  playerCount: 2 | 3 | 4;
  names?: string[];
  ais?: boolean[];
  seed?: number;
}

// ============================================================
// Game creation
// ============================================================

export function createGame(opts: CreateGameOptions): GameState {
  const { playerCount, seed = 1 } = opts;
  const rng = makeRng(seed);
  const names = opts.names ?? PLAYER_NAMES.slice(0, playerCount);
  const ais = opts.ais ?? names.map((_, i) => false);

  const deck = shuffle(buildDeck(playerCount), rng);
  const wildLocationPile = buildWildLocationPile();
  const wildIndustryPile = buildWildIndustryPile();

  const players: PlayerState[] = [];
  for (let i = 0; i < playerCount; i++) {
    const hand: Card[] = [];
    for (let k = 0; k < HAND_SIZE; k++) hand.push(deck.pop()!);
    const discard: Card[] = [];
    const d = deck.pop();
    if (d) discard.push(d); // face-down discard pile seed

    const tiles = {} as PlayerState["tiles"];
    for (const type of ["coal", "iron", "cotton", "manufactured", "pottery", "brewery"] as IndustryType[]) {
      tiles[type] = buildTileStack(type).map((def) => ({ def, used: false }));
    }

    players.push({
      id: i,
      name: names[i] ?? `玩家${i + 1}`,
      color: PLAYER_COLORS[i],
      isAI: ais[i] ?? false,
      seat: i,
      money: INITIAL_MONEY,
      incomeSpace: INITIAL_INCOME_SPACE,
      vp: 0,
      hand,
      discard,
      tiles,
      spent: 0,
      linksLeft: LINKS_PER_PLAYER,
    });
  }

  const cities = {} as Record<string, CityState>;
  for (const [id, def] of Object.entries(CITIES)) {
    cities[id] = { id, slots: def.slots.map(() => null) };
  }
  const routes = {} as Record<string, RouteState>;
  for (const c of CONNECTIONS) routes[c.id] = { id: c.id };
  const farms = {} as Record<string, FarmState>;
  for (const f of Object.values(FARMS)) farms[f.id] = { id: f.id, tile: null };

  // Merchant tiles: shuffle and deal to the slots in play for this player count.
  const merchants: MerchantSlotState[] = [];
  const mix: { buys: MerchantSlotState["tile"]["buys"] }[] = [];
  const pushMix = (buys: MerchantSlotState["tile"]["buys"], n: number) => {
    for (let i = 0; i < n; i++) mix.push({ buys });
  };
  if (playerCount === 2) {
    pushMix("blank", 2); pushMix("any", 1); pushMix(["cotton"], 1); pushMix(["manufactured"], 1);
  } else if (playerCount === 3) {
    pushMix("blank", 2); pushMix("any", 1); pushMix(["cotton"], 1); pushMix(["manufactured"], 2); pushMix(["pottery"], 1);
  } else {
    pushMix("blank", 2); pushMix("any", 2); pushMix(["cotton"], 2); pushMix(["manufactured"], 2); pushMix(["pottery"], 1);
  }
  const dealt = shuffle(mix, rng);
  let idx = 0;
  const merchantSlots: { locationId: string }[] = [];
  for (const m of MERCHANT_LIST) {
    if (m.minPlayers > playerCount) continue;
    for (let s = 0; s < m.slots; s++) merchantSlots.push({ locationId: m.id });
  }
  for (const slot of merchantSlots) {
    const tile = dealt[idx++] ?? { buys: "blank" as const };
    merchants.push({ id: `merchant-${merchants.length}`, locationId: slot.locationId, tile, hasBeer: tile.buys !== "blank" });
  }

  const state: GameState = {
    players,
    playerCount,
    era: "canal",
    round: 1,
    turnOrder: shuffle([0, 1, 2, 3].slice(0, playerCount), rng),
    currentPlayer: 0,
    actionsTaken: 0,
    phase: "playing",
    deck,
    discard: [],
    wildLocationPile,
    wildIndustryPile,
    cities,
    routes,
    farms,
    merchants,
    coalMarket: makeCoalMarket(),
    ironMarket: makeIronMarket(),
    log: [],
    seq: 0,
  };
  log(state, -1, "system", "游戏开始", `开局：${playerCount} 人，运河时代第 1 轮。`);
  return state;
}

export function log(state: GameState, player: number, action: string, message: string, extra?: string): void {
  state.log.push({
    seq: state.seq++,
    round: state.round,
    era: state.era,
    player,
    action: action as any,
    message: extra ? `${message} ${extra}` : message,
  });
}

// ============================================================
// Basic accessors
// ============================================================

export function actionsPerTurn(state: GameState): number {
  // First round of the Canal Era: 1 action per player; otherwise 2.
  return state.era === "canal" && state.round === 1 ? 1 : 2;
}

export function currentPlayerId(state: GameState): number {
  return state.turnOrder[state.currentPlayer];
}

export function currentPlayer(state: GameState): PlayerState {
  return state.players[currentPlayerId(state)];
}

export function playerTilesOnBoard(state: GameState, playerId: number): PlacedTile[] {
  const out: PlacedTile[] = [];
  for (const city of Object.values(state.cities)) {
    for (const slot of city.slots) if (slot && slot.owner === playerId) out.push(slot);
  }
  for (const farm of Object.values(state.farms)) if (farm.tile && farm.tile.owner === playerId) out.push(farm.tile);
  return out;
}

export function allTilesOnBoard(state: GameState): PlacedTile[] {
  const out: PlacedTile[] = [];
  for (const city of Object.values(state.cities)) {
    for (const slot of city.slots) if (slot) out.push(slot);
  }
  for (const farm of Object.values(state.farms)) if (farm.tile) out.push(farm.tile);
  return out;
}

// ============================================================
// Connectivity
// ============================================================

/** All routes currently holding a link (canals in canal era, rails in rail era). */
export function activeRoutes(state: GameState): RouteState[] {
  const key: "canal" | "rail" = state.era;
  return Object.values(state.routes).filter((r) => r[key] !== undefined);
}

/**
 * Locations connected to `from` via a chain of link tiles (any player's),
 * including the starting location. Farm breweries reached via viaBrewery
 * routes are included; merchants are normal locations.
 */
export function connectedLocations(state: GameState, from: string): Set<string> {
  const seen = new Set<string>([from]);
  const queue = [from];
  const byRoute: Record<string, { a: string; b: string; viaBrewery?: string }> = {};
  for (const r of Object.values(state.routes)) {
    const def = CONNECTIONS.find((c) => c.id === r.id);
    if (!def) continue;
    byRoute[r.id] = { a: def.a, b: def.b, viaBrewery: def.viaBrewery };
    if (r[state.era]) seen.add(def.a); // endpoints of placed links are connected
  }
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const r of Object.values(state.routes)) {
      const def = byRoute[r.id];
      if (!def || !r[state.era]) continue;
      const other = def.a === cur ? def.b : def.b === cur ? def.a : null;
      if (other === null) continue;
      if (!seen.has(other)) {
        seen.add(other);
        queue.push(other);
      }
      if (def.viaBrewery && !seen.has(def.viaBrewery)) {
        seen.add(def.viaBrewery);
        queue.push(def.viaBrewery);
      }
    }
  }
  return seen;
}

/** Shortest link distance between two locations (Infinity if not connected). */
export function linkDistance(state: GameState, from: string, to: string): number {
  if (from === to) return 0;
  const dist = new Map<string, number>([[from, 0]]);
  const queue = [from];
  const adj = new Map<string, string[]>();
  for (const r of Object.values(state.routes)) {
    const def = CONNECTIONS.find((c) => c.id === r.id);
    if (!def || !r[state.era]) continue;
    const list = adj.get(def.a) ?? [];
    list.push(def.b);
    adj.set(def.a, list);
    const list2 = adj.get(def.b) ?? [];
    list2.push(def.a);
    adj.set(def.b, list2);
    if (def.viaBrewery) {
      const l = adj.get(def.viaBrewery) ?? [];
      l.push(def.a, def.b);
      adj.set(def.viaBrewery, l);
      const la = adj.get(def.a) ?? [];
      la.push(def.viaBrewery);
      adj.set(def.a, la);
      const lb = adj.get(def.b) ?? [];
      lb.push(def.viaBrewery);
      adj.set(def.b, lb);
    }
  }
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const d = dist.get(cur)!;
    for (const n of adj.get(cur) ?? []) {
      if (!dist.has(n)) {
        dist.set(n, d + 1);
        if (n === to) return d + 1;
        queue.push(n);
      }
    }
  }
  return Infinity;
}

/** Locations that are part of a player's network. */
export function networkOf(state: GameState, playerId: number): Set<string> {
  const net = new Set<string>();
  for (const city of Object.values(state.cities)) {
    if (city.slots.some((s) => s && s.owner === playerId)) net.add(city.id);
  }
  for (const farm of Object.values(state.farms)) {
    if (farm.tile && farm.tile.owner === playerId) net.add(farm.id);
  }
  for (const r of Object.values(state.routes)) {
    const link = r[state.era];
    if (link && link.owner === playerId) {
      const def = CONNECTIONS.find((c) => c.id === r.id);
      if (def) {
        net.add(def.a);
        net.add(def.b);
        if (def.viaBrewery) net.add(def.viaBrewery);
      }
    }
  }
  return net;
}

// ============================================================
// Resources
// ============================================================

export function merchantConnected(state: GameState, from: string): boolean {
  const conn = connectedLocations(state, from);
  return MERCHANT_IDS.some((m) => conn.has(m));
}

export interface Source { kind: "tile" | "market" | "merchant"; tileId?: string; cityId?: string; price?: number; locationId?: string }

/** Unflipped coal mines connected to `from`, closest first. */
export function coalMineSources(state: GameState, from: string): { tileId: string; cityId: string; distance: number }[] {
  const out: { tileId: string; cityId: string; distance: number }[] = [];
  for (const city of Object.values(state.cities)) {
    for (const slot of city.slots) {
      if (slot && slot.type === "coal" && !slot.flipped && slot.cubes > 0) {
        const d = linkDistance(state, from, city.id);
        if (d !== Infinity) out.push({ tileId: slot.id, cityId: city.id, distance: d });
      }
    }
  }
  out.sort((a, b) => a.distance - b.distance);
  return out;
}

/** Unflipped iron works (anywhere). */
export function ironWorkSources(state: GameState): { tileId: string; cityId: string }[] {
  const out: { tileId: string; cityId: string }[] = [];
  for (const city of Object.values(state.cities)) {
    for (const slot of city.slots) {
      if (slot && slot.type === "iron" && !slot.flipped && slot.cubes > 0) out.push({ tileId: slot.id, cityId: city.id });
    }
  }
  return out;
}

/** Beer sources for a sell at `from` by playerId:
 *  own breweries anywhere; connected opponent breweries; connected merchants. */
export function beerSources(state: GameState, from: string, playerId: number, merchantIds: string[]): Source[] {
  const out: Source[] = [];
  const conn = connectedLocations(state, from);
  for (const city of Object.values(state.cities)) {
    for (const slot of city.slots) {
      if (slot && slot.type === "brewery" && !slot.flipped && slot.cubes > 0) {
        if (slot.owner === playerId) out.push({ kind: "tile", tileId: slot.id, cityId: city.id });
        else if (conn.has(city.id)) out.push({ kind: "tile", tileId: slot.id, cityId: city.id });
      }
    }
  }
  for (const farm of Object.values(state.farms)) {
    if (farm.tile && farm.tile.type === "brewery" && !farm.tile.flipped && farm.tile.cubes > 0) {
      if (farm.tile.owner === playerId) out.push({ kind: "tile", tileId: farm.tile.id });
      else if (conn.has(farm.id)) out.push({ kind: "tile", tileId: farm.tile.id });
    }
  }
  for (const m of state.merchants) {
    if (m.hasBeer && merchantIds.includes(m.id)) {
      out.push({ kind: "merchant", locationId: m.id });
    }
  }
  return out;
}

/** Consume one cube/barrel from a source; flips production tiles when empty. */
export function consumeFromSource(state: GameState, src: Source): void {
  if (src.kind === "merchant") {
    const m = state.merchants.find((x) => x.locationId === src.locationId);
    if (m) m.hasBeer = false;
    return;
  }
  const found = findTileById(state, src.tileId!);
  if (found) {
    found.tile.cubes--;
    if (found.tile.cubes <= 0) flipTile(state, found.tile);
  }
}

export interface TileRef { cityId: string | null; farmId: string | null; slotIndex: number | null; tile: PlacedTile }

export function findTileById(state: GameState, tileId: string): TileRef | null {
  for (const [cityId, city] of Object.entries(state.cities)) {
    for (let i = 0; i < city.slots.length; i++) {
      const s = city.slots[i];
      if (s && s.id === tileId) return { cityId, farmId: null, slotIndex: i, tile: s };
    }
  }
  for (const [farmId, farm] of Object.entries(state.farms)) {
    if (farm.tile && farm.tile.id === tileId) return { cityId: null, farmId, slotIndex: null, tile: farm.tile };
  }
  return null;
}

export function flipTile(state: GameState, tile: PlacedTile): void {
  if (tile.flipped) return;
  tile.flipped = true;
  const p = state.players[tile.owner];
  p.incomeSpace = advanceIncomeSpaces(p.incomeSpace, tile.income);
  log(state, tile.owner, "system", `${tileName(tile)} 翻面：收入 +${tile.income}`);
}

function tileName(tile: PlacedTile): string {
  const names: Record<IndustryType, string> = {
    coal: "煤矿", iron: "铁厂", cotton: "棉纺厂", manufactured: "制造厂", pottery: "陶器厂", brewery: "啤酒厂",
  };
  return `${names[tile.type]} L${tile.level}`;
}

/** Pay money from the bank (tracked on the character tile for turn order). */
export function pay(state: GameState, playerId: number, amount: number): void {
  const p = state.players[playerId];
  p.money -= amount;
  p.spent += amount;
}

export function gain(state: GameState, playerId: number, amount: number): void {
  state.players[playerId].money += amount;
}

// ============================================================
// Cards
// ============================================================

/** Remove a card from a player's hand; wilds return to their draw areas. */
export function discardCard(state: GameState, playerId: number, cardId: string): boolean {
  const p = state.players[playerId];
  const idx = p.hand.findIndex((c) => c.id === cardId);
  if (idx < 0) return false;
  const [card] = p.hand.splice(idx, 1);
  if (card.type === "wildLocation") state.wildLocationPile.push(card);
  else if (card.type === "wildIndustry") state.wildIndustryPile.push(card);
  else state.discard.push(card);
  return true;
}

export function drawCards(state: GameState, playerId: number, n: number): number {
  const p = state.players[playerId];
  let drawn = 0;
  while (drawn < n && state.deck.length > 0 && p.hand.length < HAND_SIZE) {
    p.hand.push(state.deck.pop()!);
    drawn++;
  }
  return drawn;
}

/** Refill the hand to 8 (no-op when the deck is empty). */
export function refillHand(state: GameState, playerId: number): void {
  const p = state.players[playerId];
  if (state.deck.length === 0) return;
  drawCards(state, playerId, HAND_SIZE - p.hand.length);
}

export function hasWildInHand(p: PlayerState): boolean {
  return p.hand.some((c) => c.type === "wildLocation" || c.type === "wildIndustry");
}

export function nextUnusedTile(p: PlayerState, type: IndustryType) {
  return p.tiles[type].find((t) => !t.used);
}

/** Player's remaining industry stacks summary (for the UI). */
export function remainingTiles(p: PlayerState): Record<IndustryType, { count: number; nextLevel: number | null }> {
  const out = {} as Record<IndustryType, { count: number; nextLevel: number | null }>;
  for (const type of Object.keys(p.tiles) as IndustryType[]) {
    const rem = p.tiles[type].filter((t) => !t.used);
    out[type] = { count: rem.length, nextLevel: rem.length ? rem[0].def.level : null };
  }
  return out;
}

export { PRODUCER, SELLABLE, TILE_DEFS };
