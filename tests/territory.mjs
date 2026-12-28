import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { state } from "../src/state.js";

// The editor needs a signed-in owner before it can place structures or biomes.
export async function startWithTerritory(realm, x, y) {
  const response = await fetch("/api", {
    method: "POST",
    body: JSON.stringify({
      type: "region",
      realm,
      points: [[x, y, 35, 0]],
      name: "",
      author: "",
      culture: "",
      lore: "Claim: unclaimed",
    }),
  });
  assert.equal(response.ok, true);
  const region = await response.json();
  await import("../src/app.js");
  for (
    let i = 0;
    i < 100 && !state.entries.some((e) => e.id === region.id);
    i++
  )
    await delay(20);
  assert.ok(
    state.entries.some((e) => e.id === region.id),
    "Initial territory loaded",
  );
}
