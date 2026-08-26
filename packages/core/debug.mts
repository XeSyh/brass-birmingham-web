import { createGame, currentPlayerId } from "./src/state.js";
import { performAction } from "./src/engine.js";
import { getBuildOptions, getNetworkOptions } from "./src/actions.js";
import { makeRng } from "./src/rng.js";

for (const [seed, label] of [[11, "build-location"], [31, "build-same-city"], [5, "coal-prod"], [17, "network"]]) {
  const g = createGame({ playerCount: 4, seed });
  const opts = seed === 17 ? getNetworkOptions(g, 0) : getBuildOptions(g, 0);
  console.log("=== seed", seed, label, "opts:", opts.length);
  const opt = opts[0];
  if (!opt) { console.log("no options"); continue; }
  console.log("opt:", JSON.stringify(opt).slice(0, 200));
  const payload = seed === 17
    ? { type: "network", cardId: opt.cardId, routeId: opt.routeId }
    : { type: "build", cardId: opt.cardId, cityId: opt.cityId, industry: opt.industry };
  const res = performAction(g, 0, payload);
  console.log("res:", JSON.stringify(res));
}
