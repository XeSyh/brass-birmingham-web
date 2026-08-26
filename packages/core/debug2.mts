import { CONNECTIONS, CITIES, MERCHANTS } from "./src/data/board.js";
const all = new Set([...Object.keys(CITIES), ...Object.keys(MERCHANTS), "northern", "southern"]);
for (const c of CONNECTIONS) {
  if (!all.has(c.a)) console.log("BAD a:", c.id, c.a);
  if (!all.has(c.b)) console.log("BAD b:", c.id, c.b);
}
console.log("routes:", CONNECTIONS.length, "cities:", Object.keys(CITIES).length);
