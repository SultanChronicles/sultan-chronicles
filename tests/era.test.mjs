import test from "node:test";
import assert from "node:assert/strict";
import {
  ERA_EPOCH_MS,
  REAL_MS_PER_YEAR,
  REAL_MS_PER_SEASON,
  worldClock,
  formatDuration,
  parseWars,
  realmStats,
  buildCaps,
  findCapturedStructures,
  realmsShareBorder,
  computeBattle,
  parseWarScores,
  parseSurrender,
  parseSettlements,
  VICTORY_POINTS,
  parseBattleLosses,
  buildOwnership,
  ownerAt,
  territoryPaintError,
  parseTreaties,
  TREATY_PREFIX,
  TREATY_OFFER_PREFIX,
  WAR_PREFIX,
  TRUCE_PREFIX,
  PEACE_PREFIX,
} from "../src/game/era.js";

test("worldClock advances deterministically in the 1500s at 30 minutes per season", () => {
  const start = worldClock(ERA_EPOCH_MS);
  assert.equal(start.year, 1500);
  assert.equal(start.season, "Spring");
  assert.equal(start.label, "Spring 1500");

  const summer = worldClock(ERA_EPOCH_MS + REAL_MS_PER_SEASON);
  assert.equal(summer.year, 1500);
  assert.equal(summer.season, "Summer");

  const nextYear = worldClock(ERA_EPOCH_MS + REAL_MS_PER_YEAR * 3.5);
  assert.equal(nextYear.year, 1503);
  assert.equal(nextYear.season, "Autumn");

  assert.equal(formatDuration(0), "Ready");
  assert.equal(formatDuration(90 * 60000), "1h 30m");
  assert.equal(formatDuration(12 * 60000), "12m");
});

test("realmStats scales army and seasonal conquest allowance from cities, roads, and shipping lanes", () => {
  const now = ERA_EPOCH_MS + REAL_MS_PER_YEAR;
  const bare = realmStats(0, [], now);
  assert.equal(bare.army, 100);
  assert.equal(bare.supplyBonusPct, 0);
  assert.equal(bare.allowance, 6);

  const entries = [
    {
      id: "c1",
      realm: 0,
      type: "city",
      updated: new Date(now).toISOString(),
      points: [[100, 100]],
    },
    {
      id: "c2",
      realm: 0,
      type: "city",
      updated: new Date(now).toISOString(),
      points: [[200, 100]],
    },
    {
      id: "f1",
      realm: 0,
      type: "stronghold",
      updated: new Date(now).toISOString(),
      points: [[150, 150]],
    },
    {
      id: "p1",
      realm: 0,
      type: "port",
      updated: new Date(now).toISOString(),
      points: [[50, 50]],
    },
    {
      id: "r1",
      realm: 0,
      type: "road",
      updated: new Date(now).toISOString(),
      points: [
        [100, 100],
        [200, 100],
      ],
    },
    {
      id: "s1",
      realm: 0,
      type: "shipping",
      updated: new Date(now).toISOString(),
      points: [
        [50, 50],
        [300, 50],
      ],
    },
    {
      id: "reg1",
      realm: 0,
      type: "region",
      updated: new Date(now - 60000).toISOString(),
      points: [
        [100, 100, 20, 0],
        [120, 100, 20, 0],
      ],
    },
    {
      id: "w1",
      realm: 0,
      type: "lore",
      name: WAR_PREFIX + "Strait War",
      lore: "Target realm #1 (Sultan of Gonk)",
      updated: new Date(now - 60000).toISOString(),
      points: [],
    },
  ];

  const stats = realmStats(0, entries, now);
  assert.equal(stats.cities, 2);
  assert.equal(stats.strongholds, 1);
  assert.equal(stats.ports, 1);
  assert.equal(stats.roads, 1);
  assert.equal(stats.shipping, 1);
  assert.equal(stats.supplyBonusPct, 5); // +10% road +15% shipping -20% active war
  assert.ok(stats.army > bare.army * 5);
  assert.equal(stats.regionDabsThisSeason, 2);
  assert.ok(stats.warCooldownMs > 0);

  const wars = parseWars(entries, now);
  assert.equal(wars.length, 1);
  assert.equal(wars[0].attacker, 0);
  assert.equal(wars[0].defender, 1);
  assert.equal(wars[0].active, true);
  assert.equal(wars[0].concluded, false);

  // Concluded peace treaty clears active flag & war cooldown.
  const concludedEntries = entries.map((e) =>
    e.id === "w1" ? { ...e, name: PEACE_PREFIX + "Strait War" } : e,
  );
  const treaties = parseWars(concludedEntries, now);
  assert.equal(treaties[0].concluded, true);
  assert.equal(treaties[0].active, false);
  assert.equal(realmStats(0, concludedEntries, now).warCooldownMs, 0);
});

test("continuous territory ownership merges overlaps and enforces war-only conquest", () => {
  const now = Date.now();
  const konk = {
    id: "r-konk",
    type: "region",
    realm: 3,
    updated: new Date(now - 60000).toISOString(),
    points: [[300, 300, 50, 0]],
  };
  const hildegar = {
    id: "r-hildegar",
    type: "region",
    realm: 2,
    updated: new Date(now - 30000).toISOString(),
    points: [[320, 300, 35, 0]],
  };
  const ownership = buildOwnership([konk, hildegar]);
  // Overlapping center belongs solely to newest claimant (Hildegar, realm 2).
  assert.equal(ownerAt(320, 300, ownership), 2);
  // Non-overlapping edge remains Konk (realm 3).
  assert.equal(ownerAt(265, 300, ownership), 3);
  // Far away is unclaimed.
  assert.equal(ownerAt(1000, 1000, ownership), null);

  // Peacetime: realm 0 cannot paint over Konk (3) or Hildegar (2), can paint unclaimed or own.
  assert.equal(
    territoryPaintError(0, 1000, 1000, ownership, [konk, hildegar]),
    "",
  );
  assert.deepEqual(
    territoryPaintError(0, 265, 300, ownership, [konk, hildegar]),
    { owner: 3 },
  );
  assert.equal(
    territoryPaintError(3, 265, 300, ownership, [konk, hildegar]),
    "",
  );

  // Active war between realm 0 and realm 3: realm 0 CAN paint over Konk (3), still NOT Hildegar (2).
  const war = {
    id: "war-1",
    type: "lore",
    realm: 0,
    name: WAR_PREFIX + "Konk Campaign",
    lore: "Target realm #3 (Sultan of Konk)",
    updated: new Date(now - 5000).toISOString(),
    points: [],
  };
  assert.equal(
    territoryPaintError(0, 265, 300, ownership, [konk, hildegar, war]),
    "",
  );
  assert.deepEqual(
    territoryPaintError(0, 320, 300, ownership, [konk, hildegar, war]),
    { owner: 2 },
  );

  // After peace treaty: realm 0 is blocked from Konk (3) again.
  const peace = { ...war, name: PEACE_PREFIX + "Konk Campaign" };
  assert.deepEqual(
    territoryPaintError(0, 265, 300, ownership, [konk, hildegar, peace]),
    { owner: 3 },
  );

  // Peaceful ship occupation overlapping existing territory only claims the unoccupied portion.
  const peacefulClaim = {
    id: "r-peace-claim",
    type: "region",
    realm: 0,
    lore: "Claim: unclaimed",
    updated: new Date(now).toISOString(),
    points: [[245, 300, 40, 0]], // overlaps Konk around x=265, extends into unclaimed x=215
  };
  const afterPeaceClaim = buildOwnership([konk, hildegar, peacefulClaim]);
  assert.equal(ownerAt(265, 300, afterPeaceClaim), 3); // Konk stays intact
  assert.equal(ownerAt(265, 300, buildOwnership([peacefulClaim])), 0);
  assert.equal(ownerAt(215, 300, afterPeaceClaim), 0); // Unclaimed land is covered
});

test("multiple treaties apply buffs and debuffs to both signatory realms", () => {
  const now = ERA_EPOCH_MS + REAL_MS_PER_YEAR;
  const base0 = realmStats(0, [], now);
  const trade = {
    id: "t1",
    realm: 0,
    type: "lore",
    name: TREATY_PREFIX + "Silk Compact",
    lore: "Treaty type: trade (Trade treaty)\nPartner realm #1 (Sultan of Gonk)",
    updated: new Date(now).toISOString(),
    points: [],
  };
  const tribute = {
    id: "t2",
    realm: 1,
    type: "lore",
    name: TREATY_PREFIX + "Border Tribute",
    lore: "Treaty type: tribute (Tribute / border pact)\nPartner realm #0 (Sultan of Ronk)",
    updated: new Date(now).toISOString(),
    points: [],
  };
  const pacts = parseTreaties([trade, tribute]);
  assert.equal(pacts.length, 2);

  const s0 = realmStats(0, [trade, tribute], now);
  const s1 = realmStats(1, [trade, tribute], now);
  // Trade (+25% supply, -10% army) + Tribute (+8 allowance, -10% supply) => +15% supply, -10% army, +8 allowance
  assert.equal(s0.treatySupplyPct, 15);
  assert.equal(s0.treatyArmyPct, -10);
  assert.equal(s0.supplyBonusPct, 15);
  assert.equal(s0.treaties.length, 2);
  assert.equal(s1.treatySupplyPct, 15);
  assert.equal(s1.allowance, Math.round(s1.army / 20) + 8);
  assert.ok(s0.allowance > base0.allowance);

  // Pending treaty offers do NOT apply buffs/debuffs until accepted by the partner realm.
  const pending = {
    ...trade,
    id: "t-pending",
    name: TREATY_OFFER_PREFIX + "Pending Pact",
  };
  assert.equal(parseTreaties([pending])[0].pending, true);
  assert.equal(realmStats(0, [pending], now).treatySupplyPct, 0);

  // Custom army/supply exchange sliders transfer flat armies & supply % between signatories.
  const swap = {
    id: "t-swap",
    realm: 0,
    type: "lore",
    name: TREATY_PREFIX + "Grain for Soldiers",
    lore: "Treaty type: trade (Trade treaty)\nPartner realm #1 (Sultan of Gonk)\nExchange: armyA=-100 supplyA=20 armyB=100 supplyB=-20",
    updated: new Date(now).toISOString(),
    points: [],
  };
  const base1 = realmStats(1, [], now);
  const sw0 = realmStats(0, [swap], now);
  const sw1 = realmStats(1, [swap], now);
  assert.equal(sw0.supplyBonusPct, base0.supplyBonusPct + 20);
  assert.equal(sw1.supplyBonusPct, base1.supplyBonusPct - 20);
  assert.ok(sw0.army < base0.army);
  assert.ok(sw1.army > base1.army);

  // Active war adds -20% supply / +10% rally to both sides; conquered land adds attrition debuff.
  const war = {
    id: "w-mod",
    realm: 0,
    type: "lore",
    name: WAR_PREFIX + "Trade War",
    lore: "Target realm #1 (Sultan of Gonk)",
    updated: new Date(now).toISOString(),
    points: [],
  };
  const conquest = {
    id: "reg-mod",
    realm: 0,
    type: "region",
    updated: new Date(now).toISOString(),
    points: Array.from({ length: 20 }, (_, i) => [100 + i, 100, 28, 0]),
  };
  const atWar0 = realmStats(0, [trade, tribute, war, conquest], now);
  const atWar1 = realmStats(1, [trade, tribute, war, conquest], now);
  assert.equal(atWar0.warSupplyPct, -20);
  assert.equal(atWar0.warArmyPct, 10);
  assert.equal(atWar1.warSupplyPct, -20);
  assert.equal(atWar0.attritionArmyPct, -4);
  assert.equal(atWar0.attritionSupplyPct, -2);
  assert.ok(atWar0.army < s0.army);
});

test("buildCaps limits cities, strongholds, and ports based on routes and Trade Level", () => {
  const now = ERA_EPOCH_MS + REAL_MS_PER_YEAR;
  const fresh = buildCaps(0, [], now);
  assert.equal(fresh.city.max, 2);
  assert.equal(fresh.stronghold.max, 1);
  assert.equal(fresh.port.max, 1);
  assert.equal(fresh.city.ok, true);

  const built = [
    {
      id: "c1",
      realm: 0,
      type: "city",
      updated: new Date(now).toISOString(),
      points: [[100, 100]],
    },
    {
      id: "c2",
      realm: 0,
      type: "city",
      updated: new Date(now).toISOString(),
      points: [[200, 100]],
    },
    {
      id: "f1",
      realm: 0,
      type: "stronghold",
      updated: new Date(now).toISOString(),
      points: [[150, 150]],
    },
    {
      id: "p1",
      realm: 0,
      type: "port",
      updated: new Date(now).toISOString(),
      points: [[50, 50]],
    },
  ];
  const atCap = buildCaps(0, built, now);
  assert.equal(atCap.city.ok, false);
  // Adding 2 cities unlocks more strongholds and ports automatically.
  assert.equal(atCap.stronghold.max, 3);
  assert.equal(atCap.port.max, 2);
  assert.equal(atCap.stronghold.ok, true);
  assert.equal(atCap.port.ok, true);

  // Adding a shipping lane that has been running for 200 mins (+200 XP => Lv.3) raises caps.
  const lane = {
    id: "sh1",
    realm: 0,
    type: "shipping",
    updated: new Date(now - 200 * 60000).toISOString(),
    points: [
      [50, 50],
      [300, 50],
    ],
  };
  const boosted = buildCaps(0, [...built, lane], now);
  assert.equal(boosted.tradeLevel, 3);
  assert.ok(boosted.city.max > atCap.city.max);
  assert.equal(boosted.city.ok, true);
});

test("findCapturedStructures transfers enemy cities, strongholds, and ports inside conquered region", () => {
  const now = ERA_EPOCH_MS + REAL_MS_PER_YEAR;
  const war = {
    id: "w-cap",
    realm: 0,
    type: "lore",
    name: WAR_PREFIX + "Harbor War",
    lore: "Target realm #1 (Sultan of Gonk)",
    updated: new Date(now).toISOString(),
    points: [],
  };
  const enemyCity = {
    id: "ec",
    realm: 1,
    type: "city",
    name: "Port Gonk",
    points: [[300, 300]],
  };
  const enemySnow = {
    id: "es",
    realm: 1,
    type: "snow",
    name: "AntiSnow Ice Desert",
    points: [[305, 305, 25, 0]],
  };
  const neutralFort = {
    id: "nf",
    realm: 2,
    type: "stronghold",
    name: "Neutral Keep",
    points: [[310, 300]],
  };
  const farPort = {
    id: "fp",
    realm: 1,
    type: "port",
    name: "Far Port",
    points: [[900, 900]],
  };
  const region = {
    id: "reg-cap",
    realm: 0,
    type: "region",
    points: [[300, 300, 40, 0]],
  };

  const captured = findCapturedStructures(
    region,
    [war, enemyCity, enemySnow, neutralFort, farPort],
    now,
  );
  assert.deepEqual(
    captured.map((e) => e.id),
    ["ec", "es"],
  );

  // Land border check: adjacent realms share a border; distant islands do not.
  const adjacent = buildOwnership([
    {
      id: "a",
      type: "region",
      realm: 0,
      updated: new Date(now).toISOString(),
      points: [[200, 200, 40, 0]],
    },
    {
      id: "b",
      type: "region",
      realm: 1,
      updated: new Date(now).toISOString(),
      points: [[260, 200, 40, 0]],
    },
    {
      id: "c",
      type: "region",
      realm: 2,
      updated: new Date(now).toISOString(),
      points: [[900, 900, 40, 0]],
    },
  ]);
  assert.equal(realmsShareBorder(0, 1, adjacent), true);
  assert.equal(realmsShareBorder(0, 2, adjacent), false);
});

test("computeBattle and parseBattleLosses reduce both armies during active wars", () => {
  const now = ERA_EPOCH_MS + REAL_MS_PER_YEAR;
  const { attLoss, defLoss } = computeBattle(200, 300, 6);
  assert.ok(attLoss > defLoss); // stronger defender deals heavier casualties

  // Sieging a stronghold costs far more casualties and awards more win points than plain land.
  const siege = computeBattle(200, 200, 2, [
    { type: "stronghold" },
    { type: "city" },
  ]);
  const plain = computeBattle(200, 200, 2, []);
  assert.ok(siege.attLoss > plain.attLoss * 4);
  assert.ok(siege.points >= 70);
  const scoredWar = {
    entry: { lore: "WinScore: #0 +75\nWinScore: #0 +30\nWinScore: #1 +20" },
  };
  const scores = parseWarScores(scoredWar);
  assert.equal(scores.get(0), 105);
  assert.ok(scores.get(0) >= VICTORY_POINTS);
  assert.equal(scores.get(1), 20);

  // Post-war settlement applies winner buff & loser debuff for 1 in-game year.
  const settled = {
    id: "w-settled",
    realm: 0,
    type: "lore",
    name: PEACE_PREFIX + "Settled War",
    lore: "Target realm #1\nSettlement: demilitarize winner #0 loser #1",
    updated: new Date(now).toISOString(),
    points: [],
  };
  assert.equal(parseSettlements(0, [settled], now).armyPct, 15);
  assert.equal(parseSettlements(1, [settled], now).armyPct, -25);

  // Automatic surrender requires BOTH >= 50% cities lost AND >= 30% army casualties.
  const warLowCities = {
    id: "w-low-city",
    realm: 0,
    type: "lore",
    name: WAR_PREFIX + "Attrition Only",
    lore: "Target realm #1\nCasualties: #0 -10, #1 -200",
    updated: new Date(now).toISOString(),
    points: [],
  };
  const parsedLow = parseWars([warLowCities], now)[0];
  assert.equal(parseSurrender(parsedLow, [warLowCities], now), null);

  const warSurrender = {
    id: "w-cap",
    realm: 0,
    type: "lore",
    name: WAR_PREFIX + "Total Collapse",
    lore: "Target realm #1\nCasualties: #0 -10, #1 -200\nCitiesLost: #1 +1",
    updated: new Date(now).toISOString(),
    points: [],
  };
  const city1 = { id: "c1", realm: 1, type: "city", points: [[100, 100]] };
  const parsedCap = parseWars([warSurrender], now)[0];
  const cap = parseSurrender(parsedCap, [warSurrender, city1], now);
  assert.ok(cap);
  assert.equal(cap.winner, 0);
  assert.equal(cap.loser, 1);

  // Tribute & free access settlement grants winner buffs, loser debuffs, and free passage.
  const trib = {
    id: "w-trib",
    realm: 0,
    type: "lore",
    name: PEACE_PREFIX + "Capitulation",
    lore: "Target realm #1\nSettlement: tributeAccess winner #0 loser #1",
    updated: new Date(now).toISOString(),
    points: [],
  };
  const ts0 = parseSettlements(0, [trib], now);
  const ts1 = parseSettlements(1, [trib], now);
  assert.equal(ts0.supplyPct, 25);
  assert.equal(ts0.armyPct, 25);
  assert.ok(ts0.accessTo.has(1));
  assert.equal(ts1.supplyPct, -25);
  assert.equal(ts1.armyPct, -25);
  const own = buildOwnership([
    {
      id: "r-def",
      realm: 1,
      type: "region",
      updated: new Date(now).toISOString(),
      points: [[300, 300, 30, 0]],
    },
  ]);
  assert.equal(territoryPaintError(0, 300, 300, own, [trib], now), "");

  const war = {
    id: "w-loss",
    realm: 0,
    type: "lore",
    name: WAR_PREFIX + "Long Campaign",
    lore:
      "Target realm #1 (Sultan of Gonk)\nCasualties: #0 -" +
      attLoss +
      ", #1 -" +
      defLoss +
      " @" +
      now,
    updated: new Date(now).toISOString(),
    points: [],
  };

  // Ships deployed at sea during an active war cost -25 army and -5% supply each.
  const warship = {
    id: "ws-1",
    realm: 0,
    type: "lore",
    name: "⛵ SHIP: Ironclad",
    lore: "DurationMs: 600000",
    updated: new Date(now).toISOString(),
    points: [],
  };
  const sWarship = realmStats(0, [war, warship], now);
  assert.equal(sWarship.shipsAtSea, 1);
  assert.equal(sWarship.shipArmyCost, 25);
  assert.equal(sWarship.shipSupplyPct, -5);

  // Custom embarked troop count overrides the default flat ship cost while at sea.
  const customShip = {
    ...warship,
    id: "ws-custom",
    lore: "DurationMs: 600000\nTroops: 120",
  };
  const sCustom = realmStats(0, [war, customShip], now);
  assert.equal(sCustom.shipArmyCost, 120);
  assert.equal(sCustom.shipSupplyPct, -5);
  assert.equal(parseBattleLosses(0, [war], now), attLoss);
  assert.equal(parseBattleLosses(1, [war], now), defLoss);

  const withoutWar = realmStats(0, [], now);
  const withLoss = realmStats(0, [war], now);
  assert.equal(withLoss.battleLosses, attLoss);
  assert.ok(withLoss.army < withoutWar.army);

  // Pending truce halts attacks for both parties until accepted or rejected.
  const truce = {
    ...war,
    name: TRUCE_PREFIX + "Long Campaign",
    lore: war.lore + "\nPeace proposed by #0",
  };
  const parsedTruce = parseWars([truce], now)[0];
  assert.equal(parsedTruce.pendingTruce, true);
  assert.equal(parsedTruce.proposedBy, 0);
  assert.equal(parsedTruce.active, false);
  assert.equal(parsedTruce.concluded, false);
  const ownership = buildOwnership([
    {
      id: "r1",
      type: "region",
      realm: 1,
      updated: new Date(now).toISOString(),
      points: [[300, 300, 30, 0]],
    },
  ]);
  assert.deepEqual(territoryPaintError(0, 300, 300, ownership, [truce]), {
    owner: 1,
  });
});

test("narrow borders are detected between former sample rows", () => {
  const ownership = new Map([
    [0, { 11: [120, 122] }],
    [1, { 31: [140, 141] }],
  ]);
  assert.equal(realmsShareBorder(0, 1, ownership), true);
  assert.equal(realmsShareBorder(1, 0, ownership), true);
  assert.equal(realmsShareBorder(0, 1, ownership, 19), false);
});

test("one active war per pair preserves parallel scores and respects newer truces and peace", () => {
  const record = (id, realm, target, prefix, updated) => ({
    id,
    type: "lore",
    realm,
    name: prefix + id,
    updated,
    lore:
      "Target realm #" + target + "\nWinScore: #1 +5\nCasualties: #1 -7, #2 -3",
  });
  const wars = [
    record("a", 1, 2, WAR_PREFIX, 100),
    record("b", 2, 1, WAR_PREFIX, 200),
  ];
  const active = parseWars(wars);
  assert.equal(active.length, 1);
  assert.equal(active[0].id, "b");
  assert.equal(parseWarScores(active[0]).get(1), 10);
  assert.equal(parseBattleLosses(1, wars), 14);
  assert.equal(realmStats(1, wars).activeWarCount, 1);
  wars.push(record("c", 1, 2, TRUCE_PREFIX, 300));
  assert.deepEqual(
    parseWars(wars).map((w) => w.pendingTruce),
    [true],
  );
  wars.push(record("d", 2, 1, PEACE_PREFIX, 400));
  assert.deepEqual(
    parseWars(wars).map((w) => w.concluded),
    [true],
  );
  wars.push(record("e", 1, 2, WAR_PREFIX, 500));
  assert.equal(parseWarScores(parseWars(wars)[0]).get(1), 5);
});
