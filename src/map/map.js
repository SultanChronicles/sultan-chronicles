import { brushRows, subtract } from "./relief.js";
import { icon } from "./icons.js";
const $ = (id) => document.getElementById(id),
  view = $("viewport"),
  world = $("world");
const labels = [
  [125, 195, 310, -44],
  [425, 274, 310, 0],
  [1100, 176, 285, 0],
  [1445, 96, 295, 0],
  [1060, 519, 384, 0],
  [1692, 477, 280, -57],
  [722, 1038, 305, 0],
  [149, 860, 295, 0],
];
const realmText = [
  [125, 195, 280, -44, 24],
  [425, 272, 282, 0, 26],
  [1101, 173, 261, 0, 20],
  [1448, 95, 279, 0, 25],
  [1060, 517, 366, 0, 26],
  [1692, 477, 260, -57, 24],
  [720, 1037, 272, 0, 26],
  [148, 859, 275, 0, 20],
];
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
import { geography, base, isBrush, rowsPath } from "./geography.js";
import { tiles, loadTiles } from "./materials.js";
import { terrainCache } from "./terrain-cache.js";
import { brushPreview, previewPath } from "./landscape.js";
function shoreline(surface) {
  return (
    '<svg class="shore" aria-hidden="true" style="pointer-events:none"><path fill="#ffda6b" fill-opacity=".64" d="' +
    rowsPath(surface.coastRows) +
    '"/></svg>'
  );
}
import { sites } from "./sites.js";
import { placementError, routePoints } from "./terrain.js";
import {
  isCustomRealm,
  realmName,
  realmColorIndex,
  REGION_COLORS,
} from "../game/realms.js";
import {
  buildOwnership,
  ownerAt,
  territoryPaintError,
  realmStats,
  parseWars,
  MAX_DABS_PER_STROKE,
} from "../game/era.js";
import { parseShips, ambientTradeShips, shipIcon } from "../game/fleet.js";
export function createMap(names, go, change) {
  const source = $("source");
  const retry = $("map-retry");
  function imageStatus() {
    retry.hidden = !source.complete || source.naturalWidth > 0;
    source.style.visibility = retry.hidden ? "visible" : "hidden";
  }
  source.addEventListener("error", imageStatus);
  source.addEventListener("load", imageStatus);
  retry.onclick = () => {
    retry.hidden = true;
    source.src = "./terrain.png?retry=" + Date.now();
  };
  imageStatus();
  let entries = [],
    draft = null,
    pending = [],
    showSites = true,
    viewMode = "normal",
    x,
    y,
    z,
    base,
    tap,
    viewBounds = null,
    lastCursorSize = 0;
  function refreshBounds() {
    viewBounds = view.getBoundingClientRect();
  }
  const cursor = document.createElement("div");
  cursor.hidden = true;
  cursor.className = "brush-cursor";
  view.append(cursor);
  view.onpointerleave = () => (cursor.hidden = true);
  let space = false;
  document.addEventListener("keydown", (e) => {
    if (
      e.code === "Space" &&
      !e.target.closest("input,textarea,select,button")
    ) {
      e.preventDefault();
      space = true;
      cursor.hidden = true;
    }
  });
  document.addEventListener("keyup", (e) => {
    if (e.code === "Space") space = false;
  });
  document.defaultView?.addEventListener("blur", () => {
    space = false;
  });
  function mode() {
    return space ? "pan" : $("mode")?.value;
  }
  let surface = base,
    ownership = null,
    stroke = null,
    warnedOwners = new Set();
  // Keep the filtered landscape alive while markers or route previews change.
  const terrain = document.createElement("div");
  terrain.className = "terrain-art";
  const marks = $("marks");
  marks.before(terrain);
  const advance = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  advance.setAttribute("class", "terrain-targets");
  advance.setAttribute("viewBox", "0 0 1790 1342");
  marks.before(advance);
  let advanceKey = "";
  const renderTerrain = terrainCache(terrain, esc);
  let previousMarks = "",
    previousZoom,
    previousBase;
  const preview = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  preview.setAttribute("class", "stroke-preview");
  world.append(preview);
  let pendingPreview;
  function resetStroke() {
    if (pendingPreview) cancelAnimationFrame(pendingPreview);
    pendingPreview = null;
    stroke = null;
    warnedOwners = new Set();
    preview.replaceChildren();
  }
  const xOffset = () => x,
    yOffset = () => y;
  function dab(event) {
    if (mode() === "stamp" && stroke.length) return;
    const rect = viewBounds || view.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left - xOffset()) / z),
      y = Math.floor((event.clientY - rect.top - yOffset()) / z);
    if (x < 0 || y < 0 || x >= 1790 || y >= 1342) return;
    const r = draft.type === "region" ? 28 : Number($("radius").value);
    const last = stroke.at(-1);
    const distance = last ? Math.hypot(last[0] - x, last[1] - y) : 0;
    if (last && distance < Math.max(3, r * 0.24)) return;
    const n = Math.max(1, Math.ceil(distance / (r * 0.4)));
    for (let i = 1; i <= n; i++) {
      if (
        stroke.length + (mode() === "erase" ? 0 : draft.points.length) >=
        1500
      ) {
        change("Layer full. Save before painting more.");
        break;
      }
      const point = [
        last ? Math.round(last[0] + ((x - last[0]) * i) / n) : x,
        last ? Math.round(last[1] + ((y - last[1]) * i) / n) : y,
        r,
        (draft.points.at(-1)?.[3] ?? -1) + 1,
      ];
      if (mode() === "stamp") point.push(1);
      if (
        mode() !== "erase" &&
        draft.type !== "land" &&
        draft.type !== "region" &&
        placementError(draft.type, [[...point.slice(0, 3), 0]], true, surface)
      ) {
        change("Paint on land. Create and save an island first.");
        break;
      }
      if (
        mode() !== "erase" &&
        draft.type !== "land" &&
        draft.type !== "region"
      ) {
        ownership ??= buildOwnership(entries);
        const owner = ownerAt(point[0], point[1], ownership);
        if (owner !== draft.realm) {
          change(
            owner === null
              ? "Expand your territory here first before painting terrain."
              : "You can only paint terrain inside your own territory, not " +
                  realmName(owner, entries) +
                  "'s.",
          );
          break;
        }
      }
      if (mode() !== "erase" && draft.type === "region") {
        if (
          draft.anchor &&
          Math.hypot(point[0] - draft.anchor[0], point[1] - draft.anchor[1]) >
            (draft.maxRadius || 220)
        ) {
          change(
            "Paint within " +
              (draft.maxRadius || 220) +
              " px of your arrived ship's landing site.",
          );
          break;
        }
        if (stroke.length >= MAX_DABS_PER_STROKE) {
          change(
            "Campaign push limit (" +
              MAX_DABS_PER_STROKE +
              " dabs per stroke). Publish to advance again.",
          );
          break;
        }
        const stats = realmStats(draft.realm, entries);
        const totalThisSeason =
          stats.regionDabsThisSeason +
          (draft.id ? 0 : draft.points.length) +
          stroke.length;
        if (totalThisSeason >= stats.allowance) {
          change(
            "Seasonal conquest limit reached (" +
              stats.allowance +
              "/" +
              stats.allowance +
              " dabs). Wait for next season or grow your army.",
          );
          break;
        }
        ownership ??= buildOwnership(
          entries.filter((e) => !draft.id || e.id !== draft.id),
        );
        if (!draft.anchor) {
          const ownRows = ownership.get(draft.realm);
          const hasAnyOwn =
            (ownRows && ownRows.some((r) => r?.length)) ||
            draft.points.length > 0 ||
            stroke.length > 0;
          if (hasAnyOwn) {
            const margin = 52;
            const px = point[0],
              py = point[1];
            let connected =
              stroke.some((p) => Math.hypot(p[0] - px, p[1] - py) <= margin) ||
              draft.points.some(
                (p) => Math.hypot(p[0] - px, p[1] - py) <= margin,
              );
            if (!connected && ownRows) {
              const y0 = Math.max(0, Math.floor(py - margin));
              const y1 = Math.min(ownRows.length - 1, Math.ceil(py + margin));
              for (let ry = y0; ry <= y1 && !connected; ry += 2) {
                const row = ownRows[ry];
                if (!row?.length) continue;
                for (let k = 0; k < row.length; k += 2) {
                  const nx = Math.max(
                    row[k],
                    Math.min(px, (row[k + 1] ?? 1790) - 1),
                  );
                  if (Math.hypot(nx - px, ry - py) <= margin) {
                    connected = true;
                    break;
                  }
                }
              }
            }
            if (!connected) {
              change(
                "You can only expand land connected to your border. Send a ship from Fleet to reach distant land.",
              );
              break;
            }
          }
        }
        const blocked = territoryPaintError(
          draft.realm,
          point[0],
          point[1],
          ownership,
          entries,
        );
        if (blocked) {
          const msg =
            "That land is already occupied by " +
            realmName(blocked.owner, entries) +
            ". You must declare war in the War room to occupy it.";
          change(msg);
          if (!warnedOwners.has(blocked.owner)) {
            warnedOwners.add(blocked.owner);
            if (typeof alert === "function") alert(msg);
          }
          continue;
        }
      }
      stroke.push(point);
    }
    if (
      stroke.length &&
      !pendingPreview &&
      typeof requestAnimationFrame === "function"
    ) {
      pendingPreview = requestAnimationFrame(() => {
        pendingPreview = null;
        if (!stroke?.length) return;
        const path = preview.lastElementChild;
        if (path?.localName === "path")
          path.setAttribute("d", previewPath(stroke));
        else
          preview.innerHTML = brushPreview(draft, stroke, mode() === "erase");
      });
    }
  }
  const pointers = new Map();
  const route = (t) => ["road", "shipping"].includes(t);
  let frame = 0;
  function transform() {
    const bound = (v, w) =>
      w >= 0
        ? z < base
          ? Math.min(w, Math.max(0, v))
          : w / 2
        : Math.min(0, Math.max(w, v));
    x = bound(x, view.clientWidth - 1790 * z);
    y = bound(y, view.clientHeight - 1342 * z);
    if (typeof requestAnimationFrame !== "function") return applyTransform();
    if (!frame) frame = requestAnimationFrame(applyTransform);
  }
  function applyTransform() {
    frame = 0;
    world.style.transform =
      "translate(" + x + "px," + y + "px) scale(" + z + ")";
    if (z === previousZoom && base === previousBase) return;
    previousZoom = z;
    previousBase = base;
    marks.style.setProperty("--inverse", 1 / z);
    marks.style.setProperty(
      "--marker",
      Math.min(38, Math.max(23, 30 * Math.sqrt(z))) + "px",
    );
    marks.style.setProperty(
      "--site",
      Math.min(20, Math.max(10, 18 * Math.sqrt(z))) + "px",
    );
    $("scale").max = Math.round((Math.max(base, 2.2) / base) * 100);
    $("scale").value = Math.round((z / base) * 100);
    marks.style.setProperty("--overview", Math.min(1, z / base));
    $("fit").textContent = Math.round((z / base) * 100) + "%";
  }
  function fit() {
    if (!view.clientWidth || !view.clientHeight) return;
    refreshBounds();
    base = z = Math.min(view.clientWidth / 1790, view.clientHeight / 1342);
    x = y = 0;
    transform();
  }
  function zoom(
    k,
    a = view.clientWidth / 2,
    b = view.clientHeight / 2,
    toX = a,
    toY = b,
  ) {
    let old = z;
    z = Math.max(base * 0.2, Math.min(Math.max(base, 2.2), z * k));
    x = toX - ((a - x) * z) / old;
    y = toY - ((b - y) * z) / old;
    transform();
  }
  if (typeof ResizeObserver !== "undefined")
    new ResizeObserver(fit).observe(view);
  else window.addEventListener("resize", fit);
  fit();
  $("fit").onclick = fit;
  $("overview").onclick = () => {
    fit();
    zoom(0.42);
  };
  $("scale").oninput = () =>
    zoom((Number($("scale").value) * base) / (100 * z));
  $("plus").onclick = () => zoom(1.5);
  $("minus").onclick = () => zoom(1 / 1.5);
  view.onwheel = (e) => {
    e.preventDefault();
    let b = view.getBoundingClientRect();
    zoom(Math.exp(-e.deltaY * 0.002), e.clientX - b.left, e.clientY - b.top);
  };
  function pinch() {
    const [a, b] = pointers.values();
    const bounds = view.getBoundingClientRect();
    return {
      x: (a.x + b.x) / 2 - bounds.left,
      y: (a.y + b.y) / 2 - bounds.top,
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  }
  let draggingLabel = false;
  function mapPoint(event) {
    const rect = viewBounds || (refreshBounds(), viewBounds);
    const px = Math.floor((event.clientX - rect.left - xOffset()) / z);
    const py = Math.floor((event.clientY - rect.top - yOffset()) / z);
    if (px < 0 || py < 0 || px >= 1790 || py >= 1342) return null;
    return [px, py];
  }
  function moveDraftLabel(event) {
    const p = mapPoint(event);
    if (!p || !draft) return;
    if (draft.type === "realm") {
      draft.points = [p];
      if (marks.querySelector("[data-draft-realm-label]")) {
        const label = marks.querySelector("[data-draft-realm-label]");
        const angle = draft.meta?.angle ?? 0;
        label.setAttribute("x", p[0]);
        label.setAttribute("y", p[1]);
        label.setAttribute(
          "transform",
          "rotate(" + angle + " " + p[0] + " " + p[1] + ")",
        );
      } else {
        draw();
      }
      return;
    }
    if (isBrush(draft.type) && mode() === "label") {
      draft.style[6] ??= 22;
      draft.style[7] = p[0];
      draft.style[8] = p[1];
      const label = terrain.querySelector("[data-draft-label]");
      if (label) {
        label.setAttribute("x", p[0]);
        label.setAttribute("y", p[1]);
      } else {
        draw();
      }
    }
  }
  view.onpointerdown = (e) => {
    if (e.target.closest("#zoom,#views,#sites") || e.button > 0) return;
    refreshBounds();
    // A second pointer disqualifies the whole gesture, including the final lift.
    tap = pointers.size
      ? null
      : { x: e.clientX, y: e.clientY, target: e.target.closest("[data-go]") };
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    view.setPointerCapture(e.pointerId);
    if (pointers.size > 1) {
      resetStroke();
      draggingLabel = false;
    } else if (draft && isBrush(draft.type) && mode() === "label") {
      draggingLabel = true;
      moveDraftLabel(e);
    } else if (draft && isBrush(draft.type) && mode() !== "pan") {
      stroke = [];
      dab(e);
    } else if (draft && draft.type === "realm") {
      draggingLabel = true;
    }
  };
  view.onpointercancel = view.onlostpointercapture = (e) => {
    if (pointers.delete(e.pointerId)) {
      tap = null;
      draggingLabel = false;
      resetStroke();
    }
  };
  view.onpointermove = (e) => {
    cursor.hidden =
      !draft ||
      !isBrush(draft.type) ||
      mode() === "pan" ||
      mode() === "label" ||
      e.pointerType === "touch";
    if (!cursor.hidden) {
      const bounds = viewBounds || (refreshBounds(), viewBounds);
      cursor.style.transform =
        "translate3d(" +
        (e.clientX - bounds.left) +
        "px," +
        (e.clientY - bounds.top) +
        "px,0) translate(-50%,-50%)";
      const size =
        2 * z * (draft.type === "region" ? 28 : Number($("radius").value));
      if (size !== lastCursorSize) {
        lastCursorSize = size;
        cursor.style.width = cursor.style.height = size + "px";
      }
    }
    const current = pointers.get(e.pointerId);
    if (!current) return;
    const before = pointers.size >= 2 ? pinch() : null;
    const dx = e.clientX - current.x,
      dy = e.clientY - current.y;
    current.x = e.clientX;
    current.y = e.clientY;
    if (before) {
      const after = pinch();
      zoom(
        after.distance / before.distance,
        before.x,
        before.y,
        after.x,
        after.y,
      );
      return;
    }
    if (stroke) {
      dab(e);
      return;
    }
    if (draggingLabel && pointers.size === 1) {
      moveDraftLabel(e);
      return;
    }
    if (tap && Math.hypot(tap.x - e.clientX, tap.y - e.clientY) > 5) tap = null;
    x += dx;
    y += dy;
    transform();
  };
  view.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId) || !tap) return;
    const { x: a, y: b, target } = tap;
    tap = null;
    if (stroke) {
      dab(e);
      if (stroke.length) {
        draft.onPaint(stroke);
        draw();
        change();
      }
      resetStroke();
      return;
    }
    if (draggingLabel) {
      draggingLabel = false;
      moveDraftLabel(e);
      change();
      return;
    }
    if (draft && isBrush(draft.type)) return;
    if (Math.hypot(a - e.clientX, b - e.clientY) > 5) return;
    if (!draft) return target && go(target.dataset.go);
    if (draft.type === "realm" && !isCustomRealm(draft.realm)) return;
    let r = view.getBoundingClientRect(),
      p = [
        Math.floor((e.clientX - r.left - x) / z),
        Math.floor((e.clientY - r.top - y) / z),
      ];
    if (p[0] < 0 || p[1] < 0 || p[0] >= 1790 || p[1] >= 1342) return;
    if (draft.type === "ship-dest" || draft.type === "land-front") {
      draft.points = [p];
      draft.onDestination?.();
      draw();
      change();
      return;
    }

    const proposed = route(draft.type) ? [...draft.points, p] : [p];
    let error = placementError(
      draft.type,
      proposed,
      true,
      surface,
      draft.curved,
    );
    if (!error && ["city", "stronghold", "port"].includes(draft.type)) {
      const owner = ownerAt(p[0], p[1], buildOwnership(entries));
      if (owner !== draft.realm) {
        error =
          owner === null
            ? "Expand your territory here first before building a " +
              draft.type +
              "."
            : "You cannot build a " +
              draft.type +
              " inside " +
              realmName(owner, entries) +
              "'s territory.";
      }
    }
    if (!error) draft.points = proposed;
    draw();
    change(error);
  };
  $("sites").onclick = () => {
    showSites = !showSites;
    $("sites").setAttribute("aria-pressed", showSites);
    draw();
  };
  const views = $("views");
  if (views) {
    view.dataset.view = viewMode;
    views.onclick = (e) => {
      const btn = e.target.closest("[data-view]");
      if (!btn) return;
      viewMode = btn.dataset.view;
      view.dataset.view = viewMode;
      for (const b of views.querySelectorAll("[data-view]"))
        b.setAttribute("aria-pressed", String(b === btn));
      draw();
    };
  }
  view.addEventListener("click", (e) => {
    const target = e.target.closest("[data-go]");
    if (target && e.detail === 0 && !draft) go(target.dataset.go);
  });
  function draw() {
    const original = showSites
      ? sites
          .map(([a, b], i) => {
            if (
              [...entries, draft].some(
                (e) =>
                  !isBrush(e?.type) &&
                  e?.points.length === 1 &&
                  Math.hypot(e.points[0][0] - a, e.points[0][1] - b) < 18,
              )
            )
              return "";
            return (
              '<button class="site" data-go="site' +
              i +
              '" title="Develop original site" style="left:' +
              a +
              "px;top:" +
              b +
              'px"><svg viewBox="0 0 20 24"><path fill="#efe1bd" stroke="#36291b" stroke-width="1.6" d="M2 2h4v4h2V2h4v4h2V2h4v8l-2 2 2 10H2l2-10-2-2Z"/><path fill="#493931" d="M8 22v-6a2 2 0 0 1 4 0v6zM5 9h10v2H5z"/></svg></button>'
            );
          })
          .join("")
      : "";
    let lines = "",
      pins = "";
    const visible = [
      ...entries.filter((e) => !draft || e.id !== draft.id).reverse(),
      ...pending,
      ...(draft ? [draft] : []),
    ];
    let html = labels
      .map(([da, db, w, dd], i) => {
        const entry = visible.find((e) => e.type === "realm" && e.realm === i);
        const [a, b] = entry?.points?.length ? entry.points[0] : [da, db];
        const d = entry?.meta?.angle ?? dd;
        return (
          '<button aria-label="' +
          esc(names[i] || "") +
          '" data-go="r' +
          i +
          '" class="target ' +
          (location.hash === "#r" + i ? "active" : "") +
          '" style="left:' +
          a +
          "px;top:" +
          b +
          "px;width:" +
          w +
          "px;height:60px;--angle:" +
          d +
          'deg"></button>'
        );
      })
      .join("");
    const fmtTroops = (n) =>
      n >= 1000
        ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "K"
        : String(Math.max(0, Math.round(n)));
    let realmNames = realmText
      .map(([da, db, w, dd, dsize], i) => {
        const label = names[i];
        if (!label) return "";
        const entry = visible.find((e) => e.type === "realm" && e.realm === i);
        const [a, b] = entry?.points?.length ? entry.points[0] : [da, db];
        const size = entry?.meta?.size ?? dsize;
        const d = entry?.meta?.angle ?? dd;
        const isDraft = entry && entry === draft;
        const army = realmStats(i, entries).army;
        const ty = b + Math.round(size * 0.92);
        return (
          "<text" +
          (isDraft ? ' data-draft-realm-label="true"' : "") +
          ' x="' +
          a +
          '" y="' +
          b +
          '" font-size="' +
          size +
          '"' +
          (entry?.points?.length || entry?.meta?.size
            ? ""
            : ' textLength="' + w + '" lengthAdjust="spacingAndGlyphs"') +
          ' transform="rotate(' +
          d +
          " " +
          a +
          " " +
          b +
          ')">' +
          esc(label.toUpperCase()) +
          '</text><text class="realm-troops" x="' +
          a +
          '" y="' +
          ty +
          '" font-size="' +
          Math.max(11, Math.round(size * 0.62)) +
          '" transform="rotate(' +
          d +
          " " +
          a +
          " " +
          b +
          ')">' +
          esc(fmtTroops(army)) +
          "</text>"
        );
      })
      .join("");
    for (const item of visible) {
      if (
        item.type !== "realm" ||
        !isCustomRealm(item.realm) ||
        !item.points.length
      )
        continue;
      const [a, b] = item.points[0];
      const title = item.meta?.title || item.name || "";
      const size = item.meta?.size ?? 24;
      const angle = item.meta?.angle ?? 0;
      if (!title) continue;
      const army = realmStats(item.realm, entries).army;
      const ty = b + Math.round(size * 0.92);
      realmNames +=
        '<text data-go="r' +
        item.realm +
        '"' +
        (item === draft ? ' data-draft-realm-label="true"' : "") +
        ' x="' +
        a +
        '" y="' +
        b +
        '" font-size="' +
        size +
        '" transform="rotate(' +
        angle +
        " " +
        a +
        " " +
        b +
        ')">' +
        esc(title.toUpperCase()) +
        '</text><text class="realm-troops" x="' +
        a +
        '" y="' +
        ty +
        '" font-size="' +
        Math.max(11, Math.round(size * 0.62)) +
        '" transform="rotate(' +
        angle +
        " " +
        a +
        " " +
        b +
        ')">' +
        esc(fmtTroops(army)) +
        "</text>";
    }
    if (!tiles.length && visible.some((e) => isBrush(e.type)))
      loadTiles().then(() => {
        if (tiles.length) draw();
      });
    const drawnSurface = draft?.type === "land" ? geography(visible) : surface;
    for (const item of visible) {
      let { type, points, id, name } = item;
      if (isBrush(type)) continue;
      if (!points.length || type === "realm") continue;
      if (route(type)) {
        const line = routePoints(points, item.curved).join(" ");
        lines +=
          '<g data-go="' +
          id +
          '" style="cursor:pointer"><title>' +
          esc(name) +
          '</title><polyline points="' +
          line +
          '" fill="none" stroke="#30221999" stroke-width="6"/><polyline points="' +
          line +
          '" fill="none" stroke="' +
          (type === "road" ? "#ffce82" : "#affaff") +
          '" stroke-width="3" stroke-dasharray="' +
          (type === "road" ? "none" : "14 8") +
          '"/></g>';
        if (item === draft)
          for (let [a, b] of points)
            lines +=
              '<circle cx="' +
              a +
              '" cy="' +
              b +
              '" r="1" stroke="white" stroke-width="7"/>';
      } else
        pins +=
          '<button class="pin ' +
          (location.hash === "#" + id ? "selected" : "") +
          '" data-go="' +
          id +
          '" title="' +
          esc(name) +
          '" style="left:' +
          points[0][0] +
          "px;top:" +
          points[0][1] +
          'px">' +
          icon(type) +
          "</button>";
    }
    renderTerrain(visible, drawnSurface, draft, viewMode);
    const markup =
      (draft?.type === "port" ? shoreline(surface) : "") +
      '<svg class="realm-names" aria-hidden="true" viewBox="0 0 1790 1342" style="pointer-events:none">' +
      realmNames +
      "</svg>" +
      html +
      '<svg style="pointer-events:none"><g style="pointer-events:visiblePainted">' +
      lines +
      "</g></svg>" +
      original +
      pins +
      '<svg data-trails style="pointer-events:none"></svg><div data-fleet></div>';
    if (previousMarks !== markup) {
      marks.innerHTML = markup;
      previousMarks = markup;
    }
    drawFleet(drawnSurface, previousFleetHost !== marks.lastElementChild);
    view.classList.toggle("drawing", !!draft);
  }
  let previousFleetHost, previousTrails, previousShips;
  function drawFleet(drawnSurface, reset = false) {
    let lines = "";
    let shipMarkup = "";
    for (const trader of ambientTradeShips(entries)) {
      const [tx, ty] = trader.position;
      shipMarkup +=
        '<button class="pin ship-pin" data-go="' +
        trader.laneId +
        '" title="' +
        esc(trader.name + " · Active trade (+1 XP/min)") +
        '" style="left:' +
        Math.round(tx) +
        "px;top:" +
        Math.round(ty) +
        'px">' +
        shipIcon(true, true) +
        "</button>";
    }
    const activeWarRealms = new Set();
    for (const w of parseWars(entries)) {
      if (!w.active) continue;
      activeWarRealms.add(w.attacker);
      if (w.defender !== null) activeWarRealms.add(w.defender);
    }
    for (const ship of parseShips(entries, Date.now(), drawnSurface)) {
      const [sx, sy] = ship.position;
      const pct = Math.round(ship.progress * 100);
      const warship = activeWarRealms.has(ship.realm);
      if (!ship.arrived) {
        const trail = ship.path
          .map(([px, py]) => Math.round(px) + "," + Math.round(py))
          .join(" ");
        lines +=
          '<polyline points="' +
          trail +
          '" fill="none" stroke="' +
          (warship ? "#ff5247" : ship.expressway ? "#7ef6ff" : "#f0d9a3") +
          '" stroke-width="2" stroke-dasharray="4 6" opacity=".7"/>';
      }
      shipMarkup +=
        '<button class="pin ship-pin' +
        (warship ? " warship" : ship.expressway ? " expressway" : "") +
        '" data-go="' +
        ship.id +
        '" title="' +
        esc(
          (warship ? "⚔ " : "") +
            ship.name +
            (ship.arrived ? " · Arrived" : " · " + pct + "%") +
            (ship.expressway ? " (2× Expressway)" : ""),
        ) +
        '" style="left:' +
        Math.round(sx) +
        "px;top:" +
        Math.round(sy) +
        'px">' +
        shipIcon(ship.expressway, false, warship) +
        "</button>";
    }
    if (
      ["ship-dest", "land-front"].includes(draft?.type) &&
      draft.points.length
    ) {
      const [dx, dy] = draft.points[0];
      shipMarkup +=
        '<button class="pin ship-pin selected" style="left:' +
        dx +
        "px;top:" +
        dy +
        'px">' +
        (draft.type === "land-front" ? "⚔" : shipIcon(false)) +
        "</button>";
    }
    const host = marks.lastElementChild;
    if (!host) return;
    if (reset || lines !== previousTrails)
      host.previousElementSibling.innerHTML = lines;
    if (reset || shipMarkup !== previousShips) host.innerHTML = shipMarkup;
    previousTrails = lines;
    previousShips = shipMarkup;
    previousFleetHost = host;
  }
  let selection;
  return {
    fronts(layers) {
      const key = JSON.stringify(layers);
      if (key === advanceKey) return;
      advanceKey = key;
      if (layers.length) ownership ??= buildOwnership(entries);
      advance.innerHTML = layers
        .map((layer) => {
          const runs = brushRows(layer.points).map((row, y) =>
            row.length
              ? subtract(row, subtract(row, surface.landRows[y]))
              : row,
          );
          for (const [realm, rows] of ownership) {
            if (realm === layer.enemy || realm === layer.realm) continue;
            for (let y = 0; y < runs.length; y++)
              if (runs[y].length && rows[y]?.length)
                runs[y] = subtract(runs[y], rows[y]);
          }
          const color = REGION_COLORS[realmColorIndex(layer.realm, entries)];
          const d = rowsPath(runs);
          return (
            '<path opacity=".65" fill="' +
            color +
            '" fill-rule="evenodd" d="' +
            d +
            '"/>' +
            '<path class="front-edge" fill="none" stroke="#2eff6b" stroke-width="2.5" stroke-linejoin="round" d="' +
            d +
            '"/>'
          );
        })
        .join("");
    },
    tickFleet() {
      if (!draft) drawFleet(surface);
    },
    rename(name, size) {
      const label = terrain.querySelector("[data-draft-label]");
      if (label) {
        label.textContent = name;
        if (size) label.setAttribute("font-size", size);
      }
    },
    renameRealm(title, size, angle, x, y) {
      const label = marks.querySelector("[data-draft-realm-label]");
      if (label) {
        if (title !== undefined)
          label.textContent = (title || "").toUpperCase();
        if (size) label.setAttribute("font-size", size);
        if (x !== undefined && y !== undefined) {
          label.setAttribute("x", x);
          label.setAttribute("y", y);
        }
        if (angle !== undefined) {
          const a = label.getAttribute("x"),
            b = label.getAttribute("y");
          label.setAttribute(
            "transform",
            "rotate(" + angle + " " + a + " " + b + ")",
          );
        }
      }
    },
    update(next, editing, extra = []) {
      const id = location.hash.slice(1);
      const selected =
        /^r\d+$/.test(id) || next.some((e) => e.id === id) ? id : "";
      if (
        !editing &&
        !draft &&
        entries === next &&
        selection === selected &&
        !pending.length &&
        !extra.length
      )
        return;
      selection = selected;
      cursor.hidden = true;
      resetStroke();
      if (entries !== next || editing) {
        advanceKey = "";
        advance.replaceChildren();
      }
      if (entries !== next || pending.length !== extra.length) {
        surface = geography([...next, ...extra]);
        ownership = null;
      }
      if (draft?.id !== editing?.id) ownership = null;
      entries = next;
      pending = extra;
      draft = editing;
      draw();
    },
    focus([a, b]) {
      z = Math.max(z, Math.min(1.25, base * 2));
      x = view.clientWidth / 2 - a * z;
      y = view.clientHeight / 2 - b * z;
      transform();
    },
  };
}
