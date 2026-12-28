import { width as W, height as H } from "./terrain-mask.js";
export function hash(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, step) {
  const a = Math.floor(x / step),
    b = Math.floor(y / step);
  let u = x / step - a,
    v = y / step - b;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const line = (j) => hash(a, j) * (1 - u) + hash(a + 1, j) * u;
  return line(b) * (1 - v) + line(b + 1) * v - 0.5;
}
// World-space displacement keeps bays fixed while strokes overlap or zoom changes.

// Sorted transition pairs encode horizontal runs. Combine only the rows
// touched by a dab. An odd final transition continues to the right edge.
export function union(a, b) {
  if (!a.length) return b;
  if (!b.length) return a;
  const row = [];
  let i = 0,
    j = 0,
    inside = false;
  while (i < a.length || j < b.length) {
    const x = Math.min(a[i] ?? W, b[j] ?? W);
    if (a[i] === x) i++;
    if (b[j] === x) j++;
    const next = !!((i | j) & 1);
    if (next !== inside) row.push(x);
    inside = next;
  }
  return row;
}
export function subtract(a, b) {
  if (!a.length || !b.length) return a;
  const row = [];
  let i = 0,
    j = 0,
    inside = false;
  while (i < a.length || j < b.length) {
    const x = Math.min(a[i] ?? W, b[j] ?? W);
    if (a[i] === x) i++;
    if (b[j] === x) j++;
    const next = !!((i & 1) && !(j & 1));
    if (next !== inside) row.push(x);
    inside = next;
  }
  return row;
}
const empty = Array(H).fill([]);
const cache = new WeakMap();
function append(rows, [x, y, r]) {
  const amp = Math.min(1, r / 33),
    margin = Math.ceil(amp * 14),
    outer = (r + margin) ** 2,
    inner = (r - margin) ** 2;
  for (
    let j = Math.max(0, y - r - margin);
    j <= Math.min(H - 1, y + r + margin);
    j++
  ) {
    const dy = (j - y) ** 2,
      span = Math.floor(Math.sqrt(outer - dy));
    const run = [];
    let inside = false;
    for (let i = Math.max(0, x - span); i <= Math.min(W - 1, x + span); i++) {
      const d = (i - x) ** 2 + dy;
      const fill =
        d < inner ||
        d <=
          (r +
            amp *
              (noise(i, j, 29) * 14 +
                noise(i, j, 12) * 8 +
                noise(i, j, 5) * 4 +
                noise(i, j, 2) * 1.6)) **
            2;
      if (fill !== inside) run.push(i);
      inside = fill;
    }
    if (inside && x + span + 1 < W) run.push(x + span + 1);
    if (run.length) rows[j] = union(rows[j], run);
  }
}
// A pointer gesture is append-only. Edits and undo replace the array.
export function brushRows(points) {
  let saved = cache.get(points);
  if (!saved) {
    saved = { rows: empty.slice(), length: 0 };
    cache.set(points, saved);
  }
  while (saved.length < points.length)
    append(saved.rows, points[saved.length++]);
  return saved.rows;
}
export function joinStroke(points, stroke) {
  const combined = points.concat(stroke);
  if (points.length) {
    const previous = brushRows(points),
      added = brushRows(stroke);
    cache.set(combined, {
      length: combined.length,
      rows: previous.map((row, i) => union(row, added[i])),
    });
  } else
    cache.set(combined, { length: combined.length, rows: brushRows(stroke) });
  return combined;
}
// Walk the exposed edges of a run-length mask, joining pixels into closed
// coastline rings. Quadratic corners remove the one-pixel staircase.
export function outline(rows) {
  const stride = W + 1,
    edges = new Map();
  function edge(a, b) {
    const next = edges.get(a);
    if (next) next.push(b);
    else edges.set(a, [b]);
  }
  let prev = [];
  for (let y = 0; y <= H; y++) {
    const row = rows[y] || [],
      start = y * stride;
    for (let j = 0; j < row.length; j += 2) {
      const a = start + row[j],
        b = start + (row[j + 1] ?? W);
      edge(a + stride, a);
      edge(b, b + stride);
    }
    let i = 0,
      j = 0,
      x = 0;
    while (x < W) {
      const end = Math.min(row[i] ?? W, prev[j] ?? W);
      if ((i & 1) !== (j & 1) && x < end) {
        if (i & 1) edge(start + x, start + end);
        else edge(start + end, start + x);
      }
      if (row[i] === end) i++;
      if (prev[j] === end) j++;
      x = end;
    }
    prev = row;
  }
  const mid = (a, b) =>
    ((a % stride) + (b % stride)) / 2 +
    " " +
    (Math.floor(a / stride) + Math.floor(b / stride)) / 2;
  let d = "";
  for (const first of edges.keys()) {
    let p = first;
    const path = [];
    do {
      const values = edges.get(p);
      path.push(p);
      const next = values.pop();
      if (!values.length) edges.delete(p);
      p = next;
    } while (p !== first);
    if (path.length < 4) continue;
    const knots = path.filter(
      (q, i) =>
        i === 0 ||
        i % 3 === 0 ||
        Math.abs(q - path[(i + 1) % path.length]) % stride > 2 ||
        Math.abs(q - path[(i + path.length - 1) % path.length]) % stride > 2,
    );
    if (knots.length < 3) continue;
    d += "M" + mid(knots.at(-1), first);
    knots.forEach((a, k) => {
      d +=
        "Q" +
        (a % stride) +
        " " +
        Math.floor(a / stride) +
        " " +
        mid(a, knots[(k + 1) % knots.length]);
    });
    d += "Z";
  }
  return d;
}
