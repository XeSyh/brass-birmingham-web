import { useMemo, useState } from "react";
import type { GameState, IndustryType } from "@brass/core";
import {
  CITIES, CONNECTIONS, FARMS, MERCHANTS, REGION_COLORS,
  INDUSTRY_COLORS, INDUSTRY_NAMES,
} from "@brass/core";
import { getBuildOptions, getNetworkOptions, getSellTargets } from "@brass/core";
import { useGame, clickCity, clickRoute, selectTile } from "../store/gameStore";

const ICONS: Record<IndustryType, string> = {
  coal: "⛏", iron: "⚙", cotton: "🧵", manufactured: "📦", pottery: "🏺", brewery: "🍺",
};

// slot layout around a city node: bigger radius, clearer spacing
const SLOT_OFFSETS: Record<number, { dx: number; dy: number }[]> = {
  1: [{ dx: 26, dy: 0 }],
  2: [{ dx: 26, dy: 0 }, { dx: -26, dy: 0 }],
  3: [{ dx: 26, dy: 0 }, { dx: -26, dy: 22 }, { dx: -26, dy: -22 }],
  4: [{ dx: 26, dy: 0 }, { dx: -26, dy: 0 }, { dx: 0, dy: 26 }, { dx: 0, dy: -26 }],
};

interface HoverInfo {
  cityId: string;
  x: number;
  y: number;
}

export default function Board() {
  const game = useGame((s) => s.game);
  const action = useGame((s) => s.action);
  const mySeat = useGame((s) => s.mySeat);
  const selectedCardId = useGame((s) => s.selectedCardId);
  const selectedTiles = useGame((s) => s.selectedTiles);
  const routePlan = useGame((s) => s.routePlan);
  const doubleRail = useGame((s) => s.doubleRail);
  const replayIndex = useGame((s) => s.replayIndex);
  const [hover, setHover] = useState<HoverInfo | null>(null);

  const view = useMemo(() => {
    if (replayIndex !== null) return useGame.getState().history[replayIndex] ?? null;
    return game;
  }, [game, replayIndex]);

  if (!view || mySeat === null) return <div className="text-stone-500 p-8">加载中…</div>;
  const seat = replayIndex !== null ? -1 : mySeat;

  const buildCities = useMemo(() => {
    if (action !== "build" || seat < 0) return new Set<string>();
    let opts = getBuildOptions(view, seat);
    if (selectedCardId) opts = opts.filter((o) => o.cardId === selectedCardId);
    return new Set(opts.map((o) => o.cityId));
  }, [view, action, seat, selectedCardId]);

  const networkRoutes = useMemo(() => {
    if (action !== "network" || seat < 0) return { first: new Set<string>(), second: new Set<string>() };
    let opts = getNetworkOptions(view, seat);
    if (selectedCardId) opts = opts.filter((o) => o.cardId === selectedCardId);
    const first = new Set<string>();
    const second = new Set<string>();
    for (const o of opts) {
      if (routePlan.length === 0) {
        first.add(o.routeId);
        if (o.secondRouteId) second.add(o.secondRouteId);
      } else if (o.secondRouteId) {
        if (o.routeId === routePlan[0]) second.add(o.secondRouteId);
        else if (o.secondRouteId === routePlan[0]) second.add(o.routeId);
      } else {
        first.add(o.routeId);
      }
    }
    return { first, second };
  }, [view, action, seat, selectedCardId, routePlan]);

  const sellTiles = useMemo(() => {
    if (action !== "sell" || seat < 0) return new Set<string>();
    return new Set(getSellTargets(view, seat).map((t) => t.tileId));
  }, [view, action, seat]);

  const canInteract = view.phase === "playing" && view.turnOrder[view.currentPlayer] === seat && seat >= 0;

  const onMove = (e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setHover({ cityId: hover?.cityId ?? "", x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <div className="relative" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      <svg viewBox="0 0 860 812" className="w-full h-auto select-none" style={{ background: "transparent" }}>
        <defs>
          <radialGradient id="land" cx="50%" cy="45%" r="75%">
            <stop offset="0%" stopColor="#3a3d33" />
            <stop offset="60%" stopColor="#2c2f27" />
            <stop offset="100%" stopColor="#1d201b" />
          </radialGradient>
          <linearGradient id="river" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2c5f6e" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#1d3f4a" stopOpacity="0.5" />
          </linearGradient>
        </defs>

        <rect x="0" y="0" width="860" height="812" rx="12" fill="url(#land)" stroke="#3a3d33" strokeWidth="2" />

        {/* decorative rivers */}
        <path d="M-20 600 C 120 560, 180 640, 260 640 S 400 660, 470 700 S 640 760, 880 720" fill="none" stroke="url(#river)" strokeWidth="10" strokeLinecap="round" opacity="0.35" />
        <path d="M-20 90 C 200 100, 330 60, 470 130 S 700 200, 880 150" fill="none" stroke="url(#river)" strokeWidth="8" strokeLinecap="round" opacity="0.25" />
        <text x="20" y="800" fill="#6b7280" fontSize="10" opacity="0.8">塞文河 Severn</text>
        <text x="600" y="120" fill="#6b7280" fontSize="10" opacity="0.8">特伦特河 Trent</text>

        {/* routes */}
        {CONNECTIONS.map((conn) => {
          const posA = locPos(conn.a);
          const posB = locPos(conn.b);
          const route = view.routes[conn.id];
          const canal = route?.canal;
          const rail = route?.rail;
          const link = view.era === "canal" ? canal : rail;
          const legalFirst = networkRoutes.first.has(conn.id);
          const legalSecond = networkRoutes.second.has(conn.id);
          const isPlanned = routePlan.includes(conn.id);
          const stroke = link
            ? view.era === "canal" ? "#7fb3d5" : "#b45309"
            : "#4b5563";
          const width = link ? 5 : 2;
          const dash = link ? "none" : "6 5";
          return (
            <g key={conn.id}>
              <line
                x1={posA.x} y1={posA.y} x2={posB.x} y2={posB.y}
                stroke={stroke}
                strokeWidth={width + (legalFirst || legalSecond ? 4 : 0)}
                strokeDasharray={dash}
                strokeLinecap="round"
                opacity={link ? 0.95 : 0.55}
                className={(legalFirst || legalSecond) && canInteract ? "pulse-glow cursor-pointer" : ""}
                onClick={() => {
                  if (!canInteract || action !== "network") return;
                  if (legalFirst || legalSecond) clickRoute(conn.id);
                }}
              >
                <title>{routeLabel(conn, view, legalFirst, legalSecond)}</title>
              </line>
              {link && (
                <g>
                  <circle cx={(posA.x + posB.x) / 2} cy={(posA.y + posB.y) / 2} r="7" fill={view.era === "canal" ? "#1f4a63" : "#7c2d12"} stroke={stroke} strokeWidth="1.5" opacity="0.9" />
                  <text x={(posA.x + posB.x) / 2 + 4} y={(posA.y + posB.y) / 2 + 4} fontSize="11" fill={view.era === "canal" ? "#a8cfe8" : "#fcd34d"}>
                    {view.era === "canal" ? "⛵" : "🚂"}
                  </text>
                </g>
              )}
              {(legalFirst || legalSecond) && (
                <circle cx={(posA.x + posB.x) / 2} cy={(posA.y + posB.y) / 2} r="12" fill="none" stroke="#facc15" strokeWidth="2" strokeDasharray="4 3" className="pulse-glow" />
              )}
              {isPlanned && <circle cx={(posA.x + posB.x) / 2} cy={(posA.y + posB.y) / 2} r="10" fill="#facc15" opacity="0.5" />}
            </g>
          );
        })}

        {/* merchants */}
        {Object.values(MERCHANTS).map((m) => {
          const slots = view.merchants.filter((x) => x.locationId === m.id);
          if (slots.length === 0) return null;
          const hasBeer = slots.some((s) => s.hasBeer);
          return (
            <g key={m.id}>
              <rect x={m.x - 30} y={m.y - 16} width="60" height="32" rx="5" fill="#3b2f14" stroke="#8a6d1f" strokeWidth="1.5" />
              <text x={m.x} y={m.y + 3} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#f3d27a">{m.nameZh}</text>
              <text x={m.x} y={m.y + 16} textAnchor="middle" fontSize="8" fill="#a8893c">{bonusText(m)}</text>
              {hasBeer && <circle cx={m.x + 34} cy={m.y - 10} r="5" fill="#eab308" stroke="#713f12" strokeWidth="1" />}
            </g>
          );
        })}

        {/* farms */}
        {Object.values(FARMS).map((f) => {
          const tile = view.farms[f.id].tile;
          return (
            <g key={f.id}>
              <circle cx={f.x} cy={f.y} r="17" fill="#274d2a" stroke="#4d7c4f" strokeWidth="1.5" strokeDasharray="3 2" />
              <text x={f.x} y={f.y + 5} textAnchor="middle" fontSize="14">🍺</text>
              <text x={f.x} y={f.y + 23} textAnchor="middle" fontSize="8" fill="#86c98a">{tile ? `L${tile.level}` : "农场"}</text>
            </g>
          );
        })}

        {/* cities */}
        {Object.values(CITIES).map((city) => {
          const state = view.cities[city.id];
          const region = REGION_COLORS[city.region];
          const legal = buildCities.has(city.id);
          const offsets = SLOT_OFFSETS[city.slots.length] ?? SLOT_OFFSETS[1];
          return (
            <g
              key={city.id}
              onMouseEnter={() => setHover({ cityId: city.id, x: city.x, y: city.y })}
              onMouseLeave={() => setHover((h) => (h?.cityId === city.id ? null : h))}
            >
              {/* slots */}
              {city.slots.map((slotTypes, i) => {
                const o = offsets[i] ?? { dx: 26, dy: 0 };
                const tile = state.slots[i];
                const sx = city.x + o.dx;
                const sy = city.y + o.dy;
                const sellable = tile && sellTiles.has(tile.id) && canInteract;
                return (
                  <g key={i} onClick={() => {
                    if (!canInteract || action !== "sell" || !tile) return;
                    if (sellable) selectTile(tile.id);
                  }}>
                    {tile ? (
                      <g>
                        <rect
                          x={sx - 15} y={sy - 15} width="30" height="30" rx="5"
                          fill={INDUSTRY_COLORS[tile.type]}
                          stroke={tile.flipped ? "#fbbf24" : playerColor(view, tile.owner)}
                          strokeWidth={tile.flipped ? 2.5 : 2}
                          className={sellable ? "pulse-glow cursor-pointer" : ""}
                          opacity={sellable && !selectedTiles.includes(tile.id) ? 0.75 : 1}
                        >
                          <title>{tileLabel(tile, view)}</title>
                        </rect>
                        <rect x={sx - 15} y={sy - 15} width="30" height="30" rx="5" fill="none"
                          stroke={selectedTiles.includes(tile.id) ? "#fde047" : "none"} strokeWidth="3" />
                        <text x={sx} y={sy + 5} textAnchor="middle" fontSize="15">{ICONS[tile.type]}</text>
                        <text x={sx + 12} y={sy - 18} textAnchor="middle" fontSize="9" fontWeight="bold" fill="#e5e7eb">
                          {tile.flipped ? "✓已售" : `L${tile.level}`}
                        </text>
                        {/* remaining cubes/barrels on the tile — same token style as the markets */}
                        {tile.cubes > 0 && (
                          <g>
                            {Array.from({ length: Math.min(tile.cubes, 6) }).map((_, k) => (
                              <rect
                                key={k}
                                x={sx - 13 + (k % 2) * 7.5}
                                y={sy + 8.5 - Math.floor(k / 2) * 7.5}
                                width="6.5"
                                height="6.5"
                                rx="1.2"
                                fill={cubeFill(tile.type)}
                                stroke={cubeStroke(tile.type)}
                                strokeWidth="1"
                              />
                            ))}
                          </g>
                        )}
                      </g>
                    ) : (
                      <g>
                        {/* empty slot: per-industry tinted background, big icons */}
                        <rect
                          x={sx - 15} y={sy - 15} width="30" height="30" rx="5"
                          fill={slotBg(slotTypes)}
                          stroke={legal ? "#facc15" : "#5b6472"}
                          strokeWidth={legal ? 2.5 : 1}
                          strokeDasharray={legal ? "none" : "2.5 2.5"}
                          className={legal && canInteract ? "pulse-glow cursor-pointer" : ""}
                          onClick={() => { if (canInteract && action === "build" && legal) clickCity(city.id); }}
                        >
                          <title>{slotTypes.map((t) => INDUSTRY_NAMES[t].zh).join("/")}（空槽）</title>
                        </rect>
                        <SlotIcons x={sx} y={sy} types={slotTypes} />
                        {legal && canInteract && (
                          <text x={sx} y={sy - 18} textAnchor="middle" fontSize="9" fontWeight="bold" fill="#facc15">可建</text>
                        )}
                      </g>
                    )}
                  </g>
                );
              })}
              {/* city node */}
              <g onClick={() => { if (canInteract && action === "build" && legal) clickCity(city.id); }}>
                <circle
                  cx={city.x} cy={city.y} r="14"
                  fill={region.fill}
                  stroke={legal && canInteract ? "#facc15" : region.border}
                  strokeWidth={legal && canInteract ? 3 : 2}
                  className={legal && canInteract ? "pulse-glow cursor-pointer" : ""}
                />
                <text x={city.x} y={city.y + 4} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#f5f0e6">{city.nameZh.length > 4 ? city.nameZh.slice(0, 4) : city.nameZh}</text>
                <text x={city.x} y={city.y + 30} textAnchor="middle" fontSize="8" fill="#9ca3af">{city.name}</text>
              </g>
            </g>
          );
        })}
      </svg>

      {/* hover detail overlay */}
      {hover && hover.cityId && (
        <HoverCard cityId={hover.cityId} x={hover.x} y={hover.y} view={view} />
      )}
    </div>
  );
}

/** Dual-icon slot: draw both icons with a background split. */
function SlotIcons({ x, y, types }: { x: number; y: number; types: IndustryType[] }) {
  if (types.length === 1) {
    return (
      <text x={x} y={y + 5} textAnchor="middle" fontSize="15" fill="#f5f0e6" style={{ opacity: 0.95 }}>
        {ICONS[types[0]]}
      </text>
    );
  }
  return (
    <g>
      <rect x={x - 15} y={y - 15} width="15" height="30" fill={INDUSTRY_COLORS[types[0]]} opacity="0.5" />
      <rect x={x} y={y - 15} width="15" height="30" fill={INDUSTRY_COLORS[types[1]]} opacity="0.5" />
      <text x={x - 7.5} y={y + 5} textAnchor="middle" fontSize="13">{ICONS[types[0]]}</text>
      <text x={x + 7.5} y={y + 5} textAnchor="middle" fontSize="13">{ICONS[types[1]]}</text>
    </g>
  );
}

function HoverCard({ cityId, x, y, view }: { cityId: string; x: number; y: number; view: GameState }) {
  const city = CITIES[cityId];
  const state = view.cities[cityId];
  const LEFT = 360;
  const topClamp = Math.max(8, Math.min(y - 40, 620));
  const left = x > 520 ? x - LEFT - 24 : x + 20;
  return (
    <div
      className="absolute z-30 pointer-events-none card bg-ink-900/95 p-3 w-[360px] text-xs"
      style={{ left, top: topClamp }}
    >
      <div className="font-bold text-sm text-brass-200 mb-1">
        {city.nameZh} {city.name}
        <span className="text-stone-500 font-normal ml-2">{REGION_COLORS[city.region]?.label ?? city.region}</span>
      </div>
      <div className="space-y-1">
        {city.slots.map((slotTypes, i) => {
          const tile = state.slots[i];
          return (
            <div key={i} className="flex items-center gap-2 bg-ink-800 rounded px-2 py-1">
              <span className="w-6 text-center text-base">{slotTypes.map((t) => ICONS[t]).join("")}</span>
              <span className="text-stone-300">
                {slotTypes.map((t) => INDUSTRY_NAMES[t].zh).join("/")}
                {slotTypes.length === 2 && <span className="text-stone-500 text-[10px]">（双图标槽）</span>}
              </span>
              <span className="flex-1" />
              {tile ? (
                <span className="text-[11px]">
                  <span className="font-bold" style={{ color: playerColor(view, tile.owner) }}>
                    {view.players[tile.owner]?.name ?? `P${tile.owner}`}
                  </span>
                  {" "}L{tile.level}
                  <span className={tile.flipped ? "text-amber-300" : "text-stone-500"}>
                    {" "}{tile.flipped ? "✓已翻面" : "未翻面"}
                  </span>
                  {tile.cubes > 0 && <span className="text-stone-400"> · 资源×{tile.cubes}</span>}
                </span>
              ) : (
                <span className="text-emerald-400/80">空槽</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function routeLabel(conn: { a: string; b: string; id: string }, view: GameState, legalFirst: boolean, legalSecond: boolean): string {
  const link = view.routes[conn.id]?.[view.era];
  const base = `${locName(conn.a)} — ${locName(conn.b)}`;
  if (link) return `${base}：${view.players[link.owner]?.name ?? "?"} 的${view.era === "canal" ? "运河" : "铁路"}`;
  if (legalFirst || legalSecond) return `${base}：可修建${view.era === "canal" ? "运河（£3）" : "铁路（£5，耗1煤）"}`;
  return base;
}

function locName(id: string): string {
  if (CITIES[id]) return CITIES[id].nameZh;
  if (MERCHANTS[id]) return MERCHANTS[id].nameZh;
  if (FARMS[id]) return FARMS[id].nameZh;
  return id;
}

function locPos(id: string): { x: number; y: number } {
  if (CITIES[id]) return { x: CITIES[id].x, y: CITIES[id].y };
  if (MERCHANTS[id]) return { x: MERCHANTS[id].x, y: MERCHANTS[id].y };
  if (FARMS[id]) return { x: FARMS[id].x, y: FARMS[id].y };
  return { x: 0, y: 0 };
}

function playerColor(game: GameState, seat: number): string {
  return game.players[seat]?.color ?? "#888";
}

function slotBg(types: IndustryType[]): string {
  if (types.length === 1) {
    const c = INDUSTRY_COLORS[types[0]];
    return c + "33"; // 20% alpha tint
  }
  return "#3a3f4a55";
}

function tileLabel(tile: { type: IndustryType; level: number; owner: number; flipped: boolean; cubes: number }, view: GameState): string {
  const cubeName = tile.type === "coal" ? "煤" : tile.type === "iron" ? "铁" : "啤酒";
  return `${INDUSTRY_NAMES[tile.type].zh} L${tile.level} · ${view.players[tile.owner]?.name ?? tile.owner} · ${tile.flipped ? "已翻面" : "未翻面"}${tile.cubes > 0 ? ` · 未售${cubeName}×${tile.cubes}` : ""}`;
}

/** Cube token colors — identical to the market panel tokens:
 *  coal = gray cube, iron = orange cube, beer = amber barrel. */
function cubeFill(type: IndustryType): string {
  switch (type) {
    case "coal": return "#44403c";     // stone-700 (market coal cube)
    case "iron": return "#7c2d12";     // orange-900 (market iron cube)
    case "brewery": return "#d97706";  // amber-600 (beer barrel)
    default: return "#57534e";
  }
}

function cubeStroke(type: IndustryType): string {
  switch (type) {
    case "coal": return "#78716c";     // stone-500
    case "iron": return "#ea580c";     // orange-600
    case "brewery": return "#78350f";  // amber-900
    default: return "#78716c";
  }
}

function bonusText(m: (typeof MERCHANTS)[string]): string {
  switch (m.bonusType) {
    case "vp": return `+${m.bonusAmount} VP`;
    case "money": return `+${m.bonusAmount} £`;
    case "income": return `+${m.bonusAmount} 收入`;
    case "develop": return "免费开发";
  }
}
