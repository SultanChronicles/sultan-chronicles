import test from "node:test";
import assert from "node:assert/strict";
import {
  BASE_SPEED_PX_PER_HOUR,
  EXPRESSWAY_SPEED_PX_PER_HOUR,
  SHIP_PREFIX,
  computeVoyage,
  parseShips,
  ambientTradeShips,
  nearbyEnemyShips,
  tradeStats,
} from "../src/game/fleet.js";

test("shipping lanes grant 2x expressway speed buff and ships move in real time", () => {
  const start = [100, 100];
  const end = [580, 100]; // 480 px
  const open = computeVoyage(start, end, []);
  assert.equal(open.expressway, false);
  assert.equal(open.speed, BASE_SPEED_PX_PER_HOUR);
  assert.equal(open.durationMs, 6 * 60 * 1000); // 6m at 80 px/min

  const lane = {
    id: "lane-1",
    type: "shipping",
    realm: 0,
    points: [
      [110, 105],
      [570, 95],
    ],
  };
  const fast = computeVoyage(start, end, [lane]);
  assert.equal(fast.expressway, true);
  assert.equal(fast.speed, EXPRESSWAY_SPEED_PX_PER_HOUR);
  assert.equal(fast.laneId, "lane-1");
  assert.ok(fast.durationMs < open.durationMs * 0.6);

  // Reverse direction along the same shipping lane also gets the buff.
  const rev = computeVoyage(end, start, [lane]);
  assert.equal(rev.expressway, true);

  // Partial expressway: sails along the lane as far as useful, then diverts to unexplored destination.
  const hybrid = computeVoyage(start, [450, 260], [lane]);
  assert.equal(hybrid.expressway, true);
  assert.equal(hybrid.partial, true);
  assert.ok(hybrid.path.length >= 3);
  assert.deepEqual(hybrid.path.at(-1), [450, 260]);

  // Real-time interpolation from UTC start time.
  const t0 = Date.UTC(2026, 11, 28, 0, 0, 0);
  const shipEntry = {
    id: "s1",
    type: "lore",
    realm: 0,
    name: SHIP_PREFIX + "HMS Dawn",
    updated: new Date(t0).toISOString(),
    lore: "Origin port: p1\nRoute: 100,100 -> 580,100\nExpressway: no\nDistance: 480\nDurationMs: 1440000",
    points: [],
  };
  const half = parseShips([shipEntry], t0 + 12 * 60 * 1000)[0];
  assert.equal(half.arrived, false);
  assert.ok(Math.abs(half.progress - 0.5) < 0.01);
  assert.ok(Math.abs(half.position[0] - 340) < 1);

  const done = parseShips([shipEntry], t0 + 30 * 60 * 1000)[0];
  assert.equal(done.arrived, true);
  assert.equal(done.occupied, false);
  assert.equal(done.progress, 1);
  assert.deepEqual(done.position, end);

  const usedShip = parseShips(
    [{ ...shipEntry, lore: shipEntry.lore + "\nOccupied: yes" }],
    t0 + 30 * 60 * 1000,
  )[0];
  assert.equal(usedShip.occupied, true);

  // Ambient trade ship sails continuously along every shipping lane & earns Trade XP.
  const timedLane = { ...lane, updated: new Date(t0).toISOString() };
  const traders = ambientTradeShips([timedLane], t0 + 60 * 1000);
  assert.equal(traders.length, 1);
  assert.equal(traders[0].ambient, true);
  assert.equal(traders[0].laneId, "lane-1");

  const stats = tradeStats(0, [timedLane, shipEntry], t0 + 30 * 60 * 1000);
  assert.equal(stats.lanes, 1);
  assert.equal(stats.xpPerMin, 1);
  assert.equal(stats.arrivedVoyages, 1);
  assert.equal(stats.xp, 30 + 25); // 30m * 1 XP/min + 25 XP for arrived voyage
  assert.equal(stats.level, 1);

  // Warships at war detect nearby enemy launched ships & trade ships within 160 px.
  const warship = {
    id: "w-ship",
    realm: 0,
    position: [340, 110],
  };
  const enemyLaunched = {
    ...shipEntry,
    id: "e-ship",
    realm: 1,
  };
  const enemyLane = { ...timedLane, id: "e-lane", realm: 1 };
  const nearPeace = nearbyEnemyShips(
    warship,
    [enemyLaunched, enemyLane],
    t0 + 12 * 60 * 1000,
    () => false,
  );
  assert.equal(nearPeace.launched.length, 0);
  assert.equal(nearPeace.traders.length, 0);

  const nearWar = nearbyEnemyShips(
    warship,
    [enemyLaunched, enemyLane],
    t0 + 12 * 60 * 1000,
    (a, b) => a === 0 && b === 1,
  );
  assert.equal(nearWar.launched.length, 1);
  assert.equal(nearWar.launched[0].id, "e-ship");
  assert.ok(nearWar.launched[0].distancePx <= 160);
});

test("naval combat uses embarked counts regardless of initiator and never transfers ships", async () => {
  const { navalBattle } = await import("../src/game/fleet.js");
  const voyage = (realm, men, x) => ({
    realm,
    id: "ship-" + realm,
    name: SHIP_PREFIX + realm,
    version: 1,
    type: "lore",
    updated: 1000,
    lore: "Route: 10,10 -> " + x + ",10\nDurationMs: 10\nTroops: " + men,
  });
  const [a, b] = parseShips([voyage(0, 75, 100), voyage(1, 40, 260)], 2000);
  const war = () => true;
  for (const battle of [navalBattle(a, b, war), navalBattle(b, a, war)]) {
    assert.equal(battle.winner, a);
    assert.equal(battle.report.realm, b.realm);
    assert.equal(battle.report.id, b.id);
    assert.deepEqual(
      parseShips([a.entry, battle.report], 2000).map((s) => s.id),
      [a.id],
    );
  }
  assert.equal(navalBattle(a, { ...b, troops: 75 }, war), null);
  assert.throws(() => navalBattle(a, b, () => false));
  assert.throws(() => navalBattle(a, { ...b, position: [260.1, 10] }, war));
  assert.throws(() => navalBattle(a, a, war));
  assert.throws(() => navalBattle(a, undefined, war));
});

test("a raid log update cannot restart the voyage clock", () => {
  const ship = {
    id: "a",
    type: "lore",
    realm: 0,
    name: SHIP_PREFIX + "A",
    updated: 5000,
    lore: "Route: 100,100 -> 200,100\nDurationMs: 2000\nDeparture: 1000\nRaided: route@5000",
  };
  assert.equal(parseShips([ship], 5000)[0].arrived, true);
});
