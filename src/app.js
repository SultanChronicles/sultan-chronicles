import { brushes, isBrush, geography } from "./map/geography.js";
import { swatch } from "./map/landscape.js";
import {
  BASE_REALMS as names,
  CREST_COLORS,
  EMBLEMS,
  isCustomRealm,
  realmName,
  realmColorIndex,
  realmEmblemIndex,
  allRealmIds,
  nextRealmId,
} from "./game/realms.js";
import {
  worldClock,
  formatDuration,
  parseWars,
  realmStats,
  buildCaps,
  buildOwnership,
  ownerAt,
} from "./game/era.js";
import {
  hasRealmKey,
  isRealmUnlocked,
  verifyRealmKey,
  lockRealm,
} from "./keys.js";
import {
  BOT_TICK_MS,
  isRealmOfflineForBot,
  decideBotAction,
  buildBotPayload,
} from "./game/bots.js";
import { createMap } from "./map/map.js";
import { sites } from "./map/sites.js";
import { icon } from "./map/icons.js";
import { api, shareUrl, BUILD_VERSION } from "./runtime.js";
import { state } from "./state.js";
import { $, panel, esc } from "./ui/dom.js";
import { renderWar } from "./ui/war.js";
import { renderFleet } from "./ui/fleet-panel.js";
import { renderRules } from "./ui/rules.js";
import { createEditor } from "./ui/editor.js";
import { createDiplomacy } from "./ui/diplomacy.js";
import { createAccount } from "./ui/account.js";
import { createArmyViews } from "./ui/army.js";
import { createFronts, finishOrder } from "./ui/fronts.js";

const types = {
  ...brushes,
  city: "City",
  stronghold: "Stronghold",
  port: "Port",
  hero: "Hero",
  road: "Road",
  shipping: "Shipping lane",
  realm: "Realm profile",
  lore: "Lore",
};

function requireSessionRealm(targetRealm, action = "edit") {
  const s = getSession();
  if (!s || !Number.isInteger(s.realm)) {
    openLogin();
    return false;
  }
  if (Number.isInteger(targetRealm) && targetRealm !== s.realm) {
    alert(
      "Signed in as " +
        realmName(s.realm, state.entries) +
        ". Switch kingdom to " +
        action +
        " for " +
        realmName(targetRealm, state.entries) +
        ".",
    );
    return false;
  }
  return true;
}
async function requireUnlock(realmId, action = "edit") {
  if (!requireSessionRealm(realmId, action)) return false;
  if (!hasRealmKey(realmId) || isRealmUnlocked(realmId)) return true;
  const label = realmName(realmId, state.entries);
  const input = prompt(
    "Enter the ruler key for " + label + " to " + action + ":",
  );
  if (input === null) return false;
  const ok = await verifyRealmKey(realmId, input);
  if (!ok) alert("Incorrect ruler key for " + label + ".");
  return ok;
}
function crest(i) {
  return (
    '<svg width="34" height="39" viewBox="0 0 36 42"><path fill="#' +
    CREST_COLORS[realmColorIndex(i, state.entries)] +
    '" stroke="#edc888" stroke-width="2" d="M2 3Q18 6 34 3V21Q33 32 18 40Q3 32 2 21Z"/><text x="18" y="28" font-size="23" text-anchor="middle" fill="#ffe3a6">' +
    EMBLEMS[realmEmblemIndex(i, state.entries)] +
    "</text></svg>"
  );
}
const row = (id, i, title, sub = "") =>
  '<button class=row data-go="' +
  id +
  '">' +
  crest(i) +
  "<span>" +
  esc(title) +
  "<small>" +
  esc(sub) +
  "</small></span></button>";

const build = ["city", "stronghold", "port", "road", "shipping"],
  book = ["lore", "hero"];
const hints = {
  city: "Choose a site on land.",
  stronghold: "Choose a defensive position on land.",
  port: "Choose a point on the highlighted shore.",
  road: "Trace a road across land.",
  shipping: "Trace a passage over water.",
};
const plural = {
  ...brushes,
  city: "Cities",
  stronghold: "Strongholds",
  port: "Ports",
  road: "Roads",
  shipping: "Shipping lanes",
  hero: "Heroes",
  lore: "Stories",
};
const workspace = (t) =>
  isBrush(t)
    ? "terrain"
    : build.includes(t)
      ? "build"
      : book.includes(t)
        ? "lorebook"
        : "atlas";

const map = createMap(names, go, feedback);

function feedback(error = "") {
  const count = state.draft?.points.length;
  $("tip").textContent =
    error ||
    (!state.draft || !hints[state.draft.type]
      ? ""
      : hints[state.draft.type] +
        (isRoute(state.draft.type)
          ? " · " + count + " stops"
          : count
            ? " · Site selected"
            : ""));
  if (!error && state.draft && isBrush(state.draft.type))
    $("tip").textContent = {
      pan: "Drag to move the map",
      stamp: "Tap to place one stamp",
      paint: "Drag to paint · Hold Space to pan",
      erase: "Drag to erase from this layer",
      label: "Tap or drag to move this label",
    }[$("mode").value];
  if (!error && state.draft && state.draft.type === "realm")
    $("tip").textContent = "Tap or drag the map to move the Sultanate name";
  $("tip").classList.toggle("invalid", !!error);
  if ($("error")) $("error").textContent = error;
  if ($("undo"))
    $("undo").disabled =
      state.draft?.type === "realm" && !isCustomRealm(state.draft.realm)
        ? false
        : state.draft?.canUndo
          ? !state.draft.canUndo()
          : !count;
  if (state.draft?.type === "region" && $("campaign-strip")) {
    const stats = realmStats(state.draft.realm, state.entries);
    const added = state.draft.id ? 0 : state.draft.points.length;
    const used = stats.regionDabsThisSeason + added;
    const over = used > stats.allowance;
    $("campaign-strip").className = "campaign-strip" + (over ? " over" : "");
    $("campaign-strip").innerHTML =
      "<strong>" +
      esc(worldClock().label) +
      " · Army " +
      stats.army +
      "</strong> (+" +
      stats.supplyBonusPct +
      "% supply)<br>Seasonal conquest: <strong>" +
      used +
      " / " +
      stats.allowance +
      " dabs</strong>" +
      (over
        ? " · Over limit — build cities, roads or shipping lanes."
        : " · " +
          (stats.warCooldownMs > 0
            ? "War cooldown: " + formatDuration(stats.warCooldownMs)
            : "Campaign ready"));
  }
}
function go(id) {
  if (
    state.busy ||
    (state.draft && !confirm("Discard your unpublished changes?"))
  )
    return;
  state.draft = null;
  state.pendingLayers = [];
  history.pushState(null, "", "#" + id);
  render(true);
}
onpopstate = () => {
  state.draft = null;
  state.pendingLayers = [];
  render(true);
};
document.addEventListener("click", (e) => {
  const t = e.target.closest("nav [data-go],#panel [data-go],#era-clock");
  if (t) go(t.dataset.go);
});
function displayName(entry) {
  return (
    entry.name ||
    entry.meta?.title ||
    "Unnamed " + types[entry.type].toLowerCase() + " · " + entry.id.slice(-4)
  );
}
function list(items) {
  return items
    .map((e) =>
      row(
        e.type === "realm" ? "r" + e.realm : e.id,
        e.realm,
        displayName(e),
        types[e.type] + " · " + realmName(e.realm, state.entries),
      ),
    )
    .join("");
}
function story(e) {
  return (
    "<h2>" +
    esc(displayName(e)) +
    "</h2><small>Updated " +
    new Date(e.updated).toLocaleDateString() +
    (e.author ? " by " + esc(e.author) : "") +
    "</small><p class=prose>" +
    esc(e.lore) +
    "</p>" +
    (e.culture
      ? "<h3>Culture & traditions</h3><p class=prose>" + esc(e.culture) + "</p>"
      : "")
  );
}
const isRoute = (t) => ["road", "shipping"].includes(t);
function glyph(t) {
  return (
    icon(t) ||
    '<svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2">' +
      (t === "lore"
        ? '<path d="M4 7Q12 4 20 10Q28 4 36 7V33Q28 30 20 35Q12 30 4 33ZM20 10V35"/>'
        : '<path stroke="' +
          (t === "road" ? "#89572b" : "#196b74") +
          '" stroke-width="4" stroke-dasharray="' +
          (t === "road" ? "none" : "5 3") +
          '" d="M5 31C5 11 35 29 35 9"/><circle cx="5" cy="32" r="3"/><circle cx="35" cy="8" r="3"/>') +
      "</svg>"
  );
}
function render(focus = false) {
  let id = location.hash.slice(1) || "atlas",
    e = state.entries.find((v) => v.id === id);
  const profile = /^r([0-9]|[1-9][0-9])$/.test(id) || e?.type === "realm";
  const site = /^site\d+$/.test(id) && sites[Number(id.slice(4))];
  if (site) state.realm = site[2];
  if (profile) {
    state.realm = e?.realm ?? Number(id.slice(1));
    e = state.entries.find(
      (v) => v.realm === state.realm && v.type === "realm",
    );
  }
  if (e) state.realm = e.realm;
  const type =
    id === "terrain"
      ? "land"
      : id === "build"
        ? "city"
        : id === "lorebook"
          ? "lore"
          : id;
  const section = site
    ? "build"
    : id === "feed"
      ? "feed"
      : id === "rules"
        ? "rules"
        : id === "war" || id === "fleet"
          ? "war"
          : workspace(e?.type || type);
  for (let b of document.querySelectorAll("nav button"))
    b.setAttribute("aria-current", String(b.dataset.go === section));
  updateClock();
  feedback();
  map.update(state.entries, null);
  if (focus) panel.parentElement.scrollTop = 0;
  if (site) {
    const myRealm = getSession()?.realm;
    panel.innerHTML =
      "<small>" +
      esc(realmName(state.realm, state.entries)) +
      "</small><h2>Develop this site</h2><p>This tower is part of the original map. Give it a name and a purpose.</p>" +
      build
        .slice(0, 2)
        .map(
          (t) =>
            '<button class="row choice" data-new="' +
            t +
            '">' +
            glyph(t) +
            "Raise a " +
            types[t].toLowerCase() +
            "</button>",
        )
        .join("");
  } else if (profile || e) {
    if (focus && e?.points.length) map.focus(e.points[0]);
    const related = state.entries.filter(
      (v) => v.realm === state.realm && v.type !== "realm",
    );
    const myRealm = getSession()?.realm;
    panel.innerHTML =
      '<button class=back data-go="' +
      (profile ? "atlas" : e.type) +
      '">‹ ' +
      (profile ? "All realms" : plural[e.type]) +
      "</button><div class=heading>" +
      crest(state.realm) +
      '<button data-go="r' +
      state.realm +
      '">' +
      esc(realmName(state.realm, state.entries)) +
      "</button></div>" +
      (e
        ? story(e)
        : "<h2>Realm profile</h2><p>Introduce the ruler, the people and their customs.</p>") +
      "<div class=actions><button class=primary id=edit>" +
      (e ? "Edit " + types[e.type].toLowerCase() : "Write profile") +
      "</button><button id=share>Copy link</button>" +
      (profile && hasRealmKey(state.realm)
        ? "<button type=button id=realm-lock>" +
          (isRealmUnlocked(state.realm) ? "🔓 Lock realm" : "🔒 Unlock realm") +
          "</button>"
        : "") +
      "</div>" +
      (profile
        ? strengthCard(state.realm) +
          "<h3>Terrain</h3>" +
          list(related.filter((v) => isBrush(v.type))) +
          "<button class=back data-go=terrain>＋ Shape terrain</button><h3>Infrastructure</h3>" +
          list(related.filter((v) => build.includes(v.type))) +
          "<button class=back data-go=build>＋ Build here</button><h3>Lore & heroes</h3>" +
          list(related.filter((v) => book.includes(v.type))) +
          "<button class=back data-go=lorebook>＋ Add to the lore</button>"
        : "");
    $("edit").onclick = () => {
      const targetRealm = e ? e.realm : state.realm;
      const s = getSession();
      // If a signed-in ruler occupies the land containing this terrain/structure,
      // allow them to rename/edit it even if it was captured earlier.
      let occupiedByMe = false;
      if (
        e &&
        s &&
        Number.isInteger(s.realm) &&
        e.realm !== s.realm &&
        (isBrush(e.type) || ["city", "stronghold", "port"].includes(e.type)) &&
        e.points?.length
      ) {
        const pt = isBrush(e.type)
          ? e.style?.length === 9
            ? [e.style[7], e.style[8]]
            : e.points[Math.floor(e.points.length / 2)]
          : e.points[0];
        const ownership = buildOwnership(state.entries);
        occupiedByMe = ownerAt(pt[0], pt[1], ownership) === s.realm;
      }
      if (!occupiedByMe && !requireSessionRealm(targetRealm, "edit")) return;
      const authRealm = occupiedByMe ? s.realm : state.realm;
      if (!hasRealmKey(authRealm) || isRealmUnlocked(authRealm)) {
        edit(
          e
            ? occupiedByMe
              ? { ...e, realm: s.realm }
              : e
            : { realm: state.realm, type: "realm", points: [] },
        );
        return;
      }
      requireUnlock(authRealm, "edit").then((ok) => {
        if (ok)
          edit(
            e
              ? occupiedByMe
                ? { ...e, realm: s.realm }
                : e
              : { realm: state.realm, type: "realm", points: [] },
          );
      });
    };
    if ($("realm-lock")) {
      $("realm-lock").onclick = async () => {
        if (isRealmUnlocked(state.realm)) {
          lockRealm(state.realm);
          render();
        } else if (await requireUnlock(state.realm, "unlock")) {
          render();
        }
      };
    }
    $("share").onclick = async () => {
      try {
        await navigator.clipboard.writeText(shareUrl());
        $("share").textContent = "Copied";
      } catch {
        prompt("Share this link", shareUrl());
      }
    };
  } else if (id === "war") {
    renderWar({
      getSession,
      commandPanel,
      row,
      armyRankings,
      map,
      openLogin,
      go,
      requireUnlock,
      render,
      checkDeclaration,
      postRecord,
      edit,
      openLandFront,
    });
  } else if (id === "fleet") {
    renderFleet({
      getSession,
      inspectLanding,
      frontStatus,
      requireSessionRealm,
      requireUnlock,
      postRecord,
      edit,
      map,
      render,
      openLogin,
      displayName,
      go,
    });
  } else if (id === "rules") {
    renderRules();
  } else if (id === "feed") {
    const myRealm = getSession()?.realm;
    panel.innerHTML =
      "<small>Across " +
      allRealmIds(state.entries).length +
      " realms</small><h2>Chronicle</h2>" +
      (state.entries
        .map((v) =>
          row(
            v.type === "realm" ? "r" + v.realm : v.id,
            v.realm,
            displayName(v),
            types[v.type] + " · " + new Date(v.updated).toLocaleString(),
          ),
        )
        .join("") ||
        "<p>Published changes will appear here, most recent first.</p>");
  } else if (section === "terrain") {
    const layers = state.entries.filter((v) => isBrush(v.type));
    const adminLand = getSession()?.realm === 2 && isRealmUnlocked(2);
    panel.innerHTML =
      '<small>Terrain workshop</small><h2>Shape the world</h2><p>Choose a brush to start a layer. To claim new land or occupy territory, launch a ship from <strong>War → ⛵ Fleet</strong> and click <strong>Occupy land</strong> once it arrives.</p><div class="tools palette">' +
      Object.keys(brushes)
        .filter((t) => t !== "region" && (t !== "land" || adminLand))
        .map(
          (t) =>
            '<button data-new="' +
            t +
            '">' +
            swatch(t) +
            brushes[t] +
            "</button>",
        )
        .join("") +
      "</div>" +
      (!adminLand
        ? '<button type=button class=back id="unlock-land" style="font-size:12px">🔒 Admin: unlock land brush</button>'
        : "") +
      "<h3>Map layers · " +
      layers.length +
      "</h3>" +
      list(layers);
    if ($("unlock-land")) {
      $("unlock-land").onclick = async () => {
        const input = prompt(
          "Enter admin ruler password (Sultan of Hildegar):",
        );
        if (input === null) return;
        const ok = await verifyRealmKey(2, input);
        if (!ok) return alert("Incorrect admin password.");
        setSession({ realm: 2 });
        state.realm = 2;
        updateAccountButton();
        render();
      };
    }
  } else if (section === "build" || section === "lorebook") {
    const group = section === "build" ? build : book,
      items = state.entries.filter((v) => v.type === type);
    const myRealm = getSession()?.realm;
    panel.innerHTML =
      "<small>" +
      (section === "build" ? "Infrastructure" : "Lore & heroes") +
      "</small><h2>" +
      plural[type] +
      "</h2><div class=tools>" +
      group
        .map(
          (t) =>
            '<button aria-current="' +
            (t === type) +
            '" data-go="' +
            t +
            '">' +
            glyph(t) +
            types[t] +
            "</button>",
        )
        .join("") +
      '</div><button class="primary wide" data-new="' +
      type +
      '">＋ ' +
      {
        city: "Raise a city",
        stronghold: "Build a stronghold",
        port: "Establish a port",
        road: "Draw a road",
        shipping: "Chart a shipping lane",
        hero: "Introduce a hero",
        lore: "Write a story",
      }[type] +
      "</button><h3>All realms · " +
      items.length +
      "</h3>" +
      (list(items) ||
        "<p>" +
          (hints[type] ||
            (type === "hero"
              ? "Record a hero’s deeds and allegiance."
              : "Write a legend, a custom or a chapter of history.")) +
          "</p>");
  } else {
    const ids = allRealmIds(state.entries);
    const myRealm = getSession()?.realm;
    panel.innerHTML =
      "<small>World directory</small><h2>" +
      ids.length +
      ' realms</h2><button class="primary wide" id=new-kingdom>＋ Found a new kingdom</button><div style="height:14px"></div>' +
      ids
        .map((i) =>
          row(
            "r" + i,
            i,
            realmName(i, state.entries),
            state.entries.find((v) => v.realm === i && v.type === "realm")
              ?.name || "",
          ),
        )
        .join("");
    $("new-kingdom").onclick = () => {
      const id = nextRealmId(state.entries);
      if (id === null) return feedback("Maximum of 100 realms reached.");
      edit({
        realm: id,
        type: "realm",
        points: [],
        meta: {
          title: "",
          color: id % CREST_COLORS.length,
          emblem: id % EMBLEMS.length,
          size: 24,
          angle: 0,
        },
      });
    };
  }
  for (let b of panel.querySelectorAll("[data-new]"))
    b.onclick = () => {
      const s = getSession();
      if (!s || !Number.isInteger(s.realm)) return openLogin();
      const newType = b.dataset.new;
      if (["city", "stronghold", "port"].includes(newType)) {
        const cap = buildCaps(s.realm, state.entries)[newType];
        if (!cap.ok) {
          alert(
            types[newType] +
              " limit reached (" +
              cap.count +
              "/" +
              cap.max +
              ") for " +
              realmName(s.realm, state.entries) +
              ". Build roads, shipping lanes, or raise Trade Level to unlock more.",
          );
          return;
        }
      }
      edit({
        realm: s.realm,
        type: newType,
        points: site ? [site.slice(0, 2)] : [],
      });
    };
}

async function checkDeclaration(a, b) {
  const res = await api();
  if (!res.ok) throw Error("Cannot verify the war room.");
  const wars = parseWars(await res.json());
  if (
    wars.some(
      (w) =>
        !w.concluded &&
        ((w.attacker === a && w.defender === b) ||
          (w.attacker === b && w.defender === a)),
    )
  )
    throw Error("There is already a war or pending ceasefire with this realm.");
}

async function postRecord(record) {
  const res = await api({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(record),
  });
  if (!res.ok) throw Error("The fleet changed. Refreshing the landing.");
  const saved = await res.json();
  state.entries = [saved, ...state.entries.filter((e) => e.id !== saved.id)];
  return saved;
}

let refreshing = false;
async function refresh() {
  if (refreshing || state.busy || state.draft || panel.querySelector("form"))
    return;
  refreshing = true;
  const seq = state.revision;
  let next;
  try {
    const res = await api();
    if (!res.ok) throw Error();
    next = await res.json();
  } catch {
    $("status").textContent = "Offline · retrying";
    return;
  } finally {
    refreshing = false;
  }
  if (
    seq !== state.revision ||
    state.busy ||
    state.draft ||
    panel.querySelector("form")
  )
    return;
  $("status").textContent = "Connected";
  // Preserve the point arrays that key the terrain and ownership caches.
  const previous = new Map(state.entries.map((e) => [e.id, e]));
  const merged = next.map((e) => {
    const old = previous.get(e.id);
    return old && old.version === e.version && old.updated === e.updated
      ? old
      : e;
  });
  if (
    merged.length !== state.entries.length ||
    merged.some((e, i) => e !== state.entries[i])
  ) {
    state.entries = merged;
    render();
  }
  checkDiplomacyAlerts();
}
function updateClock() {
  const el = $("era-clock");
  if (!el) return;
  const c = worldClock();
  const active = parseWars(state.entries).filter((w) => w.active).length;
  el.textContent = (active ? "⚔ " : "") + c.label;
}

const { getSession, setSession, updateAccountButton, openLogin } =
  createAccount({ render });
const { edit, publishRecord } = createEditor({
  build,
  types,
  isRoute,
  hints,
  map,
  feedback,
  getSession,
  render,
  requireUnlock,
  go,
  finishOrder,
});
const { checkDiplomacyAlerts } = createDiplomacy({ getSession, go });
const { armyRankings, armyPanel, frontStatus, commandPanel, strengthCard } =
  createArmyViews({ row });
const { inspectLanding, openLandFront, tickFronts } = createFronts({
  render,
  requireUnlock,
  postRecord,
  map,
  armyRankings,
  armyPanel,
  getSession,
  frontStatus,
  publishRecord,
});
if ($("account-btn")) $("account-btn").onclick = openLogin;
{
  const initial = getSession();
  if (initial && Number.isInteger(initial.realm)) state.realm = initial.realm;
  updateAccountButton();
  if (!initial) openLogin();
}
render();
refresh();
setInterval(refresh, 8000);
setInterval(tickFronts, 1000);
setInterval(updateClock, 30000);
setInterval(() => {
  if (!state.draft && !state.busy && !document.hidden) {
    map.tickFleet();
    if (location.hash === "#fleet" && $("launch-ship") && !$("reinforcements"))
      render();
  }
}, 5000);
setInterval(async () => {
  if (state.draft || state.busy) return;
  const my = getSession()?.realm;
  const now = Date.now();
  const surface = geography(state.entries);
  const label = worldClock(now).label;
  for (const botId of allRealmIds(state.entries).slice(0, 8)) {
    if (state.draft || state.busy) break;
    if (botId === my) continue;
    if (!isRealmOfflineForBot(botId, state.entries, now)) continue;
    const action = decideBotAction(botId, state.entries, surface, now);
    if (!action) continue;
    const payload = buildBotPayload(botId, action, label);
    if (!payload) continue;
    try {
      const saved = await postRecord(payload);
      state.entries = state.entries.filter((v) => v.id !== saved.id);
      state.entries.unshift(saved);
      map.update(state.entries, null);
      break;
    } catch {
      // Skip transient conflict on this tick.
    }
  }
}, BOT_TICK_MS);
if (BUILD_VERSION) {
  const checkVersion = async () => {
    try {
      const r = await fetch("./version.json?t=" + Date.now(), {
        cache: "no-store",
      });
      if (!r.ok) return;
      const v = await r.json();
      if (
        v.build &&
        v.build !== BUILD_VERSION &&
        !state.draft &&
        !state.busy &&
        !panel.querySelector("form")
      ) {
        location.reload();
      }
    } catch {
      // Ignore offline/transient errors.
    }
  };
  setInterval(checkVersion, 60000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkVersion();
  });
}
