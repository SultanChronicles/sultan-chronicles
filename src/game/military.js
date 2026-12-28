// All clients replay the same orders from timestamps, including after a reload.
export const LAND_PREFIX = "⚑ FRONT: ";
export const battleMs = 10000;
export const stepMs = 900;
export const recoveryMs = 5 * 60000;
// Older logs had no per-battle clock. Never restart old losses on a later war edit.
const legacyCutoff = Date.UTC(2026, 11, 28, 9, 25);

export function recovering(id, entries, now, capacity) {
  let legacy = 0;
  let missing = 0,
    perMinute = 0;
  for (const e of entries) {
    if (
      e.type !== "lore" ||
      !/^(⚔ WAR|⏳ TRUCE|🕊 PEACE|⚓ Naval battle)/u.test(e.name)
    )
      continue;
    for (const m of (e.lore || "").matchAll(
      /Casualties: #(\d+) -(\d+), #(\d+) -(\d+)(?: @(\d+))?/g,
    )) {
      if (!m[5] && !e.name.startsWith("⚔ WAR: ")) continue;
      const n =
        Number(m[1]) === id
          ? Number(m[2])
          : Number(m[3]) === id
            ? Number(m[4])
            : 0;
      const start = m[5]
        ? Number(m[5])
        : Math.min(legacyCutoff, new Date(e.updated).getTime() || now);
      const age = Math.max(0, now - start);
      if (age >= recoveryMs || !Number.isSafeInteger(n)) continue;
      // Pre-update logs have no individual timestamps. Treat them as a single
      // capped recovery pool so excess historical losses cannot stall recovery.
      if (!m[5]) {
        legacy += n * (1 - age / recoveryMs);
        continue;
      }
      missing += n * (1 - age / recoveryMs);
      perMinute += n / 30;
    }
  }
  const remaining = Math.min(
    1,
    Math.max(0, 1 - (now - legacyCutoff) / recoveryMs),
  );
  const oldLosses = Math.min(Math.floor(capacity * 0.6) * remaining, legacy);
  return {
    missing: Math.ceil(missing + oldLosses),
    perMinute: perMinute + oldLosses / 30,
  };
}

export const TERRAIN_MODS = {
  mountain: { label: "Mountains", armor: 30, supplyPct: -8 },
  hill: { label: "Hills", armor: 15, supplyPct: -2 },
  marsh: { label: "Swamp / Marsh", armor: 12, supplyPct: -5 },
  desert: { label: "Desert", armor: 8, supplyPct: -5 },
  snow: { label: "Snow / Tundra", armor: 10, supplyPct: -5 },
  jungle: { label: "Rainforest", armor: 14, supplyPct: 3 },
  pine: { label: "Pine forest", armor: 10, supplyPct: 3 },
  oak: { label: "Oak forest", armor: 10, supplyPct: 3 },
  autumn: { label: "Autumn woods", armor: 10, supplyPct: 3 },
  meadow: { label: "Grasslands", armor: 0, supplyPct: 6 },
};

export function localDefense(id, [x, y], entries, available) {
  let forts = 0,
    cities = 0,
    ports = 0,
    terrainArmor = 0;
  const biomes = new Set();
  for (const e of entries) {
    if (!e.points?.length) continue;
    if (TERRAIN_MODS[e.type]) {
      const hit = e.points.some(
        (p) => Math.hypot(p[0] - x, p[1] - y) <= (p[2] || 28) + 24,
      );
      if (hit && !biomes.has(e.type)) {
        biomes.add(e.type);
        terrainArmor += TERRAIN_MODS[e.type].armor;
      }
      continue;
    }
    if (e.realm !== id) continue;
    const [a, b] = e.points[0];
    if (Math.hypot(a - x, b - y) > 120) continue;
    if (e.type === "stronghold") forts++;
    if (e.type === "city") cities++;
    if (e.type === "port") ports++;
  }
  const defenders = Math.min(
    available,
    Math.ceil(
      available *
        Math.min(0.45, 0.2 + forts * 0.08 + cities * 0.04 + ports * 0.02),
    ),
  );
  const armor = Math.min(
    75,
    20 * forts + 5 * cities + 5 * ports + terrainArmor,
  );
  return { defenders, armor, forts, cities, ports, biomes: [...biomes] };
}

export function progress(front, troops, now = Date.now()) {
  const elapsed = Math.max(0, now - front.start);
  const combat = front.warId ? battleMs : 0;
  const waves = Array.isArray(front.waves) ? front.waves : [];
  let losses = 0,
    defLoss = 0;
  const armor = 1 + (front.armor || 0) / 100;
  // Six exchanges. Reinforcements cannot retroactively change earlier rounds.
  const rounds = combat ? Math.min(6, Math.floor(elapsed / 5000)) : 0;
  for (let i = 1; i <= rounds; i++) {
    const later = waves.reduce(
      (sum, [at, n]) => sum + (at > front.start + i * 5000 ? n : 0),
      0,
    );
    const a = Math.max(0, troops - later - losses),
      d = front.defenders - defLoss;
    if (!a || !d) continue;
    losses += Math.min(
      a,
      Math.ceil(Math.min(a * 0.13, d * armor * 0.07) + a * 0.008),
    );
    defLoss += Math.min(d, Math.ceil(Math.min(d * 0.13, (a * 0.07) / armor)));
  }
  const future = waves.reduce((sum, [at, n]) => sum + (at > now ? n : 0), 0);
  const wins = troops - future - losses > (front.defenders - defLoss) * armor;
  const count =
    wins && elapsed >= combat
      ? Math.min(
          front.points.length,
          1 + Math.floor((elapsed - combat) / stepMs),
        )
      : 0;
  const done = elapsed >= combat + (wins ? front.points.length * stepMs : 0);
  return {
    count,
    done,
    wins,
    losses,
    defLoss,
    remaining: Math.max(0, Math.ceil((combat - elapsed) / 1000)),
  };
}

export function activeOrder(entry) {
  if (
    entry.type !== "lore" ||
    !(
      entry.name?.startsWith(LAND_PREFIX) || entry.name?.startsWith("⛵ SHIP: ")
    )
  )
    return null;
  const raw = entry.lore?.match(/^Advance: (.+)$/m);
  if (!raw) return null;
  try {
    const f = JSON.parse(raw[1]);
    if (
      !Number.isSafeInteger(f.start) ||
      !Number.isSafeInteger(f.defenders) ||
      f.defenders < 0 ||
      !Array.isArray(f.points) ||
      !f.points.length ||
      f.points.length > 200 ||
      (f.armor !== undefined &&
        (!Number.isInteger(f.armor) || f.armor < 0 || f.armor > 50)) ||
      (f.waves !== undefined &&
        (!Array.isArray(f.waves) ||
          !f.waves.every(
            (w) =>
              Array.isArray(w) &&
              w.length === 2 &&
              w.every(Number.isSafeInteger) &&
              w[1] > 0,
          )))
    )
      return null;
    return f;
  } catch {
    return null;
  }
}

export function commitments(id, entries, now) {
  let land = 0,
    guard = 0,
    fighting = 0,
    attrition = 0;
  for (const e of entries) {
    const f = activeOrder(e);
    if (!f || (e.realm !== id && f.enemy !== id)) continue;
    const men = Number(e.lore.match(/^Troops: (\d+)/m)?.[1] || 0);
    const p = progress(f, men, now);
    if (e.realm === id) {
      if (e.name.startsWith(LAND_PREFIX)) land += men;
      fighting += men - p.losses;
      attrition += p.losses;
    } else {
      guard += f.defenders;
      fighting += f.defenders - p.defLoss;
      attrition += p.defLoss;
    }
  }
  return { land, guard, fighting, attrition };
}
