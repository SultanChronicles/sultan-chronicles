import { landscape, interactiveLayer } from "./landscape.js";
import { tiles } from "./materials.js";
import { isBrush } from "./geography.js";

// Composite filters and repeated SVG symbols once per terrain change.
// Labels and hit areas stay vector-based and independently editable.
export function terrainCache(host, escape) {
  const canCache =
    typeof Image !== "undefined" && typeof requestAnimationFrame === "function";
  const canvas = document.createElement("canvas"),
    overlay = document.createElement("div");
  canvas.className = "baked-terrain";
  overlay.className = "terrain-targets";
  const ratio = Math.min(1.5, Math.max(1, globalThis.devicePixelRatio || 1));
  let key,
    targets,
    revision = 0,
    queued,
    failed = false;
  function fallback(layers, surface, draft, all, viewMode) {
    failed = true;
    host.innerHTML = landscape(all, surface, escape, draft, false, viewMode);
  }
  async function bake(layers, surface, draft, token, all, viewMode) {
    try {
      const svg = landscape(
        all,
        surface,
        escape,
        draft,
        true,
        viewMode,
      ).replace(
        'width="1790" height="1342"',
        'viewBox="0 0 1790 1342" stroke-linecap="round" stroke-linejoin="round" width="' +
          Math.round(1790 * ratio) +
          '" height="' +
          Math.round(1342 * ratio) +
          '"',
      );
      const image = new Image();
      image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      await image.decode();
      if (token !== revision) return;
      if (
        canvas.width !== image.naturalWidth ||
        canvas.height !== image.naturalHeight
      ) {
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
      }
      const ctx = canvas.getContext("2d");
      ctx.globalCompositeOperation = "copy";
      ctx.drawImage(image, 0, 0);
      if (!canvas.isConnected) host.prepend(canvas);
    } catch {
      if (token === revision) fallback(layers, surface, draft, all, viewMode);
    }
  }
  return (entries, surface, draft, viewMode = "normal") => {
    const layers = entries.filter((e) => isBrush(e.type) && e.points.length);
    const next = JSON.stringify([
      viewMode,
      tiles.length,
      layers.map((e) => [
        e.type,
        e.realm,
        e.points.length,
        e.points[0]?.[0],
        e.points[0]?.[1],
        e.points.at(-1)?.[0],
        e.points.at(-1)?.[1],
        e.points.at(-1)?.[2],
        e.style?.slice(0, 6),
        e === draft && e.type === "region",
        entries.find((r) => r.type === "realm" && r.realm === e.realm)?.meta
          ?.color,
      ]),
    ]);
    const hitKey = JSON.stringify(
      layers.map((e) => [
        e.id,
        e.name,
        e.style?.[6],
        e.style?.[7],
        e.style?.[8],
        e === draft,
      ]),
    );
    if (next === key && targets === hitKey) return;
    const changed = next !== key;
    key = next;
    targets = hitKey;
    if (!layers.length) {
      revision++;
      if (queued) cancelAnimationFrame(queued);
      host.replaceChildren();
      return;
    }
    if (!canCache || failed)
      return fallback(layers, surface, draft, entries, viewMode);
    overlay.innerHTML = interactiveLayer(layers, escape, draft);
    if (!overlay.isConnected) host.append(overlay);
    if (!changed) return;
    const token = ++revision;
    if (queued) cancelAnimationFrame(queued);
    queued = requestAnimationFrame(() => {
      queued = null;
      bake(layers, surface, draft, token, entries, viewMode);
    });
  };
}
