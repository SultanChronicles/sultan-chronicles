import { recovering, commitments, TERRAIN_MODS } from "./military.js";
import { brushRows, union, subtract } from "../map/relief.js";
import { height as H } from "../map/terrain-mask.js";

// Shared deterministic 1500s world clock & city-based military/conquest math.
// Every player sees the exact same in-game date with zero extra server state.
// Pace: 30 real minutes = 1 in-game season (2 real hours = 1 in-game year).

export const ERA_EPOCH_MS = Date.UTC(2026, 11, 27, 0, 0, 0);
export const REAL_MS_PER_YEAR = 20 * 60 * 1000;
export const REAL_MS_PER_SEASON = REAL_MS_PER_YEAR / 4;
export const SEASON_COOLDOWN_MS = REAL_MS_PER_SEASON;

const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function worldClock(now = Date.now()) {
  const elapsed = Math.max(0, now - ERA_EPOCH_MS);
  const yearOffset = Math.floor(elapsed / REAL_MS_PER_YEAR);
  const year = 1500 + yearOffset;
  const yearFrac = (elapsed % REAL_MS_PER_YEAR) / REAL_MS_PER_YEAR;
  const seasonIndex = Math.min(3, Math.floor(yearFrac * 4));
  const seasonProgress = (yearFrac * 4) % 1;
  const monthIndex = Math.min(11, Math.floor(yearFrac * 12));
  const nextSeasonMs = Math.ceil((1 - seasonProgress) * REAL_MS_PER_SEASON);
  const season = SEASONS[seasonIndex];
  const month = MONTHS[monthIndex];
  return {
    year,
    season,
    seasonIndex,
    month,
    yearProgress: yearFrac,
    seasonProgress,
    nextSeasonMs,
    label: season + " " + year,
  };
}

export function formatDuration(ms) {
  if (!(ms > 0)) return "Ready";
  const totalMin = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours > 0) return hours + "h " + mins + "m";
  return mins + "m";
}

export const WAR_PREFIX = "⚔ WAR: ";
export const MAX_DABS_PER_STROKE = 6;
export const SETTLEMENT_TYPES = {
  annex: {
    label: "Unconditional annexation",
    winnerBuff: "Free annexation (+60 dabs, keep all land)",
    loserDebuff: "Capitulated (-10% army/supply)",
    winSupply: 0,
    winArmy: 0,
    winAllowance: 60,
    loseSupply: -10,
    loseArmy: -10,
    access: true,
  },
  tributeAccess: {
    label: "Tribute & free access",
    winnerBuff: "+25% supply, +25% army, free access",
    loserDebuff: "-25% supply, -25% army",
    winSupply: 25,
    winArmy: 25,
    winAllowance: 0,
    loseSupply: -25,
    loseArmy: -25,
    access: true,
  },
  reparations: {
    label: "War reparations",
    winnerBuff: "+20% supply",
    loserDebuff: "-20% supply",
    winSupply: 20,
    winArmy: 0,
    winAllowance: 0,
    loseSupply: -20,
    loseArmy: 0,
  },
  tribute: {
    label: "Vassal tribute",
    winnerBuff: "+10 dabs/season",
    loserDebuff: "-15% army",
    winSupply: 0,
    winArmy: 0,
    winAllowance: 10,
    loseSupply: 0,
    loseArmy: -15,
  },
  demilitarize: {
    label: "Demilitarization",
    winnerBuff: "+15% army",
    loserDebuff: "-25% army",
    winSupply: 0,
    winArmy: 15,
    winAllowance: 0,
    loseSupply: 0,
    loseArmy: -25,
  },
  monopoly: {
    label: "Trade monopoly",
    winnerBuff: "+25% supply",
    loserDebuff: "-15% supply",
    winSupply: 25,
    winArmy: 0,
    winAllowance: 0,
    loseSupply: -15,
    loseArmy: 0,
  },
  magnanimous: {
    label: "Magnanimous peace",
    winnerBuff: "+10% supply",
    loserDebuff: "No penalty",
    winSupply: 10,
    winArmy: 0,
    winAllowance: 0,
    loseSupply: 0,
    loseArmy: 0,
  },
};

export function parseSettlements(realmId, entries = [], now = Date.now()) {
  let supplyPct = 0,
    armyPct = 0,
    allowanceDelta = 0,
    count = 0;
  const accessTo = new Set();
  for (const w of parseWars(entries, now)) {
    if (!w.concluded) continue;
    if (now - w.updatedMs > REAL_MS_PER_YEAR) continue;
    const body = typeof w.entry?.lore === "string" ? w.entry.lore : "";
    const m = body.match(
      /Settlement: (annex|tributeAccess|reparations|tribute|demilitarize|monopoly|magnanimous) winner #(\d+) loser #(\d+)/,
    );
    if (!m) continue;
    const info = SETTLEMENT_TYPES[m[1]];
    if (!info) continue;
    const winner = Number(m[2]),
      loser = Number(m[3]);
    if (realmId === winner) {
      supplyPct += info.winSupply;
      armyPct += info.winArmy;
      allowanceDelta += info.winAllowance;
      if (info.access) accessTo.add(loser);
      count++;
    } else if (realmId === loser) {
      supplyPct += info.loseSupply;
      armyPct += info.loseArmy;
      count++;
    }
  }
  return {
    count,
    supplyPct: Math.max(-40, Math.min(50, supplyPct)),
    armyPct: Math.max(-40, Math.min(40, armyPct)),
    allowanceDelta,
    accessTo,
  };
}

export const SURRENDER_CITY_RATIO = 0.5;
export const SURRENDER_ARMY_RATIO = 0.3;

// Automatic capitulation when a side loses >= 50% of its starting cities AND
// takes casualties >= 30% of its starting army during that war.
export function parseSurrender(war, entries = [], now = Date.now()) {
  if (!war?.active || war.defender === null) return null;
  const body = war.combatLog ?? war.entry?.lore ?? "";
  const cas = new Map();
  const cRegex = /Casualties: #(\d+) -(\d+), #(\d+) -(\d+)/g;
  let m;
  while ((m = cRegex.exec(body))) {
    const a = Number(m[1]),
      al = Number(m[2]),
      b = Number(m[3]),
      bl = Number(m[4]);
    cas.set(a, (cas.get(a) || 0) + al);
    cas.set(b, (cas.get(b) || 0) + bl);
  }
  const lostCities = new Map();
  const cityRegex = /CitiesLost: #(\d+) \+(\d+)/g;
  while ((m = cityRegex.exec(body))) {
    const id = Number(m[1]);
    lostCities.set(id, (lostCities.get(id) || 0) + Number(m[2]));
  }
  for (const [loser, winner] of [
    [war.defender, war.attacker],
    [war.attacker, war.defender],
  ]) {
    const casualties = cas.get(loser) || 0;
    const citiesLost = lostCities.get(loser) || 0;
    if (casualties <= 0 || citiesLost <= 0) continue;
    let curCities = 0;
    for (const e of entries) {
      if (e.realm === loser && e.type === "city") curCities++;
    }
    const startingCities = curCities + citiesLost;
    const cityThreshold = Math.max(
      1,
      Math.ceil(startingCities * SURRENDER_CITY_RATIO),
    );
    const st = realmStats(loser, entries, now);
    const startingArmy = Math.max(
      100,
      (st.capacity || st.army || 0) + casualties,
    );
    const armyThreshold = Math.max(
      50,
      Math.round(startingArmy * SURRENDER_ARMY_RATIO),
    );
    if (citiesLost >= cityThreshold && casualties >= armyThreshold) {
      return {
        winner,
        loser,
        citiesLost,
        startingCities,
        casualties,
        startingArmy,
      };
    }
  }
  return null;
}

export const VICTORY_POINTS = 100;

export const SIEGE_COSTS = {
  land: { att: 0, def: 0, points: 5 },
  port: { att: 25, def: 15, points: 20 },
  city: { att: 45, def: 25, points: 30 },
  stronghold: { att: 70, def: 35, points: 40 },
};

export function parseWarScores(war) {
  const scores = new Map();
  const body = war?.combatLog ?? war?.entry?.lore ?? "";
  const regex = /WinScore: #(\d+) \+(\d+)/g;
  let m;
  while ((m = regex.exec(body))) {
    const id = Number(m[1]);
    scores.set(id, (scores.get(id) || 0) + Number(m[2]));
  }
  return scores;
}

export function parseBattleLosses(realmId, entries = [], now = Date.now()) {
  let loss = 0;
  for (const w of parseWars(entries, now)) {
    if (!w.active) continue;
    const body = w.combatLog ?? w.entry.lore ?? "";
    const regex = /Casualties: #(\d+) -(\d+), #(\d+) -(\d+)/g;
    let m;
    while ((m = regex.exec(body))) {
      if (Number(m[1]) === realmId) loss += Number(m[2]);
      if (Number(m[3]) === realmId) loss += Number(m[4]);
    }
  }
  return loss;
}

export function computeBattle(
  attackerArmy,
  defenderArmy,
  dabs = 1,
  captured = [],
) {
  const ratio = Math.min(
    2.5,
    Math.max(0.4, defenderArmy / Math.max(100, attackerArmy)),
  );
  let attLoss = Math.max(5, Math.round(dabs * 6 * ratio));
  let defLoss = Math.max(5, Math.round(dabs * 7 * (1 / ratio)));
  let points = SIEGE_COSTS.land.points;
  for (const e of captured) {
    const cost = SIEGE_COSTS[e.type];
    if (!cost) continue;
    attLoss += Math.round(cost.att * Math.min(1.8, Math.max(0.7, ratio)));
    defLoss += cost.def;
    points += cost.points;
  }
  return { attLoss, defLoss, points };
}
export const TRUCE_PREFIX = "⏳ TRUCE: ";
export const PEACE_PREFIX = "🕊 PEACE: ";
export const TREATY_PREFIX = "📜 TREATY: ";
export const TREATY_OFFER_PREFIX = "⏳ TREATY_OFFER: ";

export const TREATY_TYPES = {
  trade: {
    label: "Trade treaty",
    buff: "+25% supply",
    debuff: "-10% army",
    supplyPct: 25,
    armyPct: -10,
    allowanceDelta: 0,
  },
  peace: {
    label: "Peace pact",
    buff: "+15% supply",
    debuff: "-15% army",
    supplyPct: 15,
    armyPct: -15,
    allowanceDelta: 0,
  },
  alliance: {
    label: "Military alliance",
    buff: "+20% army",
    debuff: "-15% supply",
    supplyPct: -15,
    armyPct: 20,
    allowanceDelta: 0,
  },
  tribute: {
    label: "Tribute / border pact",
    buff: "+8 dabs/season",
    debuff: "-10% supply",
    supplyPct: -10,
    armyPct: 0,
    allowanceDelta: 8,
  },
};

export function parseTreaties(entries = [], now = Date.now()) {
  const treaties = [];
  for (const e of entries) {
    if (e.type !== "lore" || typeof e.name !== "string") continue;
    const isActive = e.name.startsWith(TREATY_PREFIX);
    const isPending = e.name.startsWith(TREATY_OFFER_PREFIX);
    if (!isActive && !isPending) continue;
    const raw = e.name.slice(
      (isActive ? TREATY_PREFIX : TREATY_OFFER_PREFIX).length,
    );
    const body = typeof e.lore === "string" ? e.lore : "";
    const kindMatch = body.match(/Treaty type: (trade|peace|alliance|tribute)/);
    const partnerMatch = body.match(/Partner realm #(\d+)/);
    const durMatch = body.match(/DurationSeasons:\s*(\d+)/);
    const durationSeasons = durMatch
      ? Math.max(1, Math.min(24, Number(durMatch[1])))
      : 4;
    const updatedMs = new Date(e.updated).getTime() || 0;
    const expiresMs = isActive
      ? updatedMs + durationSeasons * REAL_MS_PER_SEASON
      : 0;
    const remainingMs = isActive ? Math.max(0, expiresMs - now) : 0;
    const expired = isActive && remainingMs === 0;
    const kind = kindMatch ? kindMatch[1] : "trade";
    const info = TREATY_TYPES[kind] || TREATY_TYPES.trade;
    const exMatch = body.match(
      /Exchange:\s*armyA=([+-]?\d+)\s+supplyA=([+-]?\d+)\s+armyB=([+-]?\d+)\s+supplyB=([+-]?\d+)/,
    );
    const exchange = exMatch
      ? {
          armyA: Number(exMatch[1]),
          supplyA: Number(exMatch[2]),
          armyB: Number(exMatch[3]),
          supplyB: Number(exMatch[4]),
        }
      : null;
    const fmt = (n, u) => (n > 0 ? "+" + n + u : n + u);
    const buff = exchange
      ? "A: " +
        fmt(exchange.armyA, " army") +
        ", " +
        fmt(exchange.supplyA, "% supply")
      : info.buff;
    const debuff = exchange
      ? "B: " +
        fmt(exchange.armyB, " army") +
        ", " +
        fmt(exchange.supplyB, "% supply")
      : info.debuff;
    treaties.push({
      id: e.id,
      title: raw,
      kind,
      label: exchange ? "Custom exchange pact" : info.label,
      buff,
      debuff,
      supplyPct: exchange ? 0 : info.supplyPct,
      armyPct: exchange ? 0 : info.armyPct,
      allowanceDelta: info.allowanceDelta,
      exchange,
      realmA: e.realm,
      realmB: partnerMatch ? Number(partnerMatch[1]) : null,
      pending: isPending,
      durationSeasons,
      expiresMs,
      remainingMs,
      expired,
      updatedMs,
      entry: e,
    });
  }
  return treaties.sort((a, b) => b.updatedMs - a.updatedMs);
}

export function activeTreatyBetween(
  realmA,
  realmB,
  entries = [],
  now = Date.now(),
) {
  if (realmA === realmB) return null;
  return (
    parseTreaties(entries, now).find(
      (t) =>
        !t.pending &&
        !t.expired &&
        ((t.realmA === realmA && t.realmB === realmB) ||
          (t.realmA === realmB && t.realmB === realmA)),
    ) || null
  );
}

export function parseWars(entries = [], now = Date.now()) {
  const wars = [];
  for (const e of entries) {
    if (e.type !== "lore" || typeof e.name !== "string") continue;
    const isWar = e.name.startsWith(WAR_PREFIX);
    const isTruce = e.name.startsWith(TRUCE_PREFIX);
    const isPeace = e.name.startsWith(PEACE_PREFIX);
    if (!isWar && !isTruce && !isPeace) continue;
    const raw = e.name.slice(
      (isWar ? WAR_PREFIX : isTruce ? TRUCE_PREFIX : PEACE_PREFIX).length,
    );
    const updatedMs = new Date(e.updated).getTime() || 0;
    const ageMs = Math.max(0, now - updatedMs);
    const remainingMs = isWar ? Math.max(0, SEASON_COOLDOWN_MS - ageMs) : 0;
    const body = typeof e.lore === "string" ? e.lore : "";
    const match = body.match(/Target realm #(\d+)/);
    const propMatches = [...body.matchAll(/Peace proposed by #(\d+)/g)];
    const proposedBy =
      isTruce && propMatches.length ? Number(propMatches.at(-1)[1]) : null;
    wars.push({
      id: e.id,
      title: raw,
      attacker: e.realm,
      defender: match ? Number(match[1]) : null,
      updatedMs,
      remainingMs,
      pendingTruce: isTruce,
      proposedBy,
      concluded: isPeace,
      // Campaigns end through truce or peace. The season timer only tracks cooldown.
      active: isWar,
      entry: e,
    });
  }
  // One diplomatic state per pair, including declarations made in opposite directions.
  // Keep all historic peace settlements and retain parallel campaign scores without
  // copying any of the old records into the writable entry.
  const pairs = new Map(),
    current = [];
  for (const w of wars.sort(
    (a, b) =>
      b.updatedMs - a.updatedMs || String(b.id).localeCompare(String(a.id)),
  )) {
    if (w.defender === null || w.attacker === w.defender) continue;
    const key = [w.attacker, w.defender].sort().join("/");
    if (w.concluded) {
      current.push(w);
      pairs.set(key, null);
    } else if (!pairs.has(key)) {
      w.combatLog = w.entry.lore || "";
      pairs.set(key, w);
      current.push(w);
    } else if (pairs.get(key) && w.active) {
      pairs.get(key).combatLog += "\n" + (w.entry.lore || "");
    }
  }
  return current;
}

export function realmStats(realmId, entries = [], now = Date.now()) {
  let cities = 0,
    strongholds = 0,
    ports = 0,
    roads = 0,
    shipping = 0,
    terrainSupplyPct = 0,
    regionDabsThisSeason = 0,
    lastRegionUpdate = 0;

  for (const e of entries) {
    if (e.realm !== realmId) continue;
    if (e.type === "city") cities++;
    else if (e.type === "stronghold") strongholds++;
    else if (e.type === "port") ports++;
    else if (e.type === "road") roads++;
    else if (e.type === "shipping") shipping++;
    else if (TERRAIN_MODS[e.type]) {
      terrainSupplyPct += TERRAIN_MODS[e.type].supplyPct;
    } else if (e.type === "region") {
      const t = new Date(e.updated).getTime() || 0;
      if (t > lastRegionUpdate) lastRegionUpdate = t;
      if (now - t < SEASON_COOLDOWN_MS && !e.lore?.startsWith("Landing ID: ")) {
        regionDabsThisSeason += Array.isArray(e.points) ? e.points.length : 0;
      }
    }
  }

  // Active (accepted) treaties apply buffs & debuffs to both signatory realms.
  const myTreaties = parseTreaties(entries, now).filter(
    (tr) =>
      !tr.pending &&
      !tr.expired &&
      (tr.realmA === realmId || tr.realmB === realmId),
  );
  let treatySupplyPct = 0,
    treatyArmyPct = 0,
    treatyArmyFlat = 0,
    treatyAllowance = 0;
  for (const tr of myTreaties) {
    if (tr.exchange) {
      if (tr.realmA === realmId) {
        treatyArmyFlat += tr.exchange.armyA;
        treatySupplyPct += tr.exchange.supplyA;
      } else if (tr.realmB === realmId) {
        treatyArmyFlat += tr.exchange.armyB;
        treatySupplyPct += tr.exchange.supplyB;
      }
    } else {
      treatySupplyPct += tr.supplyPct;
      treatyArmyPct += tr.armyPct;
    }
    treatyAllowance += tr.allowanceDelta;
  }
  treatySupplyPct = Math.max(-40, Math.min(80, treatySupplyPct));
  treatyArmyPct = Math.max(-40, Math.min(60, treatyArmyPct));

  // Active wars apply wartime buffs (mobilization) & economic/supply debuffs to both sides.
  const allActiveWars = parseWars(entries, now).filter((w) => w.active);
  const myActiveWars = allActiveWars.filter(
    (w) => w.attacker === realmId || w.defender === realmId,
  );
  const warSupplyPct = Math.max(-40, myActiveWars.length * -20);
  const warArmyPct = Math.min(30, myActiveWars.length * 10);

  // Conquest attrition: taking land this season costs army manpower & supply (overextension).
  const attritionArmyPct = -Math.min(30, Math.floor(regionDabsThisSeason / 5));
  const attritionSupplyPct = -Math.min(
    20,
    Math.floor(regionDabsThisSeason / 10),
  );

  // Post-war settlement buffs & debuffs (lasts 1 in-game year = 2 real hours).
  const settlement = parseSettlements(realmId, entries, now);

  // Ships currently at sea tie up manpower & supply (higher cost for warships during active wars).
  let shipsAtSea = 0,
    shipArmyCost = 0,
    shipSupplyPct = 0;
  for (const e of entries) {
    if (
      e.realm !== realmId ||
      e.type !== "lore" ||
      !e.name?.startsWith("⛵ SHIP: ")
    )
      continue;
    const m = typeof e.lore === "string" && e.lore.match(/DurationMs: (\d+)/);
    const dur = m ? Number(m[1]) : 0;
    const started =
      Number(e.lore?.match(/^Departure: (\d+)/m)?.[1]) ||
      new Date(e.updated).getTime() ||
      now;
    const landed = /^(?:Landed|Occupied): yes/m.test(e.lore || "");
    if (landed || (dur && now - started >= dur)) {
      shipArmyCost += Number(e.lore.match(/Troops:\s*(\d+)/)?.[1] || 0);
    } else if (dur) {
      shipsAtSea++;
      const tm = typeof e.lore === "string" && e.lore.match(/Troops:\s*(\d+)/);
      const embarked = tm ? Number(tm[1]) : null;
      if (myActiveWars.length) {
        shipArmyCost += embarked !== null ? embarked : 25;
        shipSupplyPct -= 5;
      } else {
        shipArmyCost += embarked !== null ? embarked : 10;
      }
    }
  }
  shipSupplyPct = Math.max(-20, shipSupplyPct);

  // Connectivity bonus & isolation debuff: interconnecting cities/ports via roads & sea lanes boosts army & supply.
  const supplyLinks = roads + shipping;
  const totalSites = cities + strongholds + ports;
  const networkSupplyPct =
    totalSites >= 2 && supplyLinks >= totalSites - 1
      ? 10
      : totalSites >= 3 && supplyLinks === 0
        ? -15
        : 0;
  const networkArmyPct =
    totalSites >= 2 && supplyLinks >= totalSites - 1
      ? 15
      : totalSites >= 3 && supplyLinks === 0
        ? -10
        : 0;
  terrainSupplyPct = Math.max(-20, Math.min(25, terrainSupplyPct));
  const supplyBonusPct = Math.max(
    -50,
    Math.min(
      120,
      roads * 10 +
        shipping * 15 +
        networkSupplyPct +
        terrainSupplyPct +
        treatySupplyPct +
        warSupplyPct +
        attritionSupplyPct +
        settlement.supplyPct +
        shipSupplyPct,
    ),
  );
  const rawArmy =
    100 +
    cities * 100 +
    strongholds * 80 +
    ports * 50 +
    roads * 40 +
    shipping * 60;
  const armyModPct = Math.max(
    -55,
    networkArmyPct +
      treatyArmyPct +
      warArmyPct +
      attritionArmyPct +
      settlement.armyPct,
  );
  const deployed = commitments(realmId, entries, now);
  const totalArmy = Math.max(
    50,
    Math.round(rawArmy * (1 + supplyBonusPct / 100) * (1 + armyModPct / 100)) +
      treatyArmyFlat,
  );
  const recovery = recovering(realmId, entries, now, totalArmy);
  const unassigned = Math.max(
    0,
    totalArmy - shipArmyCost - deployed.land - deployed.guard,
  );
  // Preserve a small rebuilding force after heavy losses, never duplicate troops on orders.
  const battleLosses = Math.min(
    recovery.missing,
    Math.floor(totalArmy * 0.95),
    unassigned,
  );
  const army = unassigned - battleLosses;

  // Conquest budget: painted region brush dabs allowed per season (6 real hours).
  const allowance = Math.max(
    6,
    Math.min(
      140,
      Math.round(army / 20) + treatyAllowance + settlement.allowanceDelta,
    ),
  );
  const wars = allActiveWars.filter((w) => w.attacker === realmId);
  const lastWar = wars[0];
  const warCooldownMs = lastWar ? lastWar.remainingMs : 0;

  return {
    realm: realmId,
    cities,
    strongholds,
    ports,
    roads,
    shipping,
    supplyLinks,
    supplyBonusPct,
    army,
    allowance,
    regionDabsThisSeason,
    lastRegionUpdate,
    warCooldownMs,
    wars,
    activeWarCount: myActiveWars.length,
    warSupplyPct,
    warArmyPct,
    attritionArmyPct,
    attritionSupplyPct,
    battleLosses,
    capacity: totalArmy,
    deployed,
    regeneration: recovery.perMinute,
    shipsAtSea,
    shipArmyCost,
    shipSupplyPct,
    settlement,
    treaties: myTreaties,
    treatySupplyPct,
    treatyArmyPct,
  };
}

function rowContains(edges, x) {
  let i = 0;
  while (i < edges.length && x >= edges[i]) i++;
  return (i & 1) === 1;
}

// Chronological latest-wins territory ownership map: Map<realmId, rows[]>
// Every land pixel belongs to at most one realm, so borders are clean and continuous.
export function buildOwnership(entries = [], draft = null) {
  const regions = entries
    .filter(
      (e) => e.type === "region" && Array.isArray(e.points) && e.points.length,
    )
    .slice()
    .sort((a, b) => {
      const ta = a === draft ? Infinity : new Date(a.updated).getTime() || 0;
      const tb = b === draft ? Infinity : new Date(b.updated).getTime() || 0;
      return ta - tb;
    });
  const map = new Map();
  for (const e of regions) {
    const added = brushRows(e.points).slice();
    const unclaimedOnly =
      e.claimUnclaimed === true || /\bClaim:\s*unclaimed\b/i.test(e.lore || "");
    if (unclaimedOnly) {
      for (const [other, rows] of map.entries()) {
        if (other === e.realm) continue;
        for (let y = 0; y < H; y++) {
          if (added[y]?.length && rows[y]?.length)
            added[y] = subtract(added[y], rows[y]);
        }
      }
    } else {
      for (const [other, rows] of map.entries()) {
        if (other === e.realm) continue;
        for (let y = 0; y < H; y++) {
          if (rows[y]?.length && added[y]?.length)
            rows[y] = subtract(rows[y], added[y]);
        }
      }
    }
    const existing = map.get(e.realm);
    if (!existing) {
      map.set(e.realm, added);
    } else {
      for (let y = 0; y < H; y++) {
        if (added[y]?.length) existing[y] = union(existing[y] || [], added[y]);
      }
    }
  }
  return map;
}

export function ownerAt(x, y, ownership) {
  const row = Math.floor(y);
  if (row < 0 || row >= H) return null;
  for (const [realmId, rows] of ownership.entries()) {
    const edges = rows[row];
    if (edges?.length && rowContains(edges, x)) return realmId;
  }
  return null;
}

export function isAtWarWith(realmA, realmB, entries = [], now = Date.now()) {
  if (realmA === realmB) return true;
  return parseWars(entries, now).some(
    (w) =>
      w.active &&
      ((w.attacker === realmA && w.defender === realmB) ||
        (w.attacker === realmB && w.defender === realmA)),
  );
}

export function territoryPaintError(
  myRealm,
  x,
  y,
  ownership,
  entries = [],
  now = Date.now(),
) {
  const owner = ownerAt(x, y, ownership);
  if (owner === null || owner === myRealm) return "";
  if (isAtWarWith(myRealm, owner, entries, now)) return "";
  if (parseSettlements(myRealm, entries, now).accessTo.has(owner)) return "";
  return { owner };
}

// Resource-based build caps for cities, strongholds, and ports.
// Uses Trade XP level (from shipping lanes & arrived voyages), roads/sea lanes, and active wars.
export function buildCaps(realmId, entries = [], now = Date.now()) {
  let cities = 0,
    strongholds = 0,
    ports = 0,
    roads = 0,
    shipping = 0;
  for (const e of entries) {
    if (e.realm !== realmId) continue;
    if (e.type === "city") cities++;
    else if (e.type === "stronghold") strongholds++;
    else if (e.type === "port") ports++;
    else if (e.type === "road") roads++;
    else if (e.type === "shipping") shipping++;
  }
  const activeWars = parseWars(entries, now).filter(
    (w) => w.active && (w.attacker === realmId || w.defender === realmId),
  ).length;
  // Estimate Trade Level from active shipping lanes (+1 XP/min).
  let xp = 0;
  for (const e of entries) {
    if (e.realm !== realmId) continue;
    if (e.type === "shipping") {
      xp += Math.round(
        Math.max(0, (now - (new Date(e.updated).getTime() || now)) / 60000),
      );
    } else if (e.type === "lore" && e.name?.startsWith("⛵ SHIP: ")) {
      const m = typeof e.lore === "string" && e.lore.match(/DurationMs: (\d+)/);
      const dur = m ? Number(m[1]) : 0;
      const started =
        Number(e.lore?.match(/^Departure: (\d+)/m)?.[1]) ||
        new Date(e.updated).getTime() ||
        now;
      if (
        /^(?:Landed|Occupied): yes/m.test(e.lore || "") ||
        (dur && now - started >= dur)
      )
        xp += 25;
    }
  }
  const tradeLevel = 1 + Math.floor(xp / 100);
  const links = roads + shipping;
  const maxCities = Math.min(
    20,
    2 + Math.floor(tradeLevel / 2) + Math.floor(links / 2),
  );
  const maxStrongholds = Math.min(
    20,
    1 + Math.ceil(cities * 0.75) + activeWars,
  );
  const maxPorts = Math.min(
    15,
    1 + Math.floor(cities * 0.5) + Math.floor(tradeLevel / 3),
  );
  return {
    city: { count: cities, max: maxCities, ok: cities < maxCities },
    stronghold: {
      count: strongholds,
      max: maxStrongholds,
      ok: strongholds < maxStrongholds,
    },
    port: { count: ports, max: maxPorts, ok: ports < maxPorts },
    tradeLevel,
  };
}

// Find all enemy cities, strongholds, ports, and terrain/biome layers (e.g. deserts,
// forests, mountains) whose location/label lies inside a newly conquered region.
export function findCapturedStructures(region, entries = [], now = Date.now()) {
  if (
    !region ||
    region.type !== "region" ||
    !Array.isArray(region.points) ||
    !region.points.length
  )
    return [];
  const mask = brushRows(region.points);
  const captured = [];
  for (const e of entries) {
    const isStructure = ["city", "stronghold", "port"].includes(e.type);
    const isTerrain = [
      "land",
      "mountain",
      "hill",
      "pine",
      "oak",
      "jungle",
      "autumn",
      "meadow",
      "desert",
      "snow",
      "marsh",
    ].includes(e.type);
    if (!isStructure && !isTerrain) continue;
    if (e.realm === region.realm) continue;
    if (!Array.isArray(e.points) || !e.points.length) continue;
    const pt = isStructure
      ? e.points[0]
      : e.style?.length === 9
        ? [e.style[7], e.style[8]]
        : e.points[Math.floor(e.points.length / 2)];
    const [x, y] = pt;
    const row = Math.floor(y);
    if (row < 0 || row >= H) continue;
    const edges = mask[row];
    if (!edges?.length || !rowContains(edges, x)) continue;
    if (!isAtWarWith(region.realm, e.realm, entries, now)) continue;
    captured.push(e);
  }
  return captured;
}

// Check if two realms share a direct land border in the current ownership masks.
export function realmsShareBorder(realmA, realmB, ownership, margin = 20) {
  const rowsA = ownership.get(realmA);
  const rowsB = ownership.get(realmB);
  if (!rowsA || !rowsB) return false;
  for (let y = 0; y < H; y++) {
    const a = rowsA[y];
    if (!a?.length) continue;
    for (let dy = -margin; dy <= margin; dy++) {
      const b = rowsB[y + dy];
      if (!b?.length) continue;
      for (let i = 0; i < a.length; i += 2) {
        const a0 = a[i] - margin,
          a1 = (a[i + 1] ?? 1790) + margin;
        for (let j = 0; j < b.length; j += 2) {
          const b0 = b[j],
            b1 = b[j + 1] ?? 1790;
          if (a0 <= b1 && b0 <= a1) return true;
        }
      }
    }
  }
  return false;
}

// Examine the actual painted land, including brush edges and coastal strokes.
export function landingFootprint(region, ownership, surface) {
  const mask = brushRows(region.points);
  const opponents = new Set();
  let free = false;
  for (let y = 0; y < H; y++) {
    if (!mask[y].length || !surface.landRows[y]?.length) continue;
    // A ∩ B = A minus (A minus B), using the scanline operations used for ownership.
    let remaining = subtract(mask[y], subtract(mask[y], surface.landRows[y]));
    if (!remaining.length) continue;
    for (const [realm, rows] of ownership) {
      if (!rows[y]?.length) continue;
      const outside = subtract(remaining, rows[y]);
      if (realm !== region.realm && subtract(remaining, outside).length)
        opponents.add(realm);
      remaining = outside;
      if (!remaining.length) break;
    }
    if (remaining.length) free = true;
  }
  return { opponents, free };
}
