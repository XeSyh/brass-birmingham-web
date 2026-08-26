import type { ActionPayload, ActionResult, FinalScoreEntry, GameState, PlacedTile } from "./types.js";
import { CONNECTIONS, isCity, isFarm, isMerchant } from "./data/board.js";
import { TILE_DEFS } from "./data/industries.js";
import { incomeLevelOf } from "./actions.js";
import { currentPlayerId, drawCards, log, refillHand } from "./state.js";
import { applyAction } from "./actions.js";

// ============================================================
// Turn flow
// ============================================================

/** Called after each successful action. */
export function afterAction(state: GameState): void {
  if (state.phase !== "playing") return;
  const max = actionsPerTurnLocal(state);
  if (state.actionsTaken >= max) {
    endTurn(state);
  } else {
    // If the player cannot possibly act any more, end their turn.
    const p = state.players[currentPlayerId(state)];
    if (p.hand.length === 0) endTurn(state);
  }
}

function actionsPerTurnLocal(state: GameState): number {
  return state.era === "canal" && state.round === 1 ? 1 : 2;
}

export function endTurn(state: GameState): void {
  if (state.phase !== "playing") return;
  const playerId = currentPlayerId(state);
  refillHand(state, playerId);

  state.currentPlayer++;
  if (state.currentPlayer >= state.turnOrder.length) {
    state.currentPlayer = 0;
    endRound(state);
  } else {
    state.actionsTaken = 0;
    const next = currentPlayerId(state);
    log(state, -1, "system", `轮到 ${state.players[next].name}`);
    // skip players who cannot act at all
    const p = state.players[next];
    if (p.hand.length === 0 && state.deck.length === 0) {
      endTurn(state);
    }
  }
}

export function endRound(state: GameState): void {
  if (state.phase !== "playing") return;
  const finalRound = state.era === "rail" && deckAndHandsExhausted(state);

  // 1. turn order: least spent goes first; ties keep relative order
  const order = state.turnOrder.slice().sort((a, b) => {
    const pa = state.players[a];
    const pb = state.players[b];
    if (pa.spent !== pb.spent) return pa.spent - pb.spent;
    return state.turnOrder.indexOf(a) - state.turnOrder.indexOf(b);
  });
  state.turnOrder = order;
  state.currentPlayer = 0;
  state.actionsTaken = 0;

  // spent money is simply returned to the bank (deducted when paid)
  for (const p of state.players) p.spent = 0;

  // 2. income collection (not at the end of the final round of the game)
  if (!finalRound) {
    for (const p of state.players) {
      const level = incomeLevelOf(p.incomeSpace);
      if (level >= 0) {
        p.money += level;
        log(state, p.id, "roundEnd", `${p.name} 领取收入 £${level}`);
      } else {
        const hadShortfall = payNegativeIncome(state, p.id, -level);
        log(state, p.id, "roundEnd", `${p.name} 收入为负（${level}），向银行支付 £${-level}${hadShortfall ? "（变卖建筑弥补）" : ""}`);
      }
    }
  }
  state.round++;

  // 3. era check
  if (deckAndHandsExhausted(state)) {
    if (state.era === "canal") endCanalEra(state);
    else endGame(state);
  } else {
    log(state, -1, "system", `第 ${state.round} 轮开始`);
    // skip players who cannot act at the start of a round
    const first = state.players[currentPlayerId(state)];
    if (first.hand.length === 0 && state.deck.length === 0) {
      endTurn(state);
    }
  }
}

function deckAndHandsExhausted(state: GameState): boolean {
  if (state.deck.length > 0) return false;
  return state.players.every((p) => p.hand.length === 0);
}

/** Pay a negative income shortfall: remove board tiles at half cost, then VP. */
function payNegativeIncome(state: GameState, playerId: number, amount: number): boolean {
  const player = state.players[playerId];
  let remaining = amount;
  if (player.money >= remaining) {
    player.money -= remaining;
    return false;
  }
  remaining -= player.money;
  player.money = 0;
  const tiles = allTilesOnBoard(state).filter((t) => t.owner === playerId);
  let sold = false;
  for (const t of tiles) {
    if (remaining <= 0) break;
    const value = Math.floor(tileCost(t) / 2);
    if (value <= 0) continue;
    removeTileFromBoard(state, t);
    player.money += value;
    remaining -= value;
    sold = true;
    log(state, playerId, "system", `${player.name} 变卖 ${tileLabel(t)} 支付负收入（获 £${value}）`);
  }
  if (remaining > 0) {
    const loss = Math.min(player.vp, remaining);
    player.vp -= loss;
    log(state, playerId, "system", `${player.name} 无法支付负收入，损失 ${loss} VP`);
  }
  return sold;
}

function tileCost(t: PlacedTile): number {
  const def = TILE_DEFS.find((d) => d.type === t.type && d.level === t.level);
  return def ? def.cost : 0;
}

function tileLabel(t: PlacedTile): string {
  const names: Record<string, string> = {
    coal: "煤矿", iron: "铁厂", cotton: "棉纺厂", manufactured: "制造厂", pottery: "陶器厂", brewery: "啤酒厂",
  };
  return `${names[t.type] ?? t.type} L${t.level}`;
}

function allTilesOnBoard(state: GameState): PlacedTile[] {
  const out: PlacedTile[] = [];
  for (const city of Object.values(state.cities)) {
    for (const slot of city.slots) if (slot) out.push(slot);
  }
  for (const farm of Object.values(state.farms)) if (farm.tile) out.push(farm.tile);
  return out;
}

function removeTileFromBoard(state: GameState, t: PlacedTile): void {
  for (const city of Object.values(state.cities)) {
    for (let i = 0; i < city.slots.length; i++) {
      if (city.slots[i] && city.slots[i]!.id === t.id) {
        city.slots[i] = null;
        return;
      }
    }
  }
  for (const farm of Object.values(state.farms)) {
    if (farm.tile && farm.tile.id === t.id) {
      farm.tile = null;
      return;
    }
  }
}

// ============================================================
// Era scoring & transitions
// ============================================================

export function calculateEraScore(state: GameState): FinalScoreEntry[] {
  const scores: FinalScoreEntry[] = state.players.map((p) => ({
    player: p.id,
    name: p.name,
    linkVP: 0,
    industryVP: 0,
    totalVP: p.vp,
    income: incomeLevelOf(p.incomeSpace),
    money: p.money,
  }));

  for (const route of Object.values(state.routes)) {
    const link = route[state.era];
    if (!link) continue;
    const conn = CONNECTIONS.find((c) => c.id === route.id);
    if (!conn) continue;
    let value = 0;
    for (const loc of [conn.a, conn.b]) {
      if (isCity(loc)) {
        for (const slot of state.cities[loc].slots) {
          if (slot) value += slot.linkVP;
        }
      } else if (isMerchant(loc)) {
        value += 2;
      } else if (isFarm(loc)) {
        const farm = state.farms[loc];
        if (farm.tile) value += farm.tile.linkVP;
      }
    }
    if (conn.viaBrewery) {
      const farm = state.farms[conn.viaBrewery];
      if (farm.tile) value += farm.tile.linkVP;
    }
    const s = scores.find((x) => x.player === link.owner);
    if (s) s.linkVP += value;
  }

  for (const t of allTilesOnBoard(state)) {
    if (t.flipped) {
      const s = scores.find((x) => x.player === t.owner);
      if (s) s.industryVP += t.vp;
    }
  }

  for (const s of scores) {
    state.players[s.player].vp += s.linkVP + s.industryVP;
    s.totalVP = state.players[s.player].vp;
  }
  return scores;
}

export function endCanalEra(state: GameState): void {
  const scores = calculateEraScore(state);
  log(state, -1, "eraEnd", "运河时代结束", `连线 ${scores.map((s) => `${s.name}+${s.linkVP}`).join(" ")}；建筑 ${scores.map((s) => `${s.name}+${s.industryVP}`).join(" ")}`);

  for (const route of Object.values(state.routes)) {
    if (route.canal) {
      state.players[route.canal.owner].linksLeft++;
      delete route.canal;
    }
  }

  for (const city of Object.values(state.cities)) {
    for (let i = 0; i < city.slots.length; i++) {
      const s = city.slots[i];
      if (s && s.level === 1) city.slots[i] = null;
    }
  }
  for (const farm of Object.values(state.farms)) {
    if (farm.tile && farm.tile.level === 1) farm.tile = null;
  }

  for (const m of state.merchants) m.hasBeer = m.tile.buys !== "blank";

  for (const p of state.players) {
    for (const card of p.hand) {
      if (card.type === "wildLocation") state.wildLocationPile.push(card);
      else if (card.type === "wildIndustry") state.wildIndustryPile.push(card);
    }
    p.hand = [];
    p.discard = [];
  }

  const newDeck = state.discard.slice();
  state.discard = [];
  shuffleInPlace(newDeck, state);
  state.deck = newDeck;

  for (const p of state.players) drawCards(state, p.id, 8);

  state.era = "rail";
  state.round = 1;
  state.currentPlayer = 0;
  state.actionsTaken = 0;
  log(state, -1, "eraEnd", `铁路时代开始（${state.deck.length} 张牌重洗入牌库）`);
}

export function endGame(state: GameState): void {
  const scores = calculateEraScore(state);
  state.phase = "finished";
  const ranked = scores.slice().sort((a, b) => {
    if (b.totalVP !== a.totalVP) return b.totalVP - a.totalVP;
    if (b.income !== a.income) return b.income - a.income;
    return b.money - a.money;
  });
  const top = ranked[0];
  const winners = ranked.filter((s) => s.totalVP === top.totalVP && s.income === top.income && s.money === top.money).map((s) => s.player);
  state.winnerIds = winners;
  state.finalScores = scores;
  log(state, -1, "gameEnd", `游戏结束！${winners.map((w) => state.players[w].name).join("、")} 获胜`);
}

function shuffleInPlace<T>(arr: T[], state: GameState): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(pseudoRandom(state.seq + i) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function pseudoRandom(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ============================================================
// Public driver
// ============================================================

export function performAction(state: GameState, playerId: number, payload: ActionPayload): ActionResult {
  const result = applyAction(state, playerId, payload);
  if (result.ok) afterAction(state);
  return result;
}
