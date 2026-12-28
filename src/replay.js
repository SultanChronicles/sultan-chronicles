const REALM_COLORS = [
  "#b54a3a",
  "#4b7bd1",
  "#8a52c4",
  "#b57a3c",
  "#3d8f6b",
  "#c9a23b",
  "#648f48",
  "#d16b92",
  "#4f9da6",
  "#b35c44",
  "#7f6cc4",
  "#75924c",
  "#c2873e",
  "#4b86b4",
  "#a6526d",
  "#6d8287",
];
const BASE_REALMS = [
  "Sultan of Ronk",
  "Sultan of Gonk",
  "Sultan of Hildegar",
  "Sultan of Konk",
  "Sultan of Bing Bonk",
  "Sultan of Tonk",
  "Sultan of Ponk",
  "Sultan of anti slop",
];
const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s || "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const colorOf = (r) =>
  REALM_COLORS[Math.abs(Number(r) || 0) % REALM_COLORS.length];
const nameOf = (r) => BASE_REALMS[r] || "Realm #" + r;

const raw = await (await fetch("./archive-v1-data.json")).json();
const events = Object.entries(raw || {})
  .map(([id, v]) => {
    let p = {};
    try {
      p = JSON.parse(v.path || "{}");
    } catch {}
    return {
      id,
      ...v,
      points: Array.isArray(p) ? p : p.points || [],
      meta: p.meta || null,
      ts: Number(v.updated) || Date.parse(v.updated) || 0,
    };
  })
  .sort((a, b) => a.ts - b.ts);

const scrub = $("scrub");
scrub.max = String(events.length);
let idx = events.length;
let timer = null;

function drawFrame(n) {
  idx = Math.max(0, Math.min(events.length, n));
  scrub.value = String(idx);
  $("counter").textContent = idx + " / " + events.length;
  const cur = events[idx - 1];
  $("clock").textContent = cur?.ts ? new Date(cur.ts).toLocaleString() : "—";

  const state = new Map();
  for (let i = 0; i < idx; i++) state.set(events[i].id, events[i]);

  let regSvg = "",
    routeSvg = "",
    pinSvg = "",
    lblSvg = "";
  for (const e of state.values()) {
    const col = colorOf(e.realm);
    if (e.type === "region" && e.points.length) {
      for (const pt of e.points) {
        if (Array.isArray(pt) && pt.length >= 2) {
          const r = pt[2] || 28;
          regSvg += `<circle cx="${pt[0]}" cy="${pt[1]}" r="${r}" fill="${col}" fill-opacity=".35"/>`;
        }
      }
    } else if (
      (e.type === "road" || e.type === "shipping") &&
      e.points.length >= 2
    ) {
      const d = e.points
        .map((p, k) => (k ? "L" : "M") + p[0] + " " + p[1])
        .join(" ");
      routeSvg +=
        e.type === "shipping"
          ? `<path d="${d}" fill="none" stroke="#9ef0f7" stroke-width="2.5" stroke-dasharray="8 6" opacity=".8"/>`
          : `<path d="${d}" fill="none" stroke="#ebd39f" stroke-width="3" opacity=".9"/>`;
    } else if (
      ["city", "stronghold", "port"].includes(e.type) &&
      e.points.length
    ) {
      const [x, y] = e.points[0];
      const glyph =
        e.type === "city" ? "🏰" : e.type === "stronghold" ? "🛡" : "⚓";
      pinSvg +=
        `<circle cx="${x}" cy="${y}" r="11" fill="${col}" stroke="#fff" stroke-width="2"/>` +
        `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11">${glyph}</text>`;
    } else if (e.type === "realm" && e.points.length) {
      const [x, y] = e.points[0];
      const title = e.meta?.title || e.name || nameOf(e.realm);
      lblSvg += `<text x="${x}" y="${y}" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="22" fill="#fff8e8" stroke="#111" stroke-width="4" paint-order="stroke fill">${esc(title.toUpperCase())}</text>`;
    }
  }
  $("regions").innerHTML = regSvg;
  $("routes").innerHTML = routeSvg;
  $("pins").innerHTML = pinSvg;
  $("labels").innerHTML = lblSvg;

  const start = Math.max(0, idx - 30);
  $("feed").innerHTML = events
    .slice(start, idx)
    .reverse()
    .map((e, k) => {
      const eventIndex = idx - k;
      const label = e.name || e.type[0].toUpperCase() + e.type.slice(1);
      return `<div class="event${k === 0 ? " current" : ""}" data-i="${eventIndex}"><strong>${esc(label)}</strong><small>${esc(nameOf(e.realm))} · ${esc(e.type)} · ${e.ts ? new Date(e.ts).toLocaleTimeString() : ""}</small></div>`;
    })
    .join("");
  for (const el of $("feed").querySelectorAll("[data-i]")) {
    el.onclick = () => {
      stop();
      drawFrame(Number(el.dataset.i));
    };
  }
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
  $("play").textContent = "▶ Play";
}
function start() {
  if (idx >= events.length) idx = 0;
  const evPerSec = Number($("speed").value) || 3;
  stop();
  $("play").textContent = "⏸ Pause";
  timer = setInterval(
    () => {
      if (idx >= events.length) return stop();
      drawFrame(idx + 1);
    },
    Math.max(40, Math.round(1000 / evPerSec)),
  );
}
$("play").onclick = () => (timer ? stop() : start());
$("restart").onclick = () => {
  stop();
  drawFrame(0);
};
$("speed").onchange = () => {
  if (timer) start();
};
scrub.oninput = () => {
  stop();
  drawFrame(Number(scrub.value));
};
drawFrame(events.length);
