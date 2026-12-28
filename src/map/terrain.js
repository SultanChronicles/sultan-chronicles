import { width, height } from "./terrain-mask.js";

import { base, isBrush, brushError } from "./geography.js";
function contains(rows, x, y) {
  const edges = rows[Math.floor(y)];
  let i = 0;
  while (i < edges.length && x >= edges[i]) i++;
  return i % 2 === 1;
}

export function terrainAt(x, y, { landRows, coastRows } = base) {
  if (!(x >= 0 && x < width && y >= 0 && y < height)) return undefined;
  if (contains(coastRows, x, y)) return "coast";
  return contains(landRows, x, y) ? "land" : "water";
}

export function placementError(
  type,
  points,
  partial = false,
  surface = base,
  curved = false,
) {
  const { landRows, coastRows } = surface;
  if (isBrush(type)) {
    const error = brushError(points);
    if (error) return error;
    if (
      type !== "land" &&
      type !== "region" &&
      points.some(([x, y]) => !contains(landRows, x, y))
    )
      return "Paint on land. Create and save an island first.";
    return "";
  }
  if (!Array.isArray(points)) return "Invalid points.";
  if (["hero", "lore"].includes(type))
    return points.length ? "This entry has no map location." : "";
  if (type === "realm") {
    if (!points.length) return "";
    if (points.length !== 1) return "Choose one map location.";
    const p = points[0];
    return Array.isArray(p) &&
      p.length === 2 &&
      p.every(Number.isFinite) &&
      terrainAt(...p, surface)
      ? ""
      : "Choose a location inside the map.";
  }
  const route = type === "road" || type === "shipping";
  if (!route && !["city", "stronghold", "port"].includes(type))
    return "Unknown entry type.";
  if (!points.length && partial) return "";
  if (!route && points.length !== 1) return "Choose one map location.";
  if (route && !partial && points.length < 2)
    return "Choose at least two route points.";
  for (const p of points) {
    if (
      !Array.isArray(p) ||
      p.length !== 2 ||
      !p.every(Number.isFinite) ||
      !terrainAt(...p, surface)
    )
      return "Choose a location inside the map.";
  }

  const start = terrainAt(...points[0], surface);
  if (type === "port")
    return start === "coast" ? "" : "Place ports on the shoreline.";
  if (!route)
    return start === "land" ? "" : "Place cities and strongholds on land.";

  const road = type === "road";
  const error = road
    ? "Roads must stay on land."
    : "Shipping routes must stay on water.";
  if (points.length === 1)
    return start === "coast" || start === (road ? "land" : "water")
      ? ""
      : error;

  if (curved) {
    if (
      points.some(
        ([x, y], i) => i && points[i - 1][0] === x && points[i - 1][1] === y,
      )
    )
      return "Choose a different location for the next point.";
    points = routePoints(points, true);
    if (points.some((p) => !terrainAt(...p, surface)))
      return "The curve leaves the map. Add a turn closer to the edge.";
  }
  // Sample at half-pixel intervals. A port can sit on either side of the
  // shoreline, so allow the coast band at the two ends of the whole route.
  let traveled = 0,
    lastValid = 0,
    reached = false,
    ending = false;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1];
    const dx = points[i][0] - x,
      dy = points[i][1] - y;
    const length = Math.hypot(dx, dy);
    if (!length) return "Choose a different location for the next point.";
    const steps = Math.ceil(length * 2);
    for (let j = 0; j <= steps; j++) {
      const a = x + dx * (j / steps),
        b = y + dy * (j / steps);
      const distance = traveled + length * (j / steps);
      if (contains(landRows, a, b) === road) {
        if (ending) return error;
        reached = true;
        lastValid = distance;
      } else {
        if (!contains(coastRows, a, b) || distance - lastValid > 10)
          return error;
        ending = reached;
      }
    }
    traveled += length;
  }
  return reached ? "" : error;
}

// Interpolating cubic spline. Limit handles by the shorter neighboring
// segment so a short turn after a long stretch can't produce a large loop.
// Render and validate the same flattened centerline.
export function routePoints(points, curved) {
  if (!curved || points.length < 3) return points;
  const result = [points[0]];
  const midpoint = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const tangents = points.map((p, i) => {
    const a = points[i - 1] || p,
      b = points[i + 1] || p;
    const span = distance(a, b);
    const len = Math.min(distance(a, p) || span, distance(p, b) || span);
    const k = span ? len / (3 * span) : 0;
    return [(b[0] - a[0]) * k, (b[1] - a[1]) * k];
  });
  function flatten(a, b, c, d) {
    // Second differences bound the deviation from the straight chord.
    const ab = midpoint(a, b),
      bc = midpoint(b, c),
      cd = midpoint(c, d);
    if (
      distance(midpoint(a, c), b) < 0.12 &&
      distance(midpoint(b, d), c) < 0.12
    ) {
      result.push(d);
      return;
    }
    const left = midpoint(ab, bc),
      right = midpoint(bc, cd),
      center = midpoint(left, right);
    flatten(a, ab, left, center);
    flatten(center, right, cd, d);
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      d = points[i];
    flatten(
      a,
      a.map((n, j) => n + tangents[i - 1][j]),
      d.map((n, j) => n - tangents[i][j]),
      d,
    );
  }
  return result;
}
