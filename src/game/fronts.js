import { localDefense, activeOrder, LAND_PREFIX } from "./military.js";
export { progress, battleMs, stepMs } from "./military.js";
import {
  buildOwnership,
  ownerAt,
  parseWars,
  realmStats,
  landingFootprint,
} from "./era.js";
import { geography } from "../map/geography.js";
import { terrainAt } from "../map/terrain.js";
import { realmName } from "./realms.js";
import { landedCrew } from "./fleet.js";

// Grow a connected wave from the nearest landing. Never jump a strait or a neutral border.
export function planLanding(
  ship,
  entries,
  now = Date.now(),
  ownership = buildOwnership(entries),
) {
  if (!ship.arrived) throw Error("Choose an available docked ship.");
  const surface = geography(entries);
  const [cx, cy] = ship.end.map(Math.round);
  const troops = Math.max(0, Number(ship.troops) || 0);
  // OpenFront-style scaling: more committed troops sweep a larger connected front.
  const bonus = Math.max(0, troops - 20);
  const maxRadius = ship.land
    ? Math.min(420, 220 + Math.round(bonus / 5))
    : Math.min(420, 220 + Math.round(bonus / 4));
  const valid = (x, y) =>
    terrainAt(x, y, surface) === "land" &&
    Math.hypot(x - cx, y - cy) <= maxRadius;
  // The seasonal brush budget belongs to manual land campaigns only.
  const budget = ship.land
    ? Math.min(180, Math.max(18, 18 + Math.round(bonus / 6)))
    : Math.min(200, Math.max(48, 48 + Math.round(bonus / 5)));
  const needsEnemy = ship.occupied || ship.campaign;
  const wars = parseWars(entries, now).filter((w) => w.active);
  const warFor = (id) =>
    wars.find(
      (w) =>
        (w.attacker === ship.realm && w.defender === id) ||
        (w.defender === ship.realm && w.attacker === id),
    );
  if (ship.land) {
    if (!valid(cx, cy) || ownerAt(cx, cy, ownership) !== ship.target)
      throw Error("Select enemy land on your shared border.");
    let adjacent = false;
    const rows = ownership.get(ship.realm);
    for (let y = cy - 45; y <= cy + 45 && !adjacent; y++) {
      const row = rows?.[y] || [];
      for (let i = 0; i < row.length; i += 2) {
        const x = Math.max(row[i], Math.min(cx, (row[i + 1] ?? 1790) - 1));
        if (
          Math.hypot(x - cx, y - cy) <= 45 &&
          valid(x, y) &&
          [0.25, 0.5, 0.75].every((f) =>
            valid(cx + (x - cx) * f, cy + (y - cy) * f),
          )
        )
          adjacent = true;
      }
    }
    if (!adjacent) throw Error("Choose land within 45 px of your territory.");
  }
  let seed,
    best = Infinity;
  for (let y = cy - 220; y <= cy + 220; y += 4) {
    for (let x = cx - 220; x <= cx + 220; x += 4) {
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d >= best || !valid(x, y)) continue;
      const candidate = ownerAt(x, y, ownership);
      if (candidate === ship.realm) continue;
      if (needsEnemy && (candidate === null || !warFor(candidate))) continue;
      seed = [x, y];
      best = d;
    }
  }
  if (!seed)
    throw Error(
      needsEnemy
        ? "Land already claimed. No active enemy territory within 220 px."
        : "No new land within 220 px of this ship.",
    );
  let enemy = ownerAt(...seed, ownership);
  if (enemy !== null && !warFor(enemy))
    throw Error(
      "Declare war on " +
        realmName(enemy, entries) +
        " before occupying this coast.",
    );
  const queue = [seed],
    seen = new Set(),
    points = [];
  for (let i = 0; i < queue.length && points.length < budget; i++) {
    const [x, y] = queue[i];
    const key = x + "," + y;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!valid(x, y)) continue;
    const owner = ownerAt(x, y, ownership);
    if (owner !== null && owner !== ship.realm && owner !== enemy) continue;
    if (owner !== ship.realm) {
      const point = [x, y, 20, 0];
      const { opponents } = landingFootprint(
        { realm: ship.realm, points: [point] },
        ownership,
        surface,
      );
      if (
        enemy === null &&
        opponents.size === 1 &&
        warFor([...opponents][0]) &&
        !points.length
      )
        enemy = [...opponents][0];
      if (enemy !== null && [...opponents].some((id) => id !== enemy)) continue;
      points.push(point);
    }
    for (const [dx, dy] of [
      [20, 0],
      [-20, 0],
      [0, 20],
      [0, -20],
    ]) {
      if ([0.25, 0.5, 0.75].every((f) => valid(x + dx * f, y + dy * f)))
        queue.push([x + dx, y + dy]);
    }
  }
  if (!points.length) throw Error("No reachable landing on this coast.");

  return {
    points,
    enemy,
    warId: enemy === null ? null : warFor(enemy).id,
    ...(enemy === null
      ? { defenders: 0 }
      : localDefense(
          enemy,
          seed,
          entries,
          realmStats(enemy, entries, now).army,
        )),
    ...(ship.land ? { origin: ship.end } : {}),
  };
}

export function setFront(entry, front, troops, note) {
  const clean = {
    ...entry,
    lore: entry.lore.replace(/^Advance: .*$/gm, "").trim(),
  };
  return landedCrew(
    clean,
    troops,
    note + (front ? "\nAdvance: " + JSON.stringify(front) : ""),
  );
}

export function readFront(ship) {
  const f = activeOrder(ship.entry);
  if (!f) return null;
  try {
    if (
      !Number.isSafeInteger(f.start) ||
      !Number.isSafeInteger(f.defenders) ||
      f.defenders < 0 ||
      !Array.isArray(f.points) ||
      !f.points.length ||
      f.points.length > 200 ||
      !f.points.every(
        (p) =>
          Array.isArray(p) &&
          p.length === 4 &&
          p.every(Number.isSafeInteger) &&
          p[0] >= 0 &&
          p[0] < 1790 &&
          p[1] >= 0 &&
          p[1] < 1342 &&
          p[2] === 20 &&
          p[3] === 0 &&
          Math.hypot(p[0] - ship.end[0], p[1] - ship.end[1]) <= 421,
      )
    )
      return null;
    return f;
  } catch {
    return null;
  }
}

export function landOrders(entries) {
  const result = [];
  for (const entry of entries) {
    if (entry.type !== "lore" || !entry.name?.startsWith(LAND_PREFIX)) continue;
    const f = activeOrder(entry);
    if (
      !Array.isArray(f?.origin) ||
      f.origin.length !== 2 ||
      !f.origin.every(Number.isSafeInteger)
    )
      continue;
    const troops = Number(entry.lore.match(/^Troops: (\d+)/m)?.[1]);
    const order = {
      entry,
      id: entry.id,
      realm: entry.realm,
      land: true,
      arrived: true,
      end: f.origin,
      target: f.enemy,
      troops,
    };
    if (Number.isSafeInteger(troops) && troops > 0 && readFront(order))
      result.push(order);
  }
  return result;
}
