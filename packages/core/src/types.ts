// ============================================================
// Brass: Birmingham — core type definitions
// ============================================================

export type Era = "canal" | "rail";

export type IndustryType =
  | "coal"
  | "iron"
  | "cotton"
  | "manufactured"
  | "pottery"
  | "brewery";

export type ResourceType = "coal" | "iron" | "beer";

export type CardType =
  | "location"
  | "industry"
  | "wildLocation"
  | "wildIndustry";

export type ActionType =
  | "build"
  | "network"
  | "develop"
  | "sell"
  | "loan"
  | "scout"
  | "pass";

/** Player colors (red / yellow / purple / white like the physical game). */
export const PLAYER_COLORS = ["#e0524a", "#e8b53a", "#9a6bd6", "#d9d0c2"] as const;
export const PLAYER_NAMES = ["红方 Red", "黄方 Yellow", "紫方 Purple", "白方 White"] as const;

// ---------- Static definitions ----------

/** One industry tile definition (a level within an industry stack). */
export interface TileDef {
  type: IndustryType;
  level: number;
  cost: number;          // money cost to build
  coalCost: number;      // coal consumed to build
  ironCost: number;      // iron consumed to build
  beerCost: number;      // beer consumed to sell (sellable tiles only)
  vp: number;            // victory points when flipped and scored
  income: number;        // income SPACES gained when flipped
  linkVP: number;        // link icons printed on the tile (link scoring)
  cubes: number;         // production cubes placed on tile when built (coal/iron/brewery)
  canalEra: boolean;     // may be built in the canal era
  railEra: boolean;      // may be built in the rail era
  developable: boolean;  // false for pottery tiles with the lightbulb icon
  count: number;         // number of copies of this tile per player
}

export interface CityDef {
  id: string;
  name: string;
  nameZh: string;
  region: string;
  /** Each slot is the list of industry icons shown on that space (1 or 2). */
  slots: IndustryType[][];
  x: number;
  y: number;
}

export interface MerchantDef {
  id: string;
  name: string;
  nameZh: string;
  slots: number;
  minPlayers: number;
  bonusType: "vp" | "money" | "income" | "develop";
  bonusAmount: number;
  x: number;
  y: number;
}

export interface ConnectionDef {
  id: string;
  a: string;
  b: string;
  canal: boolean;  // canal line exists on this route
  rail: boolean;   // rail line exists on this route
  viaBrewery?: string; // farm brewery attached to this route
}

export type MerchantBuys = IndustryType[] | "any" | "blank";

export interface MerchantTileDef {
  buys: MerchantBuys;
}

// ---------- Cards ----------

export interface Card {
  id: string;
  type: CardType;
  city?: string;             // location cards
  industries?: IndustryType[]; // industry cards (1-2 icons)
}

// ---------- Live state ----------

export interface PlacedTile {
  id: string;
  owner: number;          // player index
  type: IndustryType;
  level: number;
  era: Era;               // era in which it was built
  flipped: boolean;
  cubes: number;          // remaining production cubes / beer barrels on the tile
  linkVP: number;
  vp: number;
  income: number;
}

export interface CityState {
  id: string;
  slots: (PlacedTile | null)[];
}

export interface RouteState {
  id: string;
  canal?: { owner: number; era: Era };
  rail?: { owner: number; era: Era };
}

export interface FarmState {
  id: string;
  tile: PlacedTile | null;
}

export interface MerchantSlotState {
  /** unique slot id (a location may have several merchant slots) */
  id: string;
  locationId: string;
  tile: MerchantTileDef;
  hasBeer: boolean;
}

export interface MarketRow {
  name: "coal" | "iron";
  /** slots sorted cheapest -> most expensive; each holds a quantity. */
  slots: { price: number; qty: number }[];
  emptyPrice: number;
}

export interface PlayerTile {
  def: TileDef;
  used: boolean; // built on board or removed by develop
}

export interface PlayerState {
  id: number;
  name: string;
  color: string;
  isAI: boolean;
  seat: number;
  money: number;
  incomeSpace: number; // position on the progress track (0..99)
  vp: number;
  hand: Card[];
  discard: Card[];
  tiles: Record<IndustryType, PlayerTile[]>;
  spent: number;       // money on character tile this round (turn order)
  linksLeft: number;   // 14 link tiles per player
}

export interface LogEntry {
  seq: number;
  round: number;
  era: Era;
  player: number;
  action: ActionType | "system" | "roundEnd" | "eraEnd" | "gameEnd";
  message: string;
}

export interface FinalScoreEntry {
  player: number;
  name: string;
  linkVP: number;
  industryVP: number;
  totalVP: number;
  income: number;
  money: number;
}

export interface GameState {
  players: PlayerState[];
  playerCount: number;
  era: Era;
  round: number;
  turnOrder: number[];      // player ids in turn order
  currentPlayer: number;    // index into turnOrder
  actionsTaken: number;     // actions taken in the current turn
  phase: "playing" | "finished";
  deck: Card[];
  discard: Card[];          // shared discard pile (bottom = end)
  wildLocationPile: Card[];
  wildIndustryPile: Card[];
  cities: Record<string, CityState>;
  routes: Record<string, RouteState>;
  farms: Record<string, FarmState>;
  merchants: MerchantSlotState[];
  coalMarket: MarketRow;
  ironMarket: MarketRow;
  log: LogEntry[];
  seq: number;              // action sequence counter
  winnerIds?: number[];
  finalScores?: FinalScoreEntry[];
}

// ---------- Action payloads ----------

export interface SellPlanEntry {
  tileId: string;
  /** Merchant location used for the sale (must accept the industry, be
   *  connected). If provided and it has beer, beer may be consumed from it. */
  merchantId?: string;
  useMerchantBeer?: boolean;
}

export type ActionPayload =
  | { type: "build"; cardId: string; cityId: string; industry: IndustryType }
  | { type: "network"; cardId: string; routeId: string; secondRouteId?: string }
  | { type: "develop"; cardId: string; industries: IndustryType[] } // 1-2 tiles
  | { type: "sell"; cardId: string; plan: SellPlanEntry[] }
  | { type: "loan"; cardId: string }
  | { type: "scout"; cardId: string; extraCardIds: string[] }
  | { type: "pass"; cardId: string };

export interface ActionResult {
  ok: boolean;
  error?: string;
  log?: string;
}

// ---------- Room / connection ----------

export interface RoomConfig {
  mode: "solo" | "hotseat" | "online";
  playerCount: 2 | 3 | 4;
  /** number of AI players to fill (solo/online) */
  aiCount?: number;
}

export interface RoomPlayerInfo {
  id: string;
  name: string;
  seat: number;
  isAI: boolean;
  ready: boolean;
  color: string;
}

export interface RoomInfo {
  code: string;
  host: string;
  config: RoomConfig;
  players: RoomPlayerInfo[];
  started: boolean;
  gameOver?: boolean;
  winnerIds?: number[];
  finalScores?: FinalScoreEntry[];
}
