import { create } from "zustand";
import type {
  ActionPayload, ActionType, Card, GameState, IndustryType, RoomConfig, RoomInfo, SellPlanEntry,
} from "@brass/core";
import {
  getBuildOptions, getNetworkOptions, getSellTargets, incomeLevelOf, INDUSTRY_NAMES,
} from "@brass/core";
import { LocalGameConnection, OnlineGameConnection, type GameConnection } from "../net/connection";

// ============================================================
// Global UI store
// ============================================================

export interface Toast { id: number; text: string; kind: "error" | "info" | "success" }

export interface UiState {
  screen: "lobby" | "game";
  connection: GameConnection | null;
  room: RoomInfo | null;
  myPlayerId: string | null;
  mySeat: number | null;
  game: GameState | null;
  onlineConnected: boolean;

  // interaction state
  action: ActionType | null;
  selectedCardId: string | null;
  selectedTiles: string[];
  routePlan: string[];       // network: [first, second?]
  doubleRail: boolean;
  modal: ModalState | null;
  toasts: Toast[];
  history: GameState[];
  replayIndex: number | null;
  lastResult: string | null; // last action result label

  // interaction functions (attached at module load)
  selectAction: (a: ActionType | null) => void;
  selectCard: (id: string | null) => void;
  selectTile: (id: string) => void;
  setDoubleRail: (v: boolean) => void;
  clickCity: (id: string) => void;
  pickIndustry: (city: string, industry: IndustryType, cardIds: string[]) => void;
  clickRoute: (id: string) => void;
  confirmSell: () => void;
  confirmSellPlan: (cardId: string, plan: SellPlanEntry[]) => void;
  confirmDevelop: (cardId: string, types: IndustryType[]) => void;
  confirmLoan: (cardId: string) => void;
  confirmScout: (ids: string[]) => void;
  openCardPicker: (title: string, cards: Card[], onPick: (cardId: string) => void) => void;
  confirmCardPick: (cardId: string) => void;
  cancelCardPick: () => void;
  closeModal: () => void;
  openReplay: () => void;
  openHelp: () => void;
  setReplayIndex: (i: number | null) => void;
  doPass2: () => void;
  leaveGame: () => void;
}

export type ModalState =
  | { kind: "industry"; cityId: string; options: { industry: IndustryType; overbuild: boolean; cost: number; cardIds: string[] }[] }
  | { kind: "develop" }
  | { kind: "loan" }
  | { kind: "scout" }
  | { kind: "score" }
  | { kind: "replay" }
  | { kind: "help" }
  | { kind: "sell"; plan: SellPlanEntry[] }
  | { kind: "pickCard"; title: string; cards: Card[] };

let toastSeq = 1;

/** callback awaiting a card choice (used by openCardPicker) */
let pendingPick: ((cardId: string) => void) | null = null;

export function openCardPicker(title: string, cards: Card[], onPick: (cardId: string) => void) {
  pendingPick = onPick;
  useGame.setState({ modal: { kind: "pickCard", title, cards } });
}

export function confirmCardPick(cardId: string) {
  const cb = pendingPick;
  pendingPick = null;
  useGame.setState({ modal: null });
  if (cb) cb(cardId);
}

export function cancelCardPick() {
  pendingPick = null;
  useGame.setState({ modal: null });
}

export const useGame = create<UiState>((set, get) => ({
  screen: "lobby",
  connection: null,
  room: null,
  myPlayerId: null,
  mySeat: null,
  game: null,
  onlineConnected: false,

  action: null,
  selectedCardId: null,
  selectedTiles: [],
  routePlan: [],
  doubleRail: false,
  modal: null,
  toasts: [],
  history: [],
  replayIndex: null,
  lastResult: null,

  // interaction functions (declared below; hoisted function declarations)
  selectAction,
  selectCard,
  selectTile,
  setDoubleRail,
  clickCity,
  pickIndustry,
  clickRoute,
  confirmSell,
  confirmSellPlan,
  confirmDevelop,
  confirmLoan,
  confirmScout,
  openCardPicker,
  confirmCardPick,
  cancelCardPick,
  closeModal,
  openReplay,
  openHelp,
  setReplayIndex,
  doPass2: doPass,
  leaveGame,
}));

// ---------------- actions (setters) ----------------

export function toast(text: string, kind: Toast["kind"] = "info") {
  useGame.setState((s) => ({
    toasts: [...s.toasts.slice(-4), { id: toastSeq++, text, kind }],
  }));
  setTimeout(() => {
    useGame.setState((s) => ({ toasts: s.toasts.slice(1) }));
  }, 3200);
}

function setConnection(conn: GameConnection | null) {
  useGame.setState({ connection: conn });
}

export function connectLocal(config: RoomConfig, name: string) {
  const conn = new LocalGameConnection(config, name);
  conn.subscribe(onState);
  setConnection(conn);
  useGame.setState({ screen: "game", myPlayerId: "seat-0", mySeat: 0, onlineConnected: true });
  conn.start();
}

export async function connectOnlineCreate(name: string, config: RoomConfig): Promise<{ ok: boolean; error?: string }> {
  const conn = new OnlineGameConnection();
  conn.subscribe(onState);
  conn.onError((msg) => toast(msg, "error"));
  const res = await conn.createRoom(name, config);
  if (!res.ok) {
    toast(res.error ?? "创建房间失败", "error");
    return { ok: false, error: res.error };
  }
  setConnection(conn);
  useGame.setState({ screen: "game", myPlayerId: res.playerId ?? null, mySeat: 0, onlineConnected: true });
  return { ok: true };
}

export async function connectOnlineJoin(code: string, name: string, playerId?: string | null): Promise<{ ok: boolean; error?: string }> {
  const conn = new OnlineGameConnection();
  conn.subscribe(onState);
  conn.onError((msg) => toast(msg, "error"));
  const res = await conn.joinRoom(code, name, playerId ?? undefined);
  if (!res.ok) {
    toast(res.error ?? "加入房间失败", "error");
    return { ok: false, error: res.error };
  }
  setConnection(conn);
  useGame.setState({ screen: "game", myPlayerId: res.playerId ?? null, onlineConnected: true });
  const info = conn.getRoom();
  if (info) {
    const seat = info.players.find((p) => p.id === res.playerId)?.seat ?? 0;
    useGame.setState({ mySeat: seat });
  }
  return { ok: true };
}

function onState(game: GameState | null, room: RoomInfo | null) {
  const s = useGame.getState();
  const onlineConnected = s.connection?.mode === "local" ? true : (s.connection as OnlineGameConnection | null)?.connectedState ?? false;
  let mySeat = s.mySeat;
  // hotseat: the view follows the current player
  if (s.connection?.mode === "local" && room?.config.mode === "hotseat" && game) {
    mySeat = game.turnOrder[game.currentPlayer];
  }
  useGame.setState({
    game,
    room,
    mySeat,
    onlineConnected,
    action: null,
    selectedCardId: null,
    selectedTiles: [],
    routePlan: [],
  });
  if (game) {
    // keep replay history (cap size)
    useGame.setState((st) => ({ history: [...st.history.slice(-399), game] }));
    if (game.phase === "finished") {
      useGame.setState({ modal: { kind: "score" } });
    }
  }
}

export function leaveGame() {
  const conn = useGame.getState().connection;
  conn?.leave();
  useGame.setState({
    screen: "lobby",
    connection: null,
    room: null,
    game: null,
    myPlayerId: null,
    mySeat: null,
    action: null,
    modal: null,
    history: [],
    replayIndex: null,
  });
}

export function setReady(ready: boolean) {
  useGame.getState().connection?.setReady(ready);
}

export function startGame() {
  useGame.getState().connection?.start();
}

// ---------------- interaction ----------------

export function selectAction(action: ActionType | null) {
  const s = useGame.getState();
  if (action === null) {
    useGame.setState({ action: null, selectedCardId: null, selectedTiles: [], routePlan: [] });
    return;
  }
  if (!s.game || s.game.phase !== "playing") return;
  const seat = s.mySeat ?? 0;
  if (currentSeat(s.game) !== seat) {
    toast("还没轮到你", "error");
    return;
  }
  useGame.setState({ action, selectedCardId: null, selectedTiles: [], routePlan: [], doubleRail: false, modal: null });
  if (action === "loan") useGame.setState({ modal: { kind: "loan" } });
  if (action === "develop") useGame.setState({ modal: { kind: "develop" } });
  if (action === "scout") useGame.setState({ modal: { kind: "scout" } });
  if (action === "pass") doPass();
}

function currentSeat(game: GameState): number {
  return game.turnOrder[game.currentPlayer];
}

export function selectCard(cardId: string | null) {
  useGame.setState({ selectedCardId: cardId });
}

export function selectTile(tileId: string) {
  const s = useGame.getState();
  if (s.action !== "sell") return;
  const tiles = s.selectedTiles.includes(tileId)
    ? s.selectedTiles.filter((t) => t !== tileId)
    : [...s.selectedTiles, tileId];
  useGame.setState({ selectedTiles: tiles });
}

export function setDoubleRail(v: boolean) {
  useGame.setState({ doubleRail: v, routePlan: [] });
}

/** Build/industry selection from the board. */
export async function clickCity(cityId: string) {
  const s = useGame.getState();
  if (!s.game || s.action !== "build") return;
  const seat = s.mySeat ?? 0;
  let options = getBuildOptions(s.game, seat).filter((o) => o.cityId === cityId);
  if (s.selectedCardId) options = options.filter((o) => o.cardId === s.selectedCardId);
  if (options.length === 0) return;
  // group options by industry (each with its possible cards)
  const byIndustry = new Map<IndustryType, typeof options>();
  for (const o of options) {
    const list = byIndustry.get(o.industry) ?? [];
    list.push(o);
    byIndustry.set(o.industry, list);
  }
  if (byIndustry.size === 1) {
    const [industry, opts] = [...byIndustry.entries()][0];
    await pickCardForOptions(`建造 ${INDUSTRY_NAMES[industry].zh}：选择要打出的牌`, opts, (o) =>
      doAction({ type: "build", cardId: o.cardId, cityId, industry: o.industry }),
    );
    return;
  }
  // multiple industries possible -> industry picker
  useGame.setState({
    modal: {
      kind: "industry",
      cityId,
      options: [...byIndustry.entries()].map(([industry, opts]) => ({
        industry,
        overbuild: opts.some((o) => o.overbuild),
        cost: opts[0].cost,
        cardIds: opts.map((o) => o.cardId),
      })),
    },
  });
}

export function pickIndustry(cityId: string, industry: IndustryType, cardIds: string[]) {
  useGame.setState({ modal: null });
  const s = useGame.getState();
  if (!s.game) return;
  const seat = s.mySeat ?? 0;
  const hand = s.game.players[seat].hand;
  const cards = hand.filter((c) => cardIds.includes(c.id));
  if (cards.length <= 1) {
    void doAction({ type: "build", cardId: cardIds[0], cityId, industry });
    return;
  }
  openCardPicker(`建造 ${INDUSTRY_NAMES[industry].zh}：选择要打出的牌`, cards, (cardId) => {
    void doAction({ type: "build", cardId, cityId, industry });
  });
}

/** Execute an action option; when several cards can pay for it, let the player choose. */
async function pickCardForOptions<T extends { cardId: string }>(
  title: string,
  opts: T[],
  run: (opt: T) => Promise<void>,
) {
  if (opts.length === 0) return;
  const distinct = [...new Set(opts.map((o) => o.cardId))];
  if (distinct.length <= 1) {
    await run(opts[0]);
    return;
  }
  const s = useGame.getState();
  const seat = s.mySeat ?? 0;
  const hand = s.game?.players[seat].hand ?? [];
  const cards = hand.filter((c) => distinct.includes(c.id));
  if (cards.length <= 1) {
    await run(opts[0]);
    return;
  }
  openCardPicker(title, cards, (cardId) => {
    const opt = opts.find((o) => o.cardId === cardId) ?? opts[0];
    void run(opt);
  });
}

export async function clickRoute(routeId: string) {
  const s = useGame.getState();
  if (!s.game || s.action !== "network") return;
  const seat = s.mySeat ?? 0;
  const options = getNetworkOptions(s.game, seat).filter((o) => o.routeId === routeId);
  if (options.length === 0) return;

  if (s.doubleRail && s.game.era === "rail") {
    const plan = s.routePlan;
    if (plan.length === 0) {
      useGame.setState({ routePlan: [routeId] });
      return;
    }
    if (plan[0] === routeId) {
      useGame.setState({ routePlan: [] });
      return;
    }
    // find an option that pairs these two routes
    const paired = options.find((o) => o.secondRouteId === plan[0]) ?? getNetworkOptions(s.game, seat).find((o) => o.secondRouteId === routeId && o.routeId === plan[0]);
    if (paired) {
      await pickCardForOptions("双铁路：选择要打出的牌", [paired], (o) =>
        doAction({ type: "network", cardId: o.cardId, routeId: o.routeId, secondRouteId: o.secondRouteId }),
      );
    } else {
      toast("这两条线路不能组成双铁路", "error");
    }
    return;
  }

  const opts = options.filter((o) => !o.secondRouteId);
  if (opts.length > 0) {
    await pickCardForOptions("网络：选择要打出的牌", opts, (o) =>
      doAction({ type: "network", cardId: o.cardId, routeId }),
    );
  }
}

export function confirmSell() {
  const s = useGame.getState();
  if (s.action !== "sell" || s.selectedTiles.length === 0) return;
  const seat = s.mySeat ?? 0;
  if (!s.game) return;
  const targets = getSellTargets(s.game, seat);
  const plan: SellPlanEntry[] = s.selectedTiles.map((tileId) => {
    const t = targets.find((x) => x.tileId === tileId);
    const withBeer = t?.merchants.filter((m) => m.hasBeer) ?? [];
    const chosen = withBeer[0] ?? t?.merchants[0];
    return {
      tileId,
      merchantId: chosen?.id,
      useMerchantBeer: !!chosen?.hasBeer,
    };
  });
  useGame.setState({ modal: { kind: "sell", plan } });
}

export async function confirmSellPlan(cardId: string, plan: SellPlanEntry[]) {
  useGame.setState({ modal: null });
  const s = useGame.getState();
  if (!s.game) return;
  await doAction({ type: "sell", cardId, plan });
}

export async function confirmDevelop(cardId: string, industries: IndustryType[]) {
  useGame.setState({ modal: null });
  const s = useGame.getState();
  if (!s.game) return;
  await doAction({ type: "develop", cardId, industries });
}

export async function confirmLoan(cardId: string) {
  useGame.setState({ modal: null });
  const s = useGame.getState();
  if (!s.game) return;
  await doAction({ type: "loan", cardId });
}

export async function confirmScout(cardIds: string[]) {
  useGame.setState({ modal: null });
  if (cardIds.length !== 3) return;
  const s = useGame.getState();
  if (!s.game) return;
  const seat = s.mySeat ?? 0;
  await doAction({ type: "scout", cardId: cardIds[0], extraCardIds: cardIds.slice(1) });
}

async function doPass() {
  const s = useGame.getState();
  if (!s.game) return;
  const seat = s.mySeat ?? 0;
  const hand = s.game.players[seat].hand;
  if (hand.length === 0) {
    toast("没有可弃的牌，无法跳过", "error");
    return;
  }
  openCardPicker("跳过需弃 1 张牌（不执行任何操作）", hand, (cardId) => {
    void doAction({ type: "pass", cardId });
  });
}

async function doAction(payload: ActionPayload) {
  const conn = useGame.getState().connection;
  if (!conn) return;
  const res = await conn.sendAction(payload);
  if (res.ok) {
    toast(actionLabel(payload), "success");
  } else {
    toast(res.error ?? "行动失败", "error");
  }
}

function actionLabel(p: ActionPayload): string {
  switch (p.type) {
    case "build": return "建造完成";
    case "network": return p.secondRouteId ? "双铁路完成" : "连线完成";
    case "develop": return "开发完成";
    case "sell": return `出售 ${p.plan.length} 个建筑`;
    case "loan": return "贷款 £30";
    case "scout": return "侦察完成";
    case "pass": return "跳过行动";
  }
}

// ---------------- derived helpers ----------------

export function myIncomeLevel(): number {
  const s = useGame.getState();
  if (!s.game || s.mySeat === null) return 0;
  return incomeLevelOf(s.game.players[s.mySeat].incomeSpace);
}

export function closeModal() {
  useGame.setState({ modal: null });
}

export function openReplay() {
  useGame.setState({ modal: { kind: "replay" }, replayIndex: null });
}

export function openHelp() {
  useGame.setState({ modal: { kind: "help" } });
}

export function setReplayIndex(i: number | null) {
  useGame.setState({ replayIndex: i });
}



