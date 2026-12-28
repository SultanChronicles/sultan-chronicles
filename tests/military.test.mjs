import { test } from "node:test";
import assert from "node:assert/strict";
import { realmStats, WAR_PREFIX, PEACE_PREFIX } from "../src/game/era.js";
import {
  localDefense,
  LAND_PREFIX,
  battleMs,
  progress,
  recoveryMs,
} from "../src/game/military.js";
import { setFront } from "../src/game/fronts.js";
const start = Date.UTC(2026, 11, 29);
const war = {
  id: "w",
  type: "lore",
  name: WAR_PREFIX + "Siege",
  realm: 0,
  updated: start,
  lore: "Target realm #1\nCasualties: #0 -60, #1 -900 @" + start,
};
test("casualties recover passively through reload, log edits, peace and severe defeat", () => {
  const a = realmStats(0, [war], start);
  assert.equal(a.capacity - a.army, 60);
  const b = realmStats(
    0,
    [{ ...war, updated: start + recoveryMs / 2 }],
    start + recoveryMs / 2,
  );
  assert.equal(b.army, a.army + 30);
  assert.equal(realmStats(0, [war], start + recoveryMs).army, a.capacity);
  assert.equal(
    realmStats(
      0,
      [{ ...war, name: PEACE_PREFIX + "Peace" }],
      start + recoveryMs / 2,
    ).battleLosses,
    30,
  );
  assert.ok(realmStats(1, [war], start).army > 0);
  assert.equal(realmStats(1, [war], start + recoveryMs).battleLosses, 0);
});
test("two independent land fronts reserve only the troops actually assigned", () => {
  const area = {
    enemy: 1,
    warId: "w",
    start,
    points: [[895, 671, 20, 0]],
    origin: [895, 671],
    defenders: 20,
  };
  const order = (id, n) =>
    setFront(
      { realm: 0, id, type: "lore", name: LAND_PREFIX + id, lore: "" },
      area,
      n,
      "Attack",
    );
  const entries = [order("a", 20), order("b", 15)];
  const home = realmStats(0, entries, start),
    def = realmStats(1, entries, start);
  assert.equal(home.army, 65);
  assert.equal(def.army, 60);
  assert.equal(def.deployed.guard, 40);
  assert.equal(home.deployed.land, 35);
  assert.equal(realmStats(0, entries, start + 10000).army, 65);
  assert.ok(realmStats(0, entries, start + 10000).deployed.attrition > 0);
});
test("local forts protect only nearby land, gradual combat and reinforcement preserve earlier losses", () => {
  const fort = { type: "stronghold", realm: 1, points: [[900, 680]] };
  const near = localDefense(1, [900, 670], [fort], 1000);
  const far = localDefense(1, [600, 680], [fort], 1000);
  assert.ok(near.defenders > far.defenders && near.armor > far.armor);
  // Terrain modifiers: mountains & swamps grant heavy defense armor (attacker debuff).
  const mtn = { type: "mountain", realm: 1, points: [[500, 500, 30, 0]] };
  const swamp = { type: "marsh", realm: 1, points: [[500, 500, 30, 0]] };
  const terrainDef = localDefense(1, [500, 500], [mtn, swamp], 1000);
  assert.equal(terrainDef.armor, 42);
  assert.ok(terrainDef.biomes.includes("mountain"));
  assert.ok(terrainDef.biomes.includes("marsh"));
  const f = { warId: "w", start, points: [[900, 670, 20, 0]], defenders: 200 };
  const first = progress(f, 100, start + 5000);
  const reinforced = { ...f, waves: [[start + 10000, 300]] };
  assert.deepEqual(progress(reinforced, 400, start + 5000), first);
  assert.equal(progress(f, 100, start + battleMs).wins, false);
  assert.equal(progress(reinforced, 400, start + battleMs).wins, true);
  assert.ok(progress(f, 100, start + battleMs).losses > first.losses);
});
test("oversized historic losses cannot lock a kingdom out of recovery", () => {
  const t = Date.UTC(2026, 11, 28, 9, 25);
  const entry = {
    ...war,
    updated: t,
    lore: "Target realm #1\nCasualties: #0 -4118, #1 -4347",
  };
  const before = realmStats(0, [entry], t);
  assert.ok(before.army > 0);
  assert.ok(realmStats(0, [entry], t + 60000).army > before.army);
  assert.equal(
    realmStats(0, [{ ...entry, updated: t + recoveryMs }], t + recoveryMs)
      .battleLosses,
    0,
  );
});
