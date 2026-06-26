import type { CityDef, ConnectionDef, MerchantDef, IndustryType } from "../types.js";

// ============================================================
// Board layout — city slots, routes, merchants, brewery farms.
// Positions are simplified map coordinates for our own SVG.
// ============================================================

export const CITIES: Record<string, CityDef> = {
  belper:        { id: "belper",        name: "Belper",        nameZh: "贝尔珀", region: "derbyshire",    slots: [["cotton", "manufactured"], ["coal"], ["pottery"]], x: 700, y: 52 },
  derby:         { id: "derby",         name: "Derby",         nameZh: "德比",   region: "derbyshire",    slots: [["cotton", "brewery"], ["cotton", "manufactured"], ["iron"]], x: 722, y: 158 },
  leek:          { id: "leek",          name: "Leek",          nameZh: "利克",   region: "staffordshire", slots: [["cotton", "manufactured"], ["cotton", "coal"]], x: 430, y: 42 },
  stokeOnTrent:  { id: "stokeOnTrent",  name: "Stoke-on-Trent",nameZh: "斯托克", region: "staffordshire", slots: [["cotton", "manufactured"], ["pottery", "iron"], ["manufactured"]], x: 298, y: 108 },
  stone:         { id: "stone",         name: "Stone",         nameZh: "斯通",   region: "staffordshire", slots: [["cotton", "brewery"], ["manufactured", "coal"]], x: 186, y: 186 },
  uttoxeter:     { id: "uttoxeter",     name: "Uttoxeter",     nameZh: "尤托克西特", region: "staffordshire", slots: [["manufactured", "brewery"], ["cotton", "brewery"]], x: 468, y: 158 },
  stafford:      { id: "stafford",      name: "Stafford",      nameZh: "斯塔福德", region: "midlands",     slots: [["manufactured", "brewery"], ["pottery"]], x: 252, y: 268 },
  burtonOnTrent: { id: "burtonOnTrent", name: "Burton-on-Trent",nameZh: "伯顿",   region: "midlands",     slots: [["manufactured", "coal"], ["brewery"]], x: 612, y: 278 },
  cannock:       { id: "cannock",       name: "Cannock",       nameZh: "坎诺克", region: "midlands",     slots: [["manufactured", "coal"], ["coal"]], x: 342, y: 352 },
  tamworth:      { id: "tamworth",      name: "Tamworth",      nameZh: "塔姆沃思", region: "midlands",     slots: [["cotton", "coal"], ["cotton", "coal"]], x: 628, y: 378 },
  walsall:       { id: "walsall",       name: "Walsall",       nameZh: "沃尔索尔", region: "midlands",     slots: [["iron", "manufactured"], ["manufactured", "brewery"]], x: 422, y: 428 },
  wolverhampton: { id: "wolverhampton", name: "Wolverhampton", nameZh: "伍尔弗汉普顿", region: "blackCountry", slots: [["manufactured"], ["manufactured", "coal"]], x: 248, y: 422 },
  coalbrookdale: { id: "coalbrookdale", name: "Coalbrookdale", nameZh: "科尔布鲁克代尔", region: "blackCountry", slots: [["iron", "brewery"], ["iron"], ["coal"]], x: 104, y: 452 },
  dudley:        { id: "dudley",        name: "Dudley",        nameZh: "达德利", region: "blackCountry", slots: [["coal"], ["iron"]], x: 288, y: 508 },
  kidderminster: { id: "kidderminster", name: "Kidderminster", nameZh: "基德明斯特", region: "blackCountry", slots: [["cotton", "coal"], ["cotton"]], x: 188, y: 598 },
  worcester:     { id: "worcester",     name: "Worcester",     nameZh: "伍斯特", region: "blackCountry", slots: [["cotton"], ["cotton"]], x: 202, y: 718 },
  birmingham:    { id: "birmingham",    name: "Birmingham",    nameZh: "伯明翰", region: "birmingham",   slots: [["cotton", "manufactured"], ["manufactured"], ["iron"], ["manufactured"]], x: 522, y: 532 },
  coventry:      { id: "coventry",      name: "Coventry",      nameZh: "考文垂", region: "birmingham",   slots: [["pottery"], ["manufactured", "coal"], ["iron", "manufactured"]], x: 742, y: 562 },
  nuneaton:      { id: "nuneaton",      name: "Nuneaton",      nameZh: "纳尼顿", region: "birmingham",   slots: [["manufactured", "brewery"], ["cotton", "coal"]], x: 700, y: 458 },
  redditch:      { id: "redditch",      name: "Redditch",      nameZh: "雷迪奇", region: "birmingham",   slots: [["manufactured", "coal"], ["iron"]], x: 482, y: 638 },
};

export const CITY_LIST = Object.values(CITIES);

export const REGION_COLORS: Record<string, { fill: string; border: string; label: string }> = {
  derbyshire:    { fill: "#3f7d83", border: "#2c5a5f", label: "德比郡 Derbyshire" },
  staffordshire: { fill: "#2f6db3", border: "#214d80", label: "斯塔福德郡 Staffordshire" },
  midlands:      { fill: "#a05052", border: "#7a3b3d", label: "中部 Midlands" },
  blackCountry:  { fill: "#a06a28", border: "#7a4f1e", label: "黑乡 Black Country" },
  birmingham:    { fill: "#5d4f66", border: "#453a4d", label: "伯明翰 Birmingham" },
};

export const MERCHANTS: Record<string, MerchantDef> = {
  shrewsbury:  { id: "shrewsbury",  name: "Shrewsbury",  nameZh: "什鲁斯伯里", slots: 1, minPlayers: 2, bonusType: "vp",     bonusAmount: 4, x: 20,  y: 358 },
  gloucester:  { id: "gloucester",  name: "Gloucester",  nameZh: "格洛斯特",   slots: 2, minPlayers: 2, bonusType: "develop", bonusAmount: 1, x: 70,  y: 786 },
  oxford:      { id: "oxford",      name: "Oxford",      nameZh: "牛津",       slots: 2, minPlayers: 2, bonusType: "income",  bonusAmount: 2, x: 612, y: 738 },
  warrington:  { id: "warrington",  name: "Warrington",  nameZh: "沃灵顿",     slots: 2, minPlayers: 3, bonusType: "money",   bonusAmount: 5, x: 172, y: 12 },
  nottingham:  { id: "nottingham",  name: "Nottingham",  nameZh: "诺丁汉",     slots: 2, minPlayers: 4, bonusType: "vp",     bonusAmount: 3, x: 828, y: 92 },
};

export const MERCHANT_LIST = Object.values(MERCHANTS);

/** Farm breweries (standalone brewery spaces). */
export const FARMS: Record<string, { id: string; x: number; y: number; name: string; nameZh: string }> = {
  northern: { id: "northern", x: 382, y: 392, name: "Farm Brewery (N)", nameZh: "农场啤酒厂·北" },
  southern: { id: "southern", x: 172, y: 658, name: "Farm Brewery (S)", nameZh: "农场啤酒厂·南" },
};

export const CONNECTIONS: ConnectionDef[] = [
  { id: "belper-derby",            a: "belper",        b: "derby",         canal: true,  rail: true },
  { id: "belper-leek",             a: "belper",        b: "leek",          canal: false, rail: true },
  { id: "birmingham-coventry",     a: "birmingham",    b: "coventry",      canal: true,  rail: true },
  { id: "birmingham-dudley",       a: "birmingham",    b: "dudley",        canal: true,  rail: true },
  { id: "birmingham-nuneaton",     a: "birmingham",    b: "nuneaton",      canal: false, rail: true },
  { id: "birmingham-oxford",       a: "birmingham",    b: "oxford",        canal: true,  rail: true },
  { id: "birmingham-redditch",     a: "birmingham",    b: "redditch",      canal: false, rail: true },
  { id: "birmingham-tamworth",     a: "birmingham",    b: "tamworth",      canal: true,  rail: true },
  { id: "birmingham-walsall",      a: "birmingham",    b: "walsall",       canal: true,  rail: true },
  { id: "birmingham-worcester",    a: "birmingham",    b: "worcester",     canal: true,  rail: true },
  { id: "burtonOnTrent-cannock",   a: "burtonOnTrent", b: "cannock",       canal: false, rail: true },
  { id: "burtonOnTrent-derby",     a: "burtonOnTrent", b: "derby",         canal: true,  rail: true },
  { id: "burtonOnTrent-stone",     a: "burtonOnTrent", b: "stone",         canal: true,  rail: true },
  { id: "burtonOnTrent-tamworth",  a: "burtonOnTrent", b: "tamworth",      canal: true,  rail: true },
  { id: "burtonOnTrent-walsall",   a: "burtonOnTrent", b: "walsall",       canal: true,  rail: false },
  { id: "cannock-stafford",        a: "cannock",       b: "stafford",      canal: true,  rail: true },
  { id: "cannock-northern",        a: "cannock",       b: "northern",      canal: true,  rail: true },
  { id: "cannock-walsall",         a: "cannock",       b: "walsall",       canal: true,  rail: true },
  { id: "cannock-wolverhampton",   a: "cannock",       b: "wolverhampton", canal: true,  rail: true },
  { id: "coalbrookdale-kidderminster", a: "coalbrookdale", b: "kidderminster", canal: true, rail: true },
  { id: "coalbrookdale-shrewsbury",   a: "coalbrookdale", b: "shrewsbury",   canal: true,  rail: true },
  { id: "coalbrookdale-wolverhampton",a: "coalbrookdale", b: "wolverhampton", canal: true, rail: true },
  { id: "coventry-nuneaton",       a: "coventry",      b: "nuneaton",      canal: false, rail: true },
  { id: "derby-nottingham",        a: "derby",         b: "nottingham",    canal: true,  rail: true },
  { id: "derby-uttoxeter",         a: "derby",         b: "uttoxeter",     canal: false, rail: true },
  { id: "dudley-kidderminster",    a: "dudley",        b: "kidderminster", canal: true,  rail: true },
  { id: "dudley-wolverhampton",    a: "dudley",        b: "wolverhampton", canal: true,  rail: true },
  { id: "gloucester-redditch",     a: "gloucester",    b: "redditch",      canal: true,  rail: true },
  { id: "gloucester-worcester",    a: "gloucester",    b: "worcester",     canal: true,  rail: true },
  { id: "kidderminster-worcester", a: "kidderminster", b: "worcester",     canal: true,  rail: true, viaBrewery: "southern" },
  { id: "leek-stokeOnTrent",       a: "leek",          b: "stokeOnTrent",  canal: true,  rail: true },
  { id: "nuneaton-tamworth",       a: "nuneaton",      b: "tamworth",      canal: true,  rail: true },
  { id: "redditch-oxford",         a: "redditch",      b: "oxford",        canal: true,  rail: true },
  { id: "stafford-stone",          a: "stafford",      b: "stone",         canal: true,  rail: true },
  { id: "stokeOnTrent-stone",      a: "stokeOnTrent",  b: "stone",         canal: true,  rail: true },
  { id: "stokeOnTrent-warrington", a: "stokeOnTrent",  b: "warrington",    canal: true,  rail: true },
  { id: "stone-uttoxeter",         a: "stone",         b: "uttoxeter",     canal: false, rail: true },
  { id: "tamworth-walsall",        a: "tamworth",      b: "walsall",       canal: false, rail: true },
  { id: "walsall-wolverhampton",   a: "walsall",       b: "wolverhampton", canal: true,  rail: true },
];

export const LOCATION_IDS = Object.keys(CITIES) as string[];
export const MERCHANT_IDS = Object.keys(MERCHANTS) as string[];
export const FARM_IDS = Object.keys(FARMS) as string[];

export const ALL_LOCATIONS = [...LOCATION_IDS, ...MERCHANT_IDS, ...FARM_IDS];

export function isCity(id: string): boolean { return id in CITIES; }
export function isMerchant(id: string): boolean { return id in MERCHANTS; }
export function isFarm(id: string): boolean { return id in FARMS; }

export function locationName(id: string): string {
  if (CITIES[id]) return CITIES[id].name;
  if (MERCHANTS[id]) return MERCHANTS[id].name;
  if (FARMS[id]) return FARMS[id].name;
  return id;
}

export function locationNameZh(id: string): string {
  if (CITIES[id]) return CITIES[id].nameZh;
  if (MERCHANTS[id]) return MERCHANTS[id].nameZh;
  if (FARMS[id]) return FARMS[id].nameZh;
  return id;
}

export function locationPos(id: string): { x: number; y: number } {
  if (CITIES[id]) return { x: CITIES[id].x, y: CITIES[id].y };
  if (MERCHANTS[id]) return { x: MERCHANTS[id].x, y: MERCHANTS[id].y };
  if (FARMS[id]) return { x: FARMS[id].x, y: FARMS[id].y };
  return { x: 0, y: 0 };
}

/** Industry icons usable in a given city slot. */
export function slotAllows(slot: IndustryType[], type: IndustryType): boolean {
  return slot.includes(type);
}
