import { createGame, currentPlayerId } from "./src/state.js";
import { performAction } from "./src/engine.js";
import { aiChooseAction, runAiTurn } from "./src/ai.js";
import { makeRng } from "./src/rng.js";
import { getBuildOptions, getNetworkOptions, getSellTargets } from "./src/actions.js";

const g = createGame({ playerCount: 4, seed: 55, ais: [true, true, true, true] });
const rng = makeRng(1234);
const errors = new Map();
let guard = 0;
while (g.phase === "playing" && guard++ < 300) {
  const pid = currentPlayerId(g);
  const choice = aiChooseAction(g, pid, rng);
  if (!choice.payload) break;
  const before = JSON.stringify(g).length;
  const res = performAction(g, pid, choice.payload);
  if (!res.ok) {
    const key = choice.label + " || " + JSON.stringify(choice.payload).slice(0, 120) + " => " + res.error;
    errors.set(key, (errors.get(key) ?? 0) + 1);
  }
  if (g.players[pid].hand.length === 0) break;
}
console.log("=== rejected actions ===");
let i = 0;
for (const [k, v] of errors) {
  console.log(v + "x", k);
  if (++i > 25) break;
}
console.log("=== game state ===");
console.log("phase:", g.phase, "round:", g.round, "era:", g.era, "seq:", g.seq);
console.log("build options for current:", getBuildOptions(g, currentPlayerId(g)).length);
