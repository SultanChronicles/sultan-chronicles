// Client-driven offline bots for Sultan Chronicles.
// Bots run only in the browser tab where they are toggled ON, avoiding multi-tab races.
// Actions: expand into adjacent unclaimed land in peacetime, or counter-attack / offer peace when at war.

import {
  buildOwnership,
  buildCaps,
  ownerAt,
  parseWars,
  parseTreaties,
  realmStats,
  TRUCE_PREFIX,
  PEACE_PREFIX,
  TREATY_PREFIX,
  TREATY_OFFER_PREFIX,
  TREATY_TYPES,
} from "./era.js";
import { terrainAt } from "../map/terrain.js";
import { realmName } from "./realms.js";

const STORAGE_KEY = "sultan-chronicles-bots-muted";
export const BOT_TICK_MS = 45 * 1000;
export const OFFLINE_MS = 3 * 60 * 1000; // Auto-activate bot after 3 min inactivity
export const BOT_COOLDOWN_MS = 60 * 1000; // One automated move per realm every 1 min

export function getMutedBots() {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) || "[]",
    );
    return new Set(Array.isArray(raw) ? raw.filter(Number.isInteger) : []);
  } catch {
    return new Set();
  }
}

export function setBotMuted(realmId, muted) {
  const bots = getMutedBots();
  if (muted) bots.add(realmId);
  else bots.delete(realmId);
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify([...bots]));
  } catch {
    // Ignore storage errors.
  }
  return bots;
}

// Backwards-compatible helpers for the War room toggle pills.
export function getEnabledBots() {
  return getMutedBots();
}
export function setBotEnabled(realmId, enabled) {
  return setBotMuted(realmId, !enabled);
}

// True when a realm has had no human edit in the last OFFLINE_MS
// and no bot edit in the last BOT_COOLDOWN_MS.
export function isRealmOfflineForBot(realmId, entries, now = Date.now()) {
  let lastHuman = 0,
    lastBot = 0;
  for (const e of entries) {
    if (e.realm !== realmId) continue;
    const t = new Date(e.updated).getTime() || 0;
    if (e.author === "Bot") {
      if (t > lastBot) lastBot = t;
    } else if (t > lastHuman) {
      lastHuman = t;
    }
  }
  if (now - lastHuman < OFFLINE_MS) return false;
  if (now - lastBot < BOT_COOLDOWN_MS) return false;
  return true;
}

// Find one land point adjacent to realmId's current border that is currently unclaimed.
export function findExpansionPoint(realmId, ownership, surface) {
  const rows = ownership.get(realmId);
  if (!rows) return null;
  const candidates = [];
  const dirs = [
    [-20, 0],
    [20, 0],
    [0, -20],
    [0, 20],
    [-28, -28],
    [28, -28],
    [-28, 28],
    [28, 28],
    [-36, 0],
    [36, 0],
    [0, -36],
    [0, 36],
  ];
  for (let y = 12; y < rows.length - 12; y += 8) {
    const row = rows[y];
    if (!row?.length) continue;
    for (let k = 0; k < row.length; k += 2) {
      const xLeft = row[k],
        xRight = row[k + 1] ?? xLeft;
      for (const bx of [xLeft, xRight]) {
        for (const [dx, dy] of dirs) {
          const tx = Math.round(bx + dx),
            ty = Math.round(y + dy);
          if (tx < 10 || tx >= 1780 || ty < 10 || ty >= 1332) continue;
          if (terrainAt(tx, ty, surface) !== "land") continue;
          if (ownerAt(tx, ty, ownership) !== null) continue;
          candidates.push([tx, ty]);
          if (candidates.length >= 60) {
            return candidates[Math.floor(Math.random() * candidates.length)];
          }
        }
      }
    }
  }
  if (!candidates.length) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

// Pick an owned land point sufficiently spaced from existing settlements.
export function findBuildPoint(
  realmId,
  ownership,
  entries,
  surface,
  coastal = false,
) {
  const rows = ownership.get(realmId);
  if (!rows) return null;
  const existing = entries
    .filter(
      (e) =>
        ["city", "stronghold", "port"].includes(e.type) && e.points?.length,
    )
    .map((e) => e.points[0]);
  const candidates = [];
  for (let y = 16; y < rows.length - 16; y += 16) {
    const row = rows[y];
    if (!row?.length) continue;
    for (let k = 0; k < row.length; k += 2) {
      const step = coastal ? Math.max(1, (row[k + 1] ?? row[k]) - row[k]) : 24;
      for (let x = row[k] + 8; x < (row[k + 1] ?? row[k]) - 4; x += step) {
        if (terrainAt(x, y, surface) !== "land") continue;
        if (ownerAt(x, y, ownership) !== realmId) continue;
        if (existing.some((p) => Math.hypot(p[0] - x, p[1] - y) < 60)) continue;
        if (coastal) {
          const nearWater = [
            [-16, 0],
            [16, 0],
            [0, -16],
            [0, 16],
          ].some(([dx, dy]) => terrainAt(x + dx, y + dy, surface) !== "land");
          if (!nearWater) continue;
        }
        candidates.push([Math.round(x), Math.round(y)]);
        if (candidates.length >= 25) {
          return candidates[Math.floor(Math.random() * candidates.length)];
        }
      }
    }
  }
  if (!candidates.length) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

// Find the shortest pair of owned settlements not yet connected by a road whose path stays on land.
export function findRoadPair(realmId, entries, surface) {
  const sites = entries.filter(
    (e) =>
      e.realm === realmId &&
      ["city", "stronghold", "port"].includes(e.type) &&
      e.points?.length,
  );
  if (sites.length < 2) return null;
  const roads = entries.filter(
    (e) => e.realm === realmId && e.type === "road" && e.points?.length >= 2,
  );
  const linked = (a, b) =>
    roads.some((r) => {
      const s = r.points[0],
        e = r.points.at(-1);
      return (
        (Math.hypot(s[0] - a[0], s[1] - a[1]) < 40 &&
          Math.hypot(e[0] - b[0], e[1] - b[1]) < 40) ||
        (Math.hypot(s[0] - b[0], s[1] - b[1]) < 40 &&
          Math.hypot(e[0] - a[0], e[1] - a[1]) < 40)
      );
    });
  let best = null,
    bestDist = Infinity;
  for (let i = 0; i < sites.length; i++) {
    for (let j = i + 1; j < sites.length; j++) {
      const a = sites[i].points[0],
        b = sites[j].points[0];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d < 40 || d > 420 || d >= bestDist) continue;
      if (linked(a, b)) continue;
      const steps = Math.max(4, Math.ceil(d / 16));
      let onLand = true;
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        if (
          terrainAt(
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t,
            surface,
          ) !== "land"
        ) {
          onLand = false;
          break;
        }
      }
      if (!onLand) continue;
      bestDist = d;
      best = [
        [Math.round(a[0]), Math.round(a[1])],
        [Math.round(b[0]), Math.round(b[1])],
      ];
    }
  }
  return best;
}

// Find two owned ports not yet connected by a shipping lane across open water.
export function findShippingPair(realmId, entries, surface) {
  const ports = entries.filter(
    (e) => e.realm === realmId && e.type === "port" && e.points?.length,
  );
  if (ports.length < 2) return null;
  const lanes = entries.filter(
    (e) =>
      e.realm === realmId && e.type === "shipping" && e.points?.length >= 2,
  );
  const linked = (a, b) =>
    lanes.some((r) => {
      const s = r.points[0],
        e = r.points.at(-1);
      return (
        (Math.hypot(s[0] - a[0], s[1] - a[1]) < 45 &&
          Math.hypot(e[0] - b[0], e[1] - b[1]) < 45) ||
        (Math.hypot(s[0] - b[0], s[1] - b[1]) < 45 &&
          Math.hypot(e[0] - a[0], e[1] - a[1]) < 45)
      );
    });
  for (let i = 0; i < ports.length; i++) {
    for (let j = i + 1; j < ports.length; j++) {
      const a = ports[i].points[0],
        b = ports[j].points[0];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d < 80 || linked(a, b)) continue;
      const steps = Math.max(6, Math.ceil(d / 20));
      let overWater = true;
      for (let k = 2; k < steps - 1; k++) {
        const t = k / steps;
        if (
          terrainAt(
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t,
            surface,
          ) === "land"
        ) {
          overWater = false;
          break;
        }
      }
      if (!overWater) continue;
      return [
        [Math.round(a[0]), Math.round(a[1])],
        [Math.round(b[0]), Math.round(b[1])],
      ];
    }
  }
  return null;
}

// Decide a single efficient bot action following game rules:
// respond to pending treaties/truces -> peace if losing -> connect roads -> shipping lanes -> build city/fort/port -> expand -> offer treaty/alliance.
export function decideBotAction(realmId, entries, surface, now = Date.now()) {
  const stats = realmStats(realmId, entries, now);
  // 0a. Respond to any pending treaty offer directed at this bot so offers never sit stuck.
  const pendingTreaty = parseTreaties(entries).find(
    (t) => t.pending && t.realmB === realmId,
  );
  if (pendingTreaty) {
    return { kind: "acceptTreaty", treaty: pendingTreaty };
  }
  // 0b. Respond to any pending peace offer directed at this bot.
  const allWars = parseWars(entries, now);
  const incomingTruce = allWars.find((w) => {
    if (!w.pendingTruce) return false;
    const target = w.proposedBy === w.attacker ? w.defender : w.attacker;
    return target === realmId;
  });
  if (incomingTruce) {
    const ratio = stats.capacity > 0 ? stats.army / stats.capacity : 1;
    if (ratio < 0.75) {
      return { kind: "acceptPeace", war: incomingTruce };
    }
  }
  const activeWars = allWars.filter(
    (w) => w.active && (w.attacker === realmId || w.defender === realmId),
  );
  if (activeWars.length) {
    const ratio = stats.capacity > 0 ? stats.army / stats.capacity : 1;
    const losingWar = activeWars.find((w) => !w.pendingTruce);
    if (losingWar && ratio < 0.35) {
      return { kind: "peace", war: losingWar };
    }
  }
  // 1. Highest ROI: connect settlements with roads (+40 army, +10% supply, higher build caps).
  const roadPair = findRoadPair(realmId, entries, surface);
  if (roadPair) return { kind: "route", type: "road", points: roadPair };

  // 2. Connect ports with shipping lanes (+60 army, +15% supply, +1 Trade XP/min).
  const shipPair = findShippingPair(realmId, entries, surface);
  if (shipPair) return { kind: "route", type: "shipping", points: shipPair };

  // 3. Build cities, strongholds, and ports up to build caps on owned land.
  const ownership = buildOwnership(entries);
  const caps = buildCaps(realmId, entries, now);
  if (caps.city.ok) {
    const pt = findBuildPoint(realmId, ownership, entries, surface, false);
    if (pt) return { kind: "build", type: "city", point: pt };
  }
  if (caps.stronghold.ok) {
    const pt = findBuildPoint(realmId, ownership, entries, surface, false);
    if (pt) return { kind: "build", type: "stronghold", point: pt };
  }
  if (caps.port.ok) {
    const pt = findBuildPoint(realmId, ownership, entries, surface, true);
    if (pt) return { kind: "build", type: "port", point: pt };
  }

  // 4. Expand into adjacent unclaimed land using seasonal allowance.
  if (stats.regionDabsThisSeason < stats.allowance) {
    const pt = findExpansionPoint(realmId, ownership, surface);
    if (pt) return { kind: "expand", point: pt };
  }
  // Offer a trade treaty or military alliance to a partner without an existing pact/offer.
  const treaties = parseTreaties(entries);
  for (let other = 0; other < 8; other++) {
    if (other === realmId) continue;
    const already = treaties.some(
      (t) =>
        (t.realmA === realmId && t.realmB === other) ||
        (t.realmA === other && t.realmB === realmId),
    );
    if (already) continue;
    let kind;
    if (stats.activeWarCount > 0) kind = "alliance";
    else if (stats.supplyBonusPct < 20) kind = "trade";
    else if (stats.regionDabsThisSeason >= stats.allowance * 0.7)
      kind = "tribute";
    else
      kind = ["trade", "peace", "alliance", "tribute"][(realmId + other) % 4];
    return {
      kind: "treaty",
      partner: other,
      treatyKind: kind,
      partnerName: realmName(other, entries),
    };
  }
  return null;
}

export function buildBotPayload(realmId, action, clockLabel) {
  if (action.kind === "expand") {
    const [x, y] = action.point;
    return {
      realm: realmId,
      type: "region",
      name: "",
      author: "Bot",
      culture: "",
      lore: "Claim: unclaimed\nAutomated expansion (" + clockLabel + ")",
      points: [[x, y, 28, 0]],
      style: [2, 100, 65, 100, 0, 0],
    };
  }
  if (action.kind === "acceptTreaty") {
    const t = action.treaty;
    return {
      ...t.entry,
      name: TREATY_PREFIX + t.title,
      lore:
        (t.entry.lore || "") +
        "\nAccepted by #" +
        realmId +
        " (Bot) in " +
        clockLabel,
    };
  }
  if (action.kind === "acceptPeace") {
    const w = action.war;
    return {
      ...w.entry,
      name: PEACE_PREFIX + w.title,
      lore:
        (w.entry.lore || "") +
        "\nAccepted by #" +
        realmId +
        " (Bot) in " +
        clockLabel,
    };
  }
  if (action.kind === "route") {
    return {
      realm: realmId,
      type: action.type,
      name: action.type === "road" ? "Trade Road" : "Merchant Lane",
      author: "Bot",
      culture: "",
      lore: "Built automatically in " + clockLabel + ".",
      points: action.points,
      curved: false,
    };
  }
  if (action.kind === "build") {
    const [x, y] = action.point;
    const label =
      action.type === "city"
        ? "Outpost City"
        : action.type === "stronghold"
          ? "Border Keep"
          : "Trade Port";
    return {
      realm: realmId,
      type: action.type,
      name: label,
      author: "Bot",
      culture: "",
      lore: "Built automatically in " + clockLabel + ".",
      points: [[x, y]],
    };
  }
  if (action.kind === "treaty") {
    const info = TREATY_TYPES[action.treatyKind] || TREATY_TYPES.trade;
    const title = info.label + " (" + clockLabel + ")";
    return {
      realm: realmId,
      type: "lore",
      name: TREATY_OFFER_PREFIX + title,
      author: "Bot",
      culture: "",
      lore:
        "Signed in " +
        clockLabel +
        "\nTreaty type: " +
        action.treatyKind +
        " (" +
        info.label +
        ")\nPartner realm #" +
        action.partner +
        " (" +
        action.partnerName +
        ")\nBuff: " +
        info.buff +
        "\nDebuff: " +
        info.debuff,
      points: [],
    };
  }
  if (action.kind === "peace") {
    const w = action.war;
    return {
      ...w.entry,
      name: TRUCE_PREFIX + w.title,
      lore:
        (w.entry.lore || "") +
        "\n\n---\nPeace proposed by #" +
        realmId +
        " (Bot) in " +
        clockLabel +
        "\nOutcome: White peace",
    };
  }
  return null;
}
