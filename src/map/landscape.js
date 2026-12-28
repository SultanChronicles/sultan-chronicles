import { outline, brushRows, hash } from "./relief.js";
import { mountain, tree } from "./summits.js";
import { tiles, defaults } from "./materials.js";
import { base, isBrush } from "./geography.js";
import { REGION_COLORS, realmColorIndex } from "../game/realms.js";
import { buildOwnership } from "../game/era.js";
const palette = {
  land: "#a59a51",
  mountain: "#8b7957",
  hill: "#868746",
  pine: "#305541",
  oak: "#597037",
  autumn: "#b65c2c",
  jungle: "#1e6044",
  meadow: "#a9b951",
  snow: "#f1f5ec",
  desert: "#e3ae58",
  marsh: "#578c83",
  region: "#9c3945",
};
const realmColors = REGION_COLORS;
const trees = ["oak", "pine", "jungle", "autumn"];
function symbol(t) {
  const c = palette[t];
  if (t === "mountain") return mountain(3);
  if (t === "hill")
    return '<path d="M-21 8Q-7-14 4 4Q12-7 21 9" fill="#92934e"/><path d="M-14 6Q-7-6 0 4" stroke="#e1cd84" fill="none"/>';
  if (trees.includes(t)) return tree(t, 1);
  if (t === "desert")
    return '<path d="M-20 6Q-5-8 20 3L3 0L-5 7Z" fill="#ffe09c" stroke="#98652d"/>';
  if (t === "marsh")
    return '<path d="M-17 8H14M-8 12H20M-6 7L-12-8M-3 6V-13M0 6L7-7" fill="none"/>';
  if (t === "region")
    return '<path d="M-16-10L4-17L18-3L9 15L-15 11Z" fill="#cb8173" stroke-dasharray="4 2"/>';
  if (t === "snow")
    return '<path d="M0-18V18M-16-9L16 9M-16 9L16-9" stroke="#eaf7ff" stroke-width="4"/>';
  return (
    '<path fill="' +
    c +
    '" d="M-20 8Q-21-4-11-7Q-5-19 7-10Q17-10 19 4L10 13L-7 15Z"/><path d="M-5 6L-9-3M-2 6L0-6M1 6L7-1" fill="none"/>'
  );
}
export function swatch(t) {
  return (
    '<svg viewBox="-26 -24 52 48" stroke="#443725" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true">' +
    symbol(t) +
    "</svg>"
  );
}

const paths = new WeakMap();
function footprint(points) {
  if (!paths.has(points)) paths.set(points, outline(brushRows(points)));
  return paths.get(points);
}
function stampLayer(t, points, style) {
  const forest = trees.includes(t),
    step = forest ? 13 : t === "mountain" ? 36 : 26;
  const placed = new Map();
  const add = (x, y, size, angle) => {
    const index =
      t === "mountain"
        ? style[5] || 1 + Math.floor(hash(x, y) * 9)
        : forest
          ? 1 + Math.floor(hash(x, y) * 3)
          : "";
    return (
      '<use href="#art-' +
      t +
      index +
      '" transform="translate(' +
      x +
      " " +
      y +
      ") rotate(" +
      angle +
      ") scale(" +
      size +
      ')"/>'
    );
  };
  for (const [x, y, r, , single] of points) {
    if (single) {
      placed.set("stamp" + x + "," + y, [
        x,
        y,
        (r / 24) * (style[3] / 100),
        style[4],
      ]);
      continue;
    }
    const count = Math.floor(r / step);
    for (let i = -count; i <= count; i++)
      for (let j = -count; j <= count; j++) {
        if (Math.hypot(i, j) * step > r - 5) continue;
        const a = x + i * step,
          b = y + j * step;
        const key = Math.floor(a / step) + "," + Math.floor(b / step);
        if (placed.has(key)) continue;
        const n = hash(a, b);
        placed.set(key, [
          a + Math.round((n - 0.5) * step * 0.6),
          b + Math.round((hash(b, a) - 0.5) * step * 0.65),
          ((forest ? 0.31 : t === "mountain" ? 0.92 : 0.6) *
            (0.7 + n * 0.6) *
            style[3]) /
            100,
          style[4] + n * 8 - 4,
        ]);
      }
  }
  return [...placed.values()]
    .sort((a, b) => a[1] - b[1])
    .map((p) => add(...p))
    .join("");
}
function texture(id, style) {
  const [tile, , , scale, angle] = style;
  if (!tiles[tile]) return "";
  return (
    '<pattern id="' +
    id +
    '" patternUnits="userSpaceOnUse" width="144" height="88" patternTransform="rotate(' +
    angle +
    ") scale(" +
    scale / 100 +
    ')"><image width="144" height="88" href="' +
    tiles[tile] +
    '"/></pattern>'
  );
}
const shapes = new WeakMap();
function contour(surface) {
  if (!shapes.has(surface)) shapes.set(surface, outline(surface.landRows));
  return shapes.get(surface);
}
// Limit offscreen filter buffers to the islands plus all stroke and blur radii.
function bounds(islands) {
  let left = 1790,
    top = 1342,
    right = 0,
    bottom = 0;
  for (const e of islands)
    for (const [x, y, r] of e.points) {
      const pad = r + 56;
      left = Math.min(left, x - pad);
      top = Math.min(top, y - pad);
      right = Math.max(right, x + pad);
      bottom = Math.max(bottom, y + pad);
    }
  return (
    ' x="' +
    left +
    '" y="' +
    top +
    '" width="' +
    (right - left) +
    '" height="' +
    (bottom - top) +
    '"'
  );
}
export function landscape(
  entries,
  surface,
  escape,
  draft = null,
  artOnly = false,
  viewMode = "normal",
) {
  const territory = viewMode === "territory";
  const layers = entries.filter((e) => isBrush(e.type) && e.points.length);
  if (!layers.length) return "";
  const islands = layers.filter((e) => e.type === "land"),
    fields = layers.filter((e) => e.type !== "land");

  const shape = contour(surface);
  const link = (e) =>
    "<g " +
    (e.id ? 'data-go="' + e.id + '"' : "") +
    "><title>" +
    escape(e.name || "Preview") +
    "</title>";
  let defs =
    '<path id="continent" d="' +
    shape +
    '"/><clipPath id="solid"><use href="#continent"/></clipPath>';
  let body = "";
  for (const t of new Set(fields.map((e) => e.type))) {
    for (
      let i = 1;
      i <= (t === "mountain" ? 9 : trees.includes(t) ? 3 : 1);
      i++
    )
      defs +=
        '<g id="art-' +
        t +
        (t === "mountain" || trees.includes(t) ? i : "") +
        '" stroke="#3c3827" stroke-width="1" stroke-linejoin="round">' +
        (t === "mountain"
          ? mountain(i)
          : trees.includes(t)
            ? tree(t, i)
            : symbol(t)) +
        "</g>";
  }
  for (const [i, e] of layers.entries()) {
    const style = e.style || defaults(e.type);
    defs += texture("ground" + i, style);
    defs +=
      '<filter id="soft' +
      i +
      '" x="-35%" y="-35%" width="170%" height="170%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="' +
      style[2] * 0.055 +
      '"/></filter>';
  }
  if (islands.length) {
    const box = bounds(islands);
    defs +=
      '<path id="old-land" d="' +
      contour(base) +
      '"/><mask id="bury" maskUnits="userSpaceOnUse"' +
      box +
      '><rect width="1790" height="1342" fill="white"/><use href="#old-land" fill="black"/><use href="#old-land" fill="none" stroke="white" stroke-width="29" filter="url(#coastBlur)"/></mask>';
    body += '<g mask="url(#bury)">';
    const strokes = islands
      .map((e) => '<path d="' + footprint(e.points) + '"/>')
      .join("");
    defs +=
      '<filter id="coastBlur" filterUnits="userSpaceOnUse"' +
      box +
      ' color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="3"/></filter><filter id="fade" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="3"/></filter><mask id="newCoast" maskUnits="userSpaceOnUse"' +
      box +
      '><g fill="white" stroke="white" stroke-width="32" filter="url(#fade)">' +
      strokes +
      "</g></mask>";
    // Repaint the former beach inside the overlap, then ink only the merged coastline.
    body += '<g clip-path="url(#solid)">';
    for (const e of islands) {
      const i = layers.indexOf(e),
        style = e.style || defaults("land"),
        d = footprint(e.points);
      const paint = tiles.length ? "url(#ground" + i + ")" : "#8b8345";
      defs +=
        '<mask id="blend' +
        i +
        '" maskUnits="userSpaceOnUse"' +
        bounds([e]) +
        '><path d="' +
        d +
        '" fill="white" stroke="white" stroke-width="24" filter="url(#soft' +
        i +
        ')"/></mask>';
      body +=
        link(e) +
        '<g mask="url(#blend' +
        i +
        ')"><rect width="1790" height="1342" fill="#8b8345" pointer-events="none"/><rect width="1790" height="1342" fill="' +
        paint +
        '" opacity="' +
        style[1] / 100 +
        '" pointer-events="none"/></g><path d="' +
        d +
        '" fill="transparent"/></g>';
    }
    body +=
      '</g></g><g mask="url(#newCoast)" pointer-events="none" fill="none" stroke-linejoin="round">';
    body +=
      '<g clip-path="url(#solid)"><use href="#continent" stroke="#42391e" opacity=".56" stroke-width="16" filter="url(#coastBlur)"/></g><use href="#continent" stroke="#c4bd94" stroke-width="1.1" opacity=".83"/></g>';
  }
  let stamps = "";
  body += '<g clip-path="url(#solid)">';
  const regionLayers = fields.filter((e) => e.type === "region");
  if (regionLayers.length) {
    const ownership = buildOwnership(regionLayers, draft);
    for (const [realmId, rows] of ownership.entries()) {
      const d = outline(rows);
      if (!d) continue;
      const paint = realmColors[realmColorIndex(realmId, entries)];
      const sample = regionLayers.find((e) => e.realm === realmId);
      const opacity = (sample?.style || defaults("region"))[1] / 100;
      body +=
        '<g opacity="' +
        opacity +
        '"><path d="' +
        d +
        '" fill="' +
        paint +
        '" opacity="' +
        (territory ? 0.58 : 0.25) +
        '"/>' +
        (territory
          ? '<path d="' +
            d +
            '" fill="none" stroke="#141310" stroke-width="4.5" stroke-linejoin="round" opacity=".78"/>' +
            '<path d="' +
            d +
            '" fill="none" stroke="' +
            paint +
            '" stroke-width="2.2" stroke-linejoin="round"/>'
          : draft?.type === "region" && draft.realm === realmId
            ? '<path d="' +
              d +
              '" fill="none" stroke="' +
              paint +
              '" stroke-width="1.6" stroke-dasharray="6 3"/>'
            : "") +
        "</g>";
    }
  }
  for (const e of fields) {
    if (e.type === "region") continue;
    const t = e.type,
      i = layers.indexOf(e),
      style = e.style || defaults(t),
      area = ["snow", "meadow"].includes(t);
    const paint = tiles.length ? "url(#ground" + i + ")" : palette[t];
    body += link(e) + '<g opacity="' + style[1] / 100 + '">';
    if (area || e.points.some((p) => !p[4])) {
      const path = footprint(e.points);
      body +=
        '<path d="' +
        path +
        '" fill="' +
        paint +
        '" opacity="' +
        (trees.includes(t)
          ? territory
            ? 0.2
            : 0.38
          : t === "mountain"
            ? territory
              ? 0.14
              : 0.2
            : territory
              ? 0.35
              : 0.79) +
        '" filter="url(#soft' +
        i +
        ')"/>';
    }
    body += "</g></g>";
    if (!area) {
      const layerStamps = stampLayer(t, e.points, style);
      stamps +=
        link(e) +
        '<g opacity="' +
        style[1] / 100 +
        '">' +
        (territory ? '<g opacity=".28">' + layerStamps + "</g>" : layerStamps) +
        "</g></g>";
    }
  }
  body += "</g>" + stamps;
  if (!artOnly) body += labelsFor(layers, link, escape, draft);
  return (
    '<svg class="landscape" width="1790" height="1342" xmlns="http://www.w3.org/2000/svg"><defs>' +
    defs +
    "</defs>" +
    body +
    "</svg>"
  );
}

// A light preview during a drag. Coast relief is calculated once on release.
export function previewPath(stroke) {
  return outline(brushRows(stroke));
}
export function brushPreview(draft, stroke, erase) {
  const style = draft.style || defaults(draft.type);
  const fill = erase
    ? "#923c2c"
    : tiles.length
      ? "url(#dragTexture)"
      : palette[draft.type];
  if (
    !erase &&
    stroke[0][4] &&
    (draft.type === "mountain" || trees.includes(draft.type))
  ) {
    const [x, y, r] = stroke[0];
    const index = style[5] || 1 + Math.floor(hash(x, y) * 9);
    return (
      '<g transform="translate(' +
      x +
      " " +
      y +
      ") rotate(" +
      style[4] +
      ") scale(" +
      (r / 24) * (style[3] / 100) +
      ')" stroke="#423520" stroke-width="1">' +
      (draft.type === "mountain"
        ? mountain(index)
        : tree(draft.type, 1 + Math.floor(hash(x, y) * 3))) +
      "</g>"
    );
  }
  return (
    "<defs>" +
    texture("dragTexture", style) +
    '</defs><path d="' +
    previewPath(stroke) +
    '" fill="' +
    fill +
    '" stroke="#f1deb5" stroke-width=".9" opacity="' +
    (erase ? 0.55 : 0.9) +
    '"/>'
  );
}

function labelsFor(layers, link, escape, draft) {
  let body = "";
  for (const e of layers.filter((e) => e.name || e === draft)) {
    const [x, y] =
      e.style?.length === 9
        ? [e.style[7], e.style[8]]
        : e.points[Math.floor(e.points.length / 2)];
    body +=
      link(e) +
      "<text " +
      (e === draft ? 'data-draft-label="true" ' : "") +
      'x="' +
      x +
      '" y="' +
      y +
      '" text-anchor="middle" fill="#fff4d7" stroke="#332a20" stroke-width="3" paint-order="stroke" font-family="Georgia" font-size="' +
      (e.style?.[6] ?? 22) +
      '">' +
      escape(e.name || "") +
      "</text></g>";
  }

  return body;
}
export function interactiveLayer(layers, escape, draft) {
  const link = (e) =>
    "<g " +
    (e.id ? 'data-go="' + e.id + '"' : "") +
    "><title>" +
    escape(e.name || "Preview") +
    "</title>";
  const areas = layers
    .filter((e) => e.id)
    .sort((a, b) => Number(b.type === "land") - Number(a.type === "land"))
    .map(
      (e) =>
        link(e) +
        '<path fill="transparent" d="' +
        footprint(e.points) +
        '"/></g>',
    )
    .join("");
  return (
    '<svg class="landscape" width="1790" height="1342">' +
    areas +
    labelsFor(layers, link, escape, draft) +
    "</svg>"
  );
}
