import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planLanding,
  readFront,
  setFront,
  progress,
  battleMs,
  stepMs,
} from "../src/game/fronts.js";
import { parseShips, SHIP_PREFIX, landedCrew } from "../src/game/fleet.js";
import {
  WAR_PREFIX,
  realmStats,
  ownerAt,
  buildOwnership,
} from "../src/game/era.js";
import { terrainAt } from "../src/map/terrain.js";

const now = Date.now();
const voyage = {
  id: "s",
  name: SHIP_PREFIX + "Sun",
  realm: 0,
  type: "lore",
  lore: "Route: 510,310 -> 895,671\nTroops: 10\nDurationMs: 1000",
  updated: now - 3000,
};
const ship = parseShips([voyage], now)[0];
const war = {
  id: "war",
  realm: 0,
  type: "lore",
  name: WAR_PREFIX + "Coast",
  lore: "Target realm #1",
  updated: now,
};
const land = {
  id: "enemy",
  realm: 1,
  type: "region",
  points: [[895, 671, 90, 0]],
  updated: now - 4000000,
};
const world = [war, land, voyage];
test("automatic landings require war on owned land and never leap past the landing radius", () => {
  assert.throws(() => planLanding(ship, [land], now), /Declare war/);
  assert.throws(() => planLanding({ ...ship, arrived: false }, world, now));
  const front = planLanding(ship, world, now);
  assert.equal(
    front.defenders,
    Math.ceil(realmStats(1, world, now).army * 0.2),
  );
  assert.ok(front.points.length > 1);
  for (const [x, y] of front.points) {
    assert.ok(Math.hypot(x - 895, y - 671) <= 220);
    assert.equal(terrainAt(x, y), "land");
  }
  assert.equal(
    ownerAt(
      895,
      671,
      buildOwnership([
        ...world,
        { realm: 0, type: "region", points: front.points, updated: now },
      ]),
    ),
    0,
  );
  const free = planLanding(ship, [voyage], now);
  assert.equal(free.warId, null);
  assert.equal(progress({ ...free, start: now }, 10, now).count, 1);
});
test("reload and reinforcement preserve the clock, ties and smaller forces cannot advance", () => {
  const front = { ...planLanding(ship, world, now), start: now };
  const initial = setFront(voyage, front, 10, "Landing started");
  const reloaded = parseShips(
    [JSON.parse(JSON.stringify({ ...initial, updated: now }))],
    now,
  )[0];
  assert.equal(reloaded.arrived, true);
  assert.deepEqual(readFront(reloaded), front);
  const t = now + battleMs;
  for (const troops of [10, front.defenders]) {
    const loss = progress(front, troops, t);
    assert.ok(loss.done && !loss.wins);
    assert.equal(loss.count, 0);
    assert.ok(loss.losses > 0 && loss.losses < troops);
  }
  const plus = landedCrew(initial, front.defenders + 10, "Reinforced");
  const next = parseShips([{ ...plus, updated: now + 1000 }], now + 1000)[0];
  assert.equal(readFront(next).start, now);
  assert.equal(progress(front, next.troops, t - 1).count, 0);
  assert.equal(progress(front, next.troops, t).count, 1);
  const final = progress(front, next.troops, t + front.points.length * stepMs);
  assert.ok(final.done && final.wins);
  assert.equal(final.count, front.points.length);
  assert.ok(next.troops - final.losses > 10);
  const finished = setFront(plus, null, 10, "Campaign landing: won");
  assert.equal(readFront(parseShips([finished])[0]), null);
});

test("a ship with a previous claim can invade but cannot take another free settlement", () => {
  const settled = { ...ship, occupied: true };
  assert.equal(planLanding(settled, world, now).warId, war.id);
  assert.throws(() => planLanding(settled, [voyage], now), /already claimed/);
  const manual = {
    type: "region",
    realm: 0,
    updated: now,
    points: Array.from({ length: 160 }, () => [200, 200, 28, 0]),
  };
  const spent = [...world, manual];
  assert.ok(
    realmStats(0, spent, now).regionDabsThisSeason >
      realmStats(0, spent, now).allowance,
  );
  assert.equal(planLanding(ship, spent, now).enemy, 1);
  const landing = { ...manual, lore: "Landing ID: s/123" };
  assert.equal(realmStats(0, [landing], now).regionDabsThisSeason, 0);
});
