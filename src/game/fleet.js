// Shared real-time ship voyages & shipping-lane expressway speed buffs.
// Ships may only depart from a built port and can sail to any port or unexplored territory.
// Positions are derived deterministically from UTC timestamps, so everyone sees the same ship live.

import { routePoints, terrainAt } from "../map/terrain.js";

const GRID = 20;
const GW = Math.ceil(1790 / GRID);
const GH = Math.ceil(1342 / GRID);
const waterGrids = new WeakMap();

function getWaterGrid(surface) {
  let grid = waterGrids.get(surface);
  if (grid) return grid;
  grid = new Uint8Array(GW * GH);
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      const cx = gx * GRID + GRID / 2;
      const cy = gy * GRID + GRID / 2;
      const off = GRID * 0.35;
      // Treat a cell as water only if its center and inner corners are clear of land.
      const clear =
        terrainAt(cx, cy, surface) !== "land" &&
        terrainAt(cx - off, cy - off, surface) !== "land" &&
        terrainAt(cx + off, cy - off, surface) !== "land" &&
        terrainAt(cx - off, cy + off, surface) !== "land" &&
        terrainAt(cx + off, cy + off, surface) !== "land";
      grid[gy * GW + gx] = clear ? 1 : 0;
    }
  }
  waterGrids.set(surface, grid);
  return grid;
}

function nearestWaterCell(grid, gx, gy) {
  const clamp = (v, max) => Math.max(0, Math.min(max, v));
  gx = clamp(gx, GW - 1);
  gy = clamp(gy, GH - 1);
  if (grid[gy * GW + gx]) return [gx, gy];
  for (let r = 1; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = gx + dx,
          ny = gy + dy;
        if (nx >= 0 && nx < GW && ny >= 0 && ny < GH && grid[ny * GW + nx])
          return [nx, ny];
      }
    }
  }
  return [gx, gy];
}

// Fast 8-directional grid A* over the merged land/water mask so ships sail around
// both original continents AND player-drawn islands.
const pathsBySurface = new WeakMap();
export function findWaterPath(start, end, surface) {
  if (!surface) return [start, end];
  let paths = pathsBySurface.get(surface);
  if (!paths) pathsBySurface.set(surface, (paths = new Map()));
  const key = start.join(",") + ":" + end.join(",");
  if (!paths.has(key)) {
    if (paths.size >= 256) paths.delete(paths.keys().next().value);
    paths.set(key, traceWaterPath(start, end, surface));
  }
  return paths.get(key);
}

function traceWaterPath(start, end, surface) {
  if (!surface) return [start, end];
  const grid = getWaterGrid(surface);
  const [sx, sy] = nearestWaterCell(
    grid,
    Math.floor(start[0] / GRID),
    Math.floor(start[1] / GRID),
  );
  const [ex, ey] = nearestWaterCell(
    grid,
    Math.floor(end[0] / GRID),
    Math.floor(end[1] / GRID),
  );
  const total = GW * GH;
  const gScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const sIdx = sy * GW + sx,
    eIdx = ey * GW + ex;
  gScore[sIdx] = 0;
  const open = [[sIdx, Math.hypot(ex - sx, ey - sy)]];
  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [-1, -1, 1.414],
  ];
  while (open.length) {
    let bestPos = 0;
    for (let i = 1; i < open.length; i++)
      if (open[i][1] < open[bestPos][1]) bestPos = i;
    const [[cur]] = open.splice(bestPos, 1);
    if (cur === eIdx) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % GW,
      cy = Math.floor(cur / GW);
    for (const [dx, dy, cost] of dirs) {
      const nx = cx + dx,
        ny = cy + dy;
      if (nx < 0 || nx >= GW || ny < 0 || ny >= GH) continue;
      const nIdx = ny * GW + nx;
      if (closed[nIdx] || (!grid[nIdx] && nIdx !== eIdx)) continue;
      // Prevent diagonal steps from cutting corners across land/peninsulas.
      if (dx !== 0 && dy !== 0 && (!grid[cy * GW + nx] || !grid[ny * GW + cx]))
        continue;
      const tentative = gScore[cur] + cost;
      if (tentative < gScore[nIdx]) {
        gScore[nIdx] = tentative;
        cameFrom[nIdx] = cur;
        open.push([nIdx, tentative + Math.hypot(ex - nx, ey - ny)]);
      }
    }
  }
  if (cameFrom[eIdx] === -1 && sIdx !== eIdx) return [start, end];
  const raw = [];
  let cur = eIdx;
  while (cur !== -1) {
    raw.push([
      (cur % GW) * GRID + GRID / 2,
      Math.floor(cur / GW) * GRID + GRID / 2,
    ]);
    cur = cameFrom[cur];
  }
  raw.reverse();
  raw[0] = start;
  raw[raw.length - 1] = end;
  // Thin consecutive collinear points for crisp SVG trails.
  const pts = [raw[0]];
  for (let i = 1; i < raw.length - 1; i++) {
    const a = pts.at(-1),
      b = raw[i],
      c = raw[i + 1];
    if (
      Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) >
      GRID
    )
      pts.push(b);
  }
  pts.push(raw.at(-1));
  return pts;
}

export const SHIP_PREFIX = "⛵ SHIP: ";
export const BASE_SPEED_PX_PER_MIN = 80; // Open sea / unexplored water
export const BASE_SPEED_PX_PER_HOUR = BASE_SPEED_PX_PER_MIN * 60;
export const EXPRESSWAY_MULTIPLIER = 2; // 2x speed buff on shipping lanes
export const EXPRESSWAY_SPEED_PX_PER_MIN =
  BASE_SPEED_PX_PER_MIN * EXPRESSWAY_MULTIPLIER;
export const EXPRESSWAY_SPEED_PX_PER_HOUR =
  BASE_SPEED_PX_PER_HOUR * EXPRESSWAY_MULTIPLIER;

export function polylineLength(pts) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  return total;
}

export function pointAlong(pts, frac) {
  if (!pts.length) return [0, 0];
  if (pts.length === 1 || frac <= 0) return pts[0];
  if (frac >= 1) return pts.at(-1);
  const total = polylineLength(pts);
  if (!(total > 0)) return pts[0];
  let target = total * frac;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (target <= seg) {
      const t = seg ? target / seg : 0;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    target -= seg;
  }
  return pts.at(-1);
}

export function findExpressway(start, end, entries = []) {
  const lanes = entries.filter(
    (e) =>
      e.type === "shipping" && Array.isArray(e.points) && e.points.length >= 2,
  );
  const directMs =
    (Math.max(1, Math.hypot(end[0] - start[0], end[1] - start[1])) /
      BASE_SPEED_PX_PER_HOUR) *
    3600 *
    1000;
  let best = null;
  for (const lane of lanes) {
    const a = lane.points[0],
      b = lane.points.at(-1);
    const nearStart = Math.hypot(a[0] - start[0], a[1] - start[1]) <= 95;
    const nearEnd = Math.hypot(b[0] - start[0], b[1] - start[1]) <= 95;
    if (!nearStart && !nearEnd) continue;
    const raw = routePoints(lane.points, lane.curved);
    const ordered = nearStart ? raw : raw.slice().reverse();
    // Find the point along the lane closest to the destination.
    let bestIdx = 0,
      bestDist = Infinity;
    for (let i = 1; i < ordered.length; i++) {
      const d = Math.hypot(ordered[i][0] - end[0], ordered[i][1] - end[1]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx === 0) continue;
    const laneLeg = ordered.slice(0, bestIdx + 1);
    const laneLen = polylineLength(laneLeg);
    if (laneLen < 20) continue;
    const divertLen = bestDist;
    const durationMs =
      (laneLen / EXPRESSWAY_SPEED_PX_PER_HOUR +
        divertLen / BASE_SPEED_PX_PER_HOUR) *
      3600 *
      1000;
    // Prefer a lane that beats (or matches within 15% of) a direct open-sea run.
    if (
      durationMs <= directMs * 1.15 &&
      (!best || durationMs < best.durationMs)
    ) {
      const path = divertLen > 5 ? [...laneLeg, end] : laneLeg;
      best = {
        lane,
        path,
        laneLen,
        divertLen,
        durationMs: Math.max(60 * 1000, Math.round(durationMs)),
        partial: divertLen > 95,
      };
    }
  }
  return best;
}

export function computeVoyage(start, end, entries = [], surface = null) {
  const expressway = findExpressway(start, end, entries);
  const path = expressway
    ? expressway.divertLen > 5 && surface
      ? [
          ...expressway.path.slice(0, -1),
          ...findWaterPath(expressway.path.at(-2) || start, end, surface).slice(
            1,
          ),
        ]
      : expressway.path
    : findWaterPath(start, end, surface);
  const distance = Math.max(1, polylineLength(path));
  const durationMs = expressway
    ? expressway.durationMs
    : Math.max(
        60 * 1000,
        Math.round((distance / BASE_SPEED_PX_PER_HOUR) * 3600 * 1000),
      );
  const speed = expressway
    ? EXPRESSWAY_SPEED_PX_PER_HOUR
    : BASE_SPEED_PX_PER_HOUR;
  return {
    path,
    distance: Math.round(distance),
    speed,
    expressway: !!expressway,
    partial: !!expressway?.partial,
    laneId: expressway?.lane.id || "",
    durationMs,
  };
}

export function parseShips(entries = [], now = Date.now(), surface = null) {
  const ships = [];
  for (const e of entries) {
    if (e.type !== "lore" || typeof e.name !== "string") continue;
    if (!e.name.startsWith(SHIP_PREFIX)) continue;
    const body = typeof e.lore === "string" ? e.lore : "";
    const routeMatch = body.match(
      /Route: (-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?) -> (-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    );
    if (!routeMatch) continue;
    const start = [Number(routeMatch[1]), Number(routeMatch[2])];
    const end = [Number(routeMatch[3]), Number(routeMatch[4])];
    const laneMatch = body.match(/Lane: ([^\n]+)/);
    const expressMatch = body.match(/Expressway: (yes|no)/);
    const durMatch = body.match(/DurationMs: (\d+)/);
    const distMatch = body.match(/Distance: (\d+)/);
    const portMatch = body.match(/Origin port: ([^\n]+)/);
    let lane =
      laneMatch && laneMatch[1].trim()
        ? entries.find((l) => l.id === laneMatch[1].trim())
        : null;
    if (!lane) {
      const auto = findExpressway(start, end, entries);
      if (auto) lane = auto.lane;
    }
    const expressway = expressMatch
      ? expressMatch[1] === "yes" || !!lane
      : !!lane;
    let path;
    if (lane && lane.points?.length >= 2) {
      const raw = routePoints(lane.points, lane.curved);
      const fwd =
        Math.hypot(
          lane.points[0][0] - start[0],
          lane.points[0][1] - start[1],
        ) <=
        Math.hypot(
          lane.points.at(-1)[0] - start[0],
          lane.points.at(-1)[1] - start[1],
        );
      const ordered = fwd ? raw : raw.slice().reverse();
      let bestIdx = ordered.length - 1,
        bestDist = Infinity;
      for (let i = 1; i < ordered.length; i++) {
        const d = Math.hypot(ordered[i][0] - end[0], ordered[i][1] - end[1]);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const laneLeg = ordered.slice(0, bestIdx + 1);
      path =
        bestDist > 5
          ? [
              ...laneLeg,
              ...(surface
                ? findWaterPath(laneLeg.at(-1), end, surface).slice(1)
                : [end]),
            ]
          : laneLeg;
    } else path = findWaterPath(start, end, surface);
    const distance = distMatch
      ? Number(distMatch[1])
      : Math.round(polylineLength(path));
    const durationMs = durMatch
      ? Number(durMatch[1])
      : Math.round(
          (distance /
            (expressway
              ? EXPRESSWAY_SPEED_PX_PER_HOUR
              : BASE_SPEED_PX_PER_HOUR)) *
            3600 *
            1000,
        );
    const startedMs =
      Number(body.match(/^Departure: (\d+)/m)?.[1]) ||
      new Date(e.updated).getTime() ||
      now;
    const elapsedMs = Math.max(0, now - startedMs);
    const landed = /^(?:Landed|Occupied): yes/m.test(body);
    const progress =
      !landed && durationMs > 0 ? Math.min(1, elapsedMs / durationMs) : 1;
    const position = pointAlong(path, progress);
    const remainingMs = landed ? 0 : Math.max(0, durationMs - elapsedMs);
    const occupied = /Occupied: yes/.test(body);
    const troopsMatch = body.match(/Troops:\s*(\d+)/);
    const troops = troopsMatch ? Number(troopsMatch[1]) : 0;
    ships.push({
      id: e.id,
      name: e.name.slice(SHIP_PREFIX.length),
      realm: e.realm,
      originPortId: portMatch ? portMatch[1].trim() : "",
      start,
      end,
      path,
      distance,
      durationMs,
      remainingMs,
      progress,
      position,
      arrived: progress >= 1,
      occupied,
      campaign: /^Campaign landing:/m.test(body),
      expressway,
      troops,
      entry: e,
    });
  }
  return ships.sort((a, b) => Number(a.arrived) - Number(b.arrived));
}

export function ambientTradeShips(entries = [], now = Date.now()) {
  const ships = [];
  for (const lane of entries) {
    if (
      lane.type !== "shipping" ||
      !Array.isArray(lane.points) ||
      lane.points.length < 2
    )
      continue;
    const path = routePoints(lane.points, lane.curved);
    const distance = Math.max(1, polylineLength(path));
    const oneWayMs = Math.max(
      60 * 1000,
      (distance / EXPRESSWAY_SPEED_PX_PER_HOUR) * 3600 * 1000,
    );
    // Deterministic phase offset per lane so ships don't all depart in lockstep.
    let seed = 0;
    const idStr = String(lane.id || "");
    for (let i = 0; i < idStr.length; i++)
      seed = (seed * 31 + idStr.charCodeAt(i)) >>> 0;
    const cycleMs = oneWayMs * 2;
    const phase = (now + (seed % Math.max(1, Math.round(cycleMs)))) % cycleMs;
    const frac = phase <= oneWayMs ? phase / oneWayMs : 2 - phase / oneWayMs;
    ships.push({
      id: "trade-" + lane.id,
      laneId: lane.id,
      name: (lane.name || "Trade route") + " merchant",
      realm: lane.realm,
      position: pointAlong(path, frac),
      expressway: true,
      ambient: true,
    });
  }
  return ships;
}

export const BATTLE_RADIUS = 160;
export const RAID_COOLDOWN_MS = 10 * 60 * 1000;

export function navalBattle(a, b, atWar) {
  if (
    !a ||
    !b ||
    a.realm === b.realm ||
    !atWar(a.realm, b.realm) ||
    Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1]) >
      BATTLE_RADIUS
  )
    throw Error("These ships must be within 160 px and their realms at war.");
  if (a.troops === b.troops) return null;
  const [winner, loser] = a.troops > b.troops ? [a, b] : [b, a];
  const result =
    winner.name +
    " (" +
    winner.troops +
    " men) defeated " +
    loser.name +
    " (" +
    loser.troops +
    " men).";
  // Replace only the defeated voyage, preserving its realm, history and version.
  const report = {
    ...loser.entry,
    name: ("⚓ Naval battle · " + loser.name).slice(0, 120),
    lore:
      result +
      "\nWinner: realm #" +
      winner.realm +
      " · Defeated: realm #" +
      loser.realm +
      "\n\nVoyage log\n" +
      loser.entry.lore,
  };
  return { winner, loser, result, report };
}

export function nearbyEnemyShips(
  warship,
  entries = [],
  now = Date.now(),
  isAtWarFn = () => false,
  radius = BATTLE_RADIUS,
  surface = null,
  allLaunched = parseShips(entries, now, surface),
  allTraders = ambientTradeShips(entries, now),
) {
  if (!warship?.position) return { launched: [], traders: [] };
  const [wx, wy] = warship.position;

  const launched = allLaunched
    .filter(
      (s) =>
        s.id !== warship.id &&
        s.realm !== warship.realm &&
        isAtWarFn(warship.realm, s.realm),
    )
    .map((s) => ({
      ...s,
      distancePx: Math.hypot(s.position[0] - wx, s.position[1] - wy),
    }))
    .filter((s) => s.distancePx <= radius)
    .sort((a, b) => a.distancePx - b.distancePx);

  // Skip shipping lanes already raided by this realm within the cooldown window.
  const recentRaids = new Set();
  for (const e of entries) {
    if (
      e.realm !== warship.realm ||
      e.type !== "lore" ||
      !e.name?.startsWith(SHIP_PREFIX)
    )
      continue;
    for (const m of (e.lore || "").matchAll(/Raided:\s*([^\s@]+)@(\d+)/g)) {
      if (now - Number(m[2]) < RAID_COOLDOWN_MS) recentRaids.add(m[1]);
    }
  }
  const traders = allTraders
    .filter(
      (t) =>
        t.realm !== warship.realm &&
        !recentRaids.has(t.laneId) &&
        isAtWarFn(warship.realm, t.realm),
    )
    .map((t) => ({
      ...t,
      distancePx: Math.round(
        Math.hypot(t.position[0] - wx, t.position[1] - wy),
      ),
    }))
    .filter((t) => t.distancePx <= radius)
    .sort((a, b) => a.distancePx - b.distancePx);

  return { launched, traders };
}

export function tradeStats(realmId, entries = [], now = Date.now()) {
  let lanes = 0,
    xp = 0,
    raids = 0;
  for (const e of entries) {
    if (e.realm !== realmId) continue;
    if (e.type === "shipping") {
      lanes++;
      const ageMins = Math.max(
        0,
        (now - (new Date(e.updated).getTime() || now)) / 60000,
      );
      xp += Math.round(ageMins * 1);
    } else if (e.type === "lore" && e.name?.startsWith(SHIP_PREFIX)) {
      raids += [...(e.lore || "").matchAll(/Raided:\s*[^\s@]+@\d+/g)].length;
    }
  }
  const arrivedVoyages = parseShips(entries, now).filter(
    (s) => s.realm === realmId && s.arrived,
  ).length;
  xp += arrivedVoyages * 25 + raids * 15;
  const xpPerMin = lanes;
  const xpPerHour = xpPerMin * 60;
  const level = 1 + Math.floor(xp / 100);
  return { lanes, arrivedVoyages, raids, xp, xpPerMin, xpPerHour, level };
}

export function shipIcon(expressway = false, ambient = false, warship = false) {
  return (
    '<svg viewBox="0 0 28 28" aria-hidden="true">' +
    (warship
      ? '<circle cx="14" cy="14" r="13" fill="#5e1410dd" stroke="#ff5247" stroke-width="2.1"/>'
      : ambient
        ? '<circle cx="14" cy="14" r="11.5" fill="#184a45cc" stroke="#ebce93" stroke-width="1.3"/>'
        : expressway
          ? '<circle cx="14" cy="14" r="13" fill="#0f3c42cc" stroke="#7ef6ff" stroke-width="1.8"/>'
          : '<circle cx="14" cy="14" r="13" fill="#1f2c33cc" stroke="#f0d9a3" stroke-width="1.5"/>') +
    '<path fill="#f7eed3" stroke="#362719" stroke-width="1" d="M14 5L21 17H14Z"/>' +
    '<path fill="#e3cfa0" stroke="#362719" stroke-width="1" d="M13 8L7 17H13Z"/>' +
    '<path fill="#7a4c28" stroke="#2c1d12" stroke-width="1" d="M5 18H23L20 22H8Z"/>' +
    "</svg>"
  );
}

// Updating a ship changes the database timestamp. A landed ship must stay at its destination.
export function landedCrew(entry, troops, note) {
  if (!Number.isSafeInteger(troops) || troops < 0) throw Error("Invalid crew.");
  const body = entry.lore.replace(/^Troops:[ \t]*\d+.*$/gm, "").trim();
  const landed = /^Landed: yes/m.test(body) ? "" : "\nLanded: yes";
  return {
    ...entry,
    lore: "Troops: " + troops + "\n" + body + landed + "\n" + note,
  };
}
