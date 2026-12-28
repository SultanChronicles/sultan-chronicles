import { brushRows, union } from "./relief.js";
import { width, height, landRows, coastRows } from "./terrain-mask.js";
export const brushes = {
  land: "New land",
  region: "Region",
  mountain: "Mountains",
  hill: "Hills",
  pine: "Pine forest",
  oak: "Oak woods",
  jungle: "Rainforest",
  autumn: "Autumn woods",
  meadow: "Grassland",
  desert: "Desert",
  snow: "Snowfield",
  marsh: "Wetland",
};
export const isBrush = (t) => Object.hasOwn(brushes, t);
export function brushError(points) {
  if (!Array.isArray(points) || !points.length)
    return "Paint at least one stroke first.";
  if (points.length > 1500) return "Save this layer before painting more.";
  let last = -1;
  for (const p of points) {
    if (
      !Array.isArray(p) ||
      (p.length !== 4 && !(p.length === 5 && p[4] === 1)) ||
      !p.every(Number.isSafeInteger)
    )
      return "Invalid brush point.";
    const [x, y, r, s] = p;
    if (
      x < 0 ||
      y < 0 ||
      x >= width ||
      y >= height ||
      r < 8 ||
      r > 100 ||
      s < last ||
      s > last + 1
    )
      return "Invalid brush position or size.";
    last = s;
  }
  return "";
}
export function rowsPath(rows) {
  return rows
    .map((row, y) => {
      let d = "";
      for (let i = 0; i < row.length; i += 2)
        d +=
          "M" +
          row[i] +
          " " +
          y +
          "H" +
          (row[i + 1] ?? width) +
          "v1H" +
          row[i] +
          "Z";
      return d;
    })
    .join("");
}
export const base = { landRows, coastRows };

let lastLayers = [],
  lastSurface = base;
export function geography(entries) {
  const layers = entries
    .filter((e) => e.type === "land" && e.points.length)
    .map((e) => e.points);
  if (!layers.length) return base;
  if (
    layers.length === lastLayers.length &&
    layers.every((p, i) => p === lastLayers[i])
  )
    return lastSurface;
  const rows = landRows.slice();
  for (const layer of layers) {
    brushRows(layer).forEach((run, y) => {
      if (run.length) rows[y] = union(rows[y], run);
    });
  }
  // Expand the vertical edges and differences between adjacent rows by
  // six pixels, identical to the original pixel-by-pixel coast scan.
  const coast = Array.from({ length: height }, () => []);
  for (let y = 0; y < height; y++) {
    const row = rows[y],
      prev = rows[y - 1] || row;
    let band = [];
    function mark(a, b) {
      const start = Math.max(0, a - 6),
        end = b + 6;
      band = union(band, end >= width ? [start] : [start, end]);
    }
    for (const x of row) if (x) mark(x, x);
    let i = 0,
      j = 0,
      x = 0;
    while (x < width) {
      const end = Math.min(row[i] ?? width, prev[j] ?? width);
      if (x < end && (i ^ j) & 1) mark(x, end);
      if (row[i] === end) i++;
      if (prev[j] === end) j++;
      x = end;
    }
    for (let k = Math.max(0, y - 6); k <= Math.min(height - 1, y + 6); k++)
      coast[k] = union(coast[k], band);
  }
  lastLayers = layers;
  lastSurface = { landRows: rows, coastRows: coast };
  return lastSurface;
}
