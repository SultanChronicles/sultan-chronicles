import {LAND_PREFIX,localDefense} from "./military.js";
import {landOrders} from "./fronts.js";
import { planLanding, readFront, setFront, progress } from "./fronts.js";
import { joinStroke } from "./relief.js";
import { controls, bindMaterials, defaults } from "./materials.js";
import { mountain } from "./summits.js";
import { brushes, isBrush, geography } from "./geography.js";
import { swatch } from "./landscape.js";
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
} from "./realms.js";
import {
  worldClock,
  formatDuration,
  parseWars,
  isAtWarWith,
  parseTreaties,
  activeTreatyBetween,
  TREATY_TYPES,
  TREATY_PREFIX,
  TREATY_OFFER_PREFIX,
  realmStats,
  buildCaps,
  findCapturedStructures,
  realmsShareBorder,
  buildOwnership,
  ownerAt,
  parseBattleLosses,
  computeBattle,
  parseWarScores,
  parseSurrender,
  SETTLEMENT_TYPES,
  VICTORY_POINTS,
  MAX_DABS_PER_STROKE,
  WAR_PREFIX,
  TRUCE_PREFIX,
  PEACE_PREFIX,
} from "./era.js";
import {
  hasRealmKey,
  isRealmUnlocked,
  verifyRealmKey,
  lockRealm,
} from "./keys.js";
import {
  SHIP_PREFIX,
  computeVoyage,
  parseShips,
  ambientTradeShips,
  nearbyEnemyShips,
  navalBattle,
  landedCrew,
  BATTLE_RADIUS,
  tradeStats,
} from "./fleet.js";
import {
  BOT_TICK_MS,
  isRealmOfflineForBot,
  decideBotAction,
  buildBotPayload,
} from "./bots.js";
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
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
function requireSessionRealm(targetRealm, action = "edit") {
  const s = getSession();
  if (!s || !Number.isInteger(s.realm)) {
    openLogin();
    return false;
  }
  if (Number.isInteger(targetRealm) && targetRealm !== s.realm) {
    alert(
      "Signed in as " +
        realmName(s.realm, entries) +
        ". Switch kingdom to " +
        action +
        " for " +
        realmName(targetRealm, entries) +
        ".",
    );
    return false;
  }
  return true;
}
async function requireUnlock(realmId, action = "edit") {
  if (!requireSessionRealm(realmId, action)) return false;
  if (!hasRealmKey(realmId) || isRealmUnlocked(realmId)) return true;
  const label = realmName(realmId, entries);
  const input = prompt("Enter the ruler key for " + label + " to " + action + ":");
  if (input === null) return false;
  const ok = await verifyRealmKey(realmId, input);
  if (!ok) alert("Incorrect ruler key for " + label + ".");
  return ok;
}
function crest(i) {
  return (
    '<svg width="34" height="39" viewBox="0 0 36 42"><path fill="#' +
    CREST_COLORS[realmColorIndex(i, entries)] +
    '" stroke="#edc888" stroke-width="2" d="M2 3Q18 6 34 3V21Q33 32 18 40Q3 32 2 21Z"/><text x="18" y="28" font-size="23" text-anchor="middle" fill="#ffe3a6">' +
    EMBLEMS[realmEmblemIndex(i, entries)] +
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
import { createMap } from "./map.js";
import { sites } from "./sites.js";
import { icon } from "./icons.js";
import { placementError } from "./terrain.js";
const $ = (id) => document.getElementById(id),
  panel = $("panel");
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
let entries = [],
  realm = 0,
  draft = null,
  pendingLayers = [],
  busy = false,
  revision = 0;
const map = createMap(names, go, feedback);
function feedback(error = "") {
  const count = draft?.points.length;
  $("tip").textContent =
    error ||
    (!draft || !hints[draft.type]
      ? ""
      : hints[draft.type] +
        (isRoute(draft.type)
          ? " · " + count + " stops"
          : count
            ? " · Site selected"
            : ""));
  if (!error && draft && isBrush(draft.type))
    $("tip").textContent = {
      pan: "Drag to move the map",
      stamp: "Tap to place one stamp",
      paint: "Drag to paint · Hold Space to pan",
      erase: "Drag to erase from this layer",
      label: "Tap or drag to move this label",
    }[$("mode").value];
  if (!error && draft && draft.type === "realm")
    $("tip").textContent = "Tap or drag the map to move the Sultanate name";
  $("tip").classList.toggle("invalid", !!error);
  if ($("error")) $("error").textContent = error;
  if ($("undo"))
    $("undo").disabled =
      draft?.type === "realm" && !isCustomRealm(draft.realm)
        ? false
        : draft?.canUndo
          ? !draft.canUndo()
          : !count;
  if (draft?.type === "region" && $("campaign-strip")) {
    const stats = realmStats(draft.realm, entries);
    const added = draft.id ? 0 : draft.points.length;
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
  if (busy || (draft && !confirm("Discard your unpublished changes?"))) return;
  draft = null;
  pendingLayers = [];
  history.pushState(null, "", "#" + id);
  render(true);
}
onpopstate = () => {
  draft = null;
  pendingLayers = [];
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
        types[e.type] + " · " + realmName(e.realm, entries),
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
    e = entries.find((v) => v.id === id);
  const profile = /^r([0-9]|[1-9][0-9])$/.test(id) || e?.type === "realm";
  const site = /^site\d+$/.test(id) && sites[Number(id.slice(4))];
  if (site) realm = site[2];
  if (profile) {
    realm = e?.realm ?? Number(id.slice(1));
    e = entries.find((v) => v.realm === realm && v.type === "realm");
  }
  if (e) realm = e.realm;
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
  map.update(entries, null);
  if (focus) panel.parentElement.scrollTop = 0;
  if (site) {
    const myRealm = getSession()?.realm;
    panel.innerHTML =
      "<small>" +
      esc(realmName(realm, entries)) +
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
    const related = entries.filter(
      (v) => v.realm === realm && v.type !== "realm",
    );
    const myRealm = getSession()?.realm;
    panel.innerHTML =
      '<button class=back data-go="' +
      (profile ? "atlas" : e.type) +
      '">‹ ' +
      (profile ? "All realms" : plural[e.type]) +
      "</button><div class=heading>" +
      crest(realm) +
      '<button data-go="r' +
      realm +
      '">' +
      esc(realmName(realm, entries)) +
      "</button></div>" +
      (e
        ? story(e)
        : "<h2>Realm profile</h2><p>Introduce the ruler, the people and their customs.</p>") +
      "<div class=actions><button class=primary id=edit>" +
      (e ? "Edit " + types[e.type].toLowerCase() : "Write profile") +
      "</button><button id=share>Copy link</button>" +
      (profile && hasRealmKey(realm)
        ? '<button type=button id=realm-lock>' +
          (isRealmUnlocked(realm) ? "🔓 Lock realm" : "🔒 Unlock realm") +
          "</button>"
        : "") +
      "</div>" +
      (profile
        ? strengthCard(realm) +
          "<h3>Terrain</h3>" +
          list(related.filter((v) => isBrush(v.type))) +
          "<button class=back data-go=terrain>＋ Shape terrain</button><h3>Infrastructure</h3>" +
          list(related.filter((v) => build.includes(v.type))) +
          "<button class=back data-go=build>＋ Build here</button><h3>Lore & heroes</h3>" +
          list(related.filter((v) => book.includes(v.type))) +
          "<button class=back data-go=lorebook>＋ Add to the lore</button>"
        : "");
    $("edit").onclick = () => {
      const targetRealm = e ? e.realm : realm;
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
        const ownership = buildOwnership(entries);
        occupiedByMe = ownerAt(pt[0], pt[1], ownership) === s.realm;
      }
      if (!occupiedByMe && !requireSessionRealm(targetRealm, "edit")) return;
      const authRealm = occupiedByMe ? s.realm : realm;
      if (!hasRealmKey(authRealm) || isRealmUnlocked(authRealm)) {
        edit(e ? (occupiedByMe ? { ...e, realm: s.realm } : e) : { realm, type: "realm", points: [] });
        return;
      }
      requireUnlock(authRealm, "edit").then((ok) => {
        if (ok) edit(e ? (occupiedByMe ? { ...e, realm: s.realm } : e) : { realm, type: "realm", points: [] });
      });
    };
    if ($("realm-lock")) {
      $("realm-lock").onclick = async () => {
        if (isRealmUnlocked(realm)) {
          lockRealm(realm);
          render();
        } else if (await requireUnlock(realm, "unlock")) {
          render();
        }
      };
    }
    $("share").onclick = async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        $("share").textContent = "Copied";
      } catch {
        prompt("Share this link", location.href);
      }
    };
  } else if (id === "war") {
    const clock = worldClock();
    const allWars = parseWars(entries);
    const ongoing = allWars.filter((w) => !w.concluded);
    const hasConflict = (a,b) => ongoing.some(w =>
      (w.attacker === a && w.defender === b) || (w.attacker === b && w.defender === a));
    const treaties = allWars.filter((w) => w.concluded);
    const pacts = parseTreaties(entries);
    const ids = allRealmIds(entries);
    const ranking = ids
      .map((i) => realmStats(i, entries))
      .sort((a, b) => b.army - a.army);
    const myRealm = getSession()?.realm;
    const myAlliances = Number.isInteger(myRealm)
      ? pacts.filter(
          (tr) =>
            !tr.pending &&
            tr.kind === "alliance" &&
            (tr.realmA === myRealm || tr.realmB === myRealm),
        )
      : [];
    const callToArmsList = [];
    for (const tr of myAlliances) {
      const allyId = tr.realmA === myRealm ? tr.realmB : tr.realmA;
      if (allyId === null) continue;
      for (const w of ongoing) {
        if (!w.active || (w.attacker !== allyId && w.defender !== allyId)) continue;
        const enemyId = w.attacker === allyId ? w.defender : w.attacker;
        if (
          enemyId !== null &&
          enemyId !== myRealm &&
          !hasConflict(myRealm, enemyId)
        ) {
          callToArmsList.push({ war: w, allyId, enemyId, treaty: tr });
        }
      }
    }
    const callToArmsMarkup = callToArmsList
      .map(
        (c) =>
          '<div class="treaty-item"><strong>📣 Call to Arms: ' +
          esc(c.war.title) +
          "</strong><small>Your ally <strong>" +
          esc(realmName(c.allyId, entries)) +
          "</strong> is at war with <strong>" +
          esc(realmName(c.enemyId, entries)) +
          '</strong>.</small><div class="actions" style="margin:0"><button type=button class=primary data-join-cta="' +
          c.war.id +
          '" data-cta-enemy="' +
          c.enemyId +
          '" data-cta-ally="' +
          c.allyId +
          '">⚔ Join war</button></div></div>',
      )
      .join("");
    panel.innerHTML =
      "<small>Early 1500s era</small><h2>War room & clock</h2>" +
      '<div class="war-clock-card"><div class="war-clock-head"><strong>' +
      esc(clock.label) +
      "</strong><span>" +
      esc(clock.month) +
      '</span></div><div class="war-progress"><div style="width:' +
      Math.round(clock.seasonProgress * 100) +
      '%"></div></div><div class="war-meta">Next season in ' +
      formatDuration(clock.nextSeasonMs) +
      " · 5 mins = 1 season (20 mins = 1 year)</div></div>" +
      '<div class="actions" style="margin:0 0 12px"><button class="primary" id="declare-war" style="flex:1">⚔ Declare war</button><button id="expand-land" style="flex:1">🏴 Expand</button><button id="sign-treaty" style="flex:1">📜 Treaty</button><button type=button data-go="fleet" style="flex:1">⛵ Fleet</button></div>' +
      '<p style="margin:-6px 0 10px;font-size:12px"><a href="./replay.html" style="color:var(--pine);font-weight:600">📼 Watch archived V1 replay →</a></p>' +
      (() => {
        const ms = entries.find((e) => e.id === "match-state");
        const ended = /\bEnded:\s*yes\b/i.test(ms?.lore || "");
        const votes = new Set(
          [...(ms?.lore || "").matchAll(/EndVote:\s*#(\d+)/g)].map((m) =>
            Number(m[1]),
          ),
        );
        const myVoted = Number.isInteger(myRealm) && votes.has(myRealm);
        const isAdmin = myRealm === 2;
        if (ended) {
          return (
            '<div class="strength-card" style="margin:6px 0 12px;border-color:#be9b60;background:#f8f1dc"><strong>🏁 Match concluded</strong><div class="actions" style="margin:8px 0 0;flex-wrap:wrap"><button type=button class=primary id="view-match-results">🏆 View Final Standings</button>' +
            (isAdmin
              ? '<button type=button id="restart-match">🔄 Restart match</button>'
              : "") +
            '<a href="./replay.html" style="padding:8px 12px;border:1px solid var(--rule);border-radius:5px;text-decoration:none;font-size:13px">📼 Replay</a></div></div>'
          );
        }
        return (
          '<div class="strength-card" style="margin:6px 0 12px"><strong>🏁 Match control</strong><small style="display:block;color:var(--muted);margin:2px 0 8px">' +
          votes.size +
          ' / 4 votes to end match</small><div class="actions" style="margin:0">' +
          '<button type=button id="vote-end-match">' +
          (myVoted ? "✓ Voted to end (" + votes.size + "/4)" : "🗳 Vote to end (" + votes.size + "/4)") +
          "</button>" +
          (isAdmin
            ? '<button type=button class=primary id="admin-end-match">🏁 End match now</button>'
            : "") +
          "</div></div>"
        );
      })() +
      commandPanel(myRealm) +
      (callToArmsMarkup ? "<h3>📣 Call to Arms</h3>" + callToArmsMarkup : "") +
      "<h3>Active wars · " +
      ongoing.filter((w) => w.active).length + " · Ceasefires · " + ongoing.filter(w => w.pendingTruce).length +
      "</h3>" +
      (ongoing
        .map((w) => {
          const att = realmName(w.attacker, entries);
          const def =
            w.defender !== null ? realmName(w.defender, entries) : "Unknown";
          const scores = parseWarScores(w);
          const attScore = scores.get(w.attacker) || 0;
          const defScore = w.defender !== null ? scores.get(w.defender) || 0 : 0;
          const surrender = parseSurrender(w, entries);
          const winner = surrender
            ? surrender.winner
            : attScore >= VICTORY_POINTS
              ? w.attacker
              : defScore >= VICTORY_POINTS
                ? w.defender
                : null;
          return (
            '<div class="war-item"><strong>' +
            esc(w.title) +
            "</strong><small>" +
            esc(att) +
            " (" +
            attScore +
            "/" +
            VICTORY_POINTS +
            " WP) vs " +
            esc(def) +
            " (" +
            defScore +
            "/" +
            VICTORY_POINTS +
            " WP)" +
            (surrender
              ? " · 🏳 " +
                esc(realmName(surrender.loser, entries)) +
                " surrendered (" +
                surrender.citiesLost +
                "/" +
                surrender.startingCities +
                " cities lost, " +
                Math.round((surrender.casualties / surrender.startingArmy) * 100) +
                "% casualties)"
              : w.pendingTruce
              ? " · ⏳ Ceasefire — awaiting " +
                esc(
                  realmName(
                    w.proposedBy === w.attacker ? w.defender : w.attacker,
                    entries,
                  ),
                )
              : w.remainingMs > 0
                ? " · Cooldown: " + formatDuration(w.remainingMs)
                : " · Campaign ready") +
            '</small><div class="actions" style="margin:0">' +
            (winner !== null && myRealm === winner
              ? '<button type=button class=primary data-victory="' +
                w.id +
                '">🏆 Claim victory</button>'
              : "") +
            (w.pendingTruce
              ? myRealm ===
                (w.proposedBy === w.attacker ? w.defender : w.attacker)
                ? '<button type=button class=primary data-accept-peace="' +
                  w.id +
                  '">✅ Accept peace</button><button type=button data-reject-peace="' +
                  w.id +
                  '">❌ Reject</button>'
                : ""
              : myRealm !== w.attacker && myRealm !== w.defender ? ""
              : '<button type=button data-go="fleet">Fleet</button><button type=button data-conquer="' +
                w.id +
                '">Land front</button><button type=button data-peace="' +
                w.id +
                '">🕊 Offer peace</button>') +
            (!w.pendingTruce &&
            (myRealm === w.attacker || myRealm === w.defender)
              ? (() => {
                  const enemyId =
                    myRealm === w.attacker ? w.defender : w.attacker;
                  return myAlliances
                    .map((tr) =>
                      tr.realmA === myRealm ? tr.realmB : tr.realmA,
                    )
                    .filter(
                      (allyId) =>
                        allyId !== null &&
                        enemyId !== null &&
                        allyId !== enemyId &&
                        !hasConflict(allyId, enemyId),
                    )
                    .map(
                      (allyId) =>
                        '<button type=button data-call-ally="' +
                        w.id +
                        '" data-ally-id="' +
                        allyId +
                        '">📣 Call ' +
                        esc(realmName(allyId, entries)) +
                        "</button>",
                    )
                    .join("");
                })()
              : "") +
            '<button type=button data-go="' +
            w.id +
            '">Read</button></div></div>'
          );
        })
        .join("") ||
        "<p>No active wars. Build cities, roads, and shipping lanes to raise your armies.</p>") +
      (treaties.length
        ? "<h3>Peace treaties · " +
          treaties.length +
          "</h3>" +
          treaties
            .map((w) => {
              const att = realmName(w.attacker, entries);
              const def =
                w.defender !== null
                  ? realmName(w.defender, entries)
                  : "Unknown";
              return row(
                w.id,
                w.attacker,
                w.title,
                "Peace treaty · " + att + " & " + def,
              );
            })
            .join("")
        : "") +
      "<h3>Treaties · " +
      pacts.length +
      "</h3>" +
      (pacts
        .map((tr) => {
          const a = realmName(tr.realmA, entries);
          const b = tr.realmB !== null ? realmName(tr.realmB, entries) : "All";
          return (
            '<div class="treaty-item"><strong>' +
            (tr.pending ? "⏳ " : "") +
            esc(tr.title) +
            "</strong><small>" +
            esc(tr.label) +
            " · " +
            esc(a) +
            " & " +
            esc(b) +
            (tr.pending
              ? " · Awaiting " + esc(b)
              : tr.expired
                ? " · Expired"
                : " · " + formatDuration(tr.remainingMs) + " left") +
            '<br><span class="buff">' +
            esc(tr.buff) +
            '</span> · <span class="debuff">' +
            esc(tr.debuff) +
            '</span></small><div class="actions" style="margin:0">' +
            (tr.pending
              ? myRealm === tr.realmB
                ? '<button type=button class=primary data-accept-treaty="' +
                  tr.id +
                  '">✅ Accept</button><button type=button data-reject-treaty="' +
                  tr.id +
                  '">❌ Reject</button>'
                : myRealm === tr.realmA
                  ? '<button type=button data-reject-treaty="' +
                    tr.id +
                    '">Withdraw</button>'
                  : ""
              : myRealm === tr.realmA || myRealm === tr.realmB
                ? '<button type=button data-revoke="' +
                  tr.id +
                  '">Revoke</button>'
                : "") +
            '<button type=button data-go="' +
            tr.id +
            '">Read</button></div></div>'
          );
        })
        .join("") ||
        "<p>No treaties signed yet. Add as many trade, peace, alliance, or tribute treaties as you like.</p>") +
      "<h3>Realm strength</h3>" +
      '<div id="army-rankings">' + armyRankings(ranking) + '</div>';
    for(const b of panel.querySelectorAll("[data-focus-front]")) b.onclick=()=>{
      const order=[...landOrders(entries),...parseShips(entries)].find(o=>o.id===b.dataset.focusFront);
      if(order)map.focus(order.end);
    };
    $("sign-treaty").onclick = () => {
      const first = getSession()?.realm;
      if (!Number.isInteger(first)) return openLogin();
      const options = ids
        .map(
          (i) =>
            '<option value="' + i + '">' + esc(realmName(i, entries)) + "</option>",
        )
        .join("");
      const kindOptions = Object.entries(TREATY_TYPES)
        .map(
          ([k, v]) =>
            '<option value="' +
            k +
            '">' +
            esc(v.label) +
            " (" +
            esc(v.buff) +
            " / " +
            esc(v.debuff) +
            ")</option>",
        )
        .join("");
      const myRealm = getSession()?.realm;
    panel.innerHTML =
        '<form id="treaty-form"><button type=button id="treaty-cancel" class=back>‹ War room</button><h2>Sign treaty</h2>' +
        "<p>Both realms receive the treaty effects once the partner accepts.</p>" +
        "<label>First realm<select id=treaty-a>" +
        options +
        "</select></label><label>Partner realm<select id=treaty-b>" +
        options +
        "</select></label><label>Treaty type<select id=treaty-kind>" +
        kindOptions +
        '</select></label>' +
        '<label>Army transfer <output id=treaty-army-out>0</output><input id=treaty-army type=range min=-300 max=300 step=10 value=0></label>' +
        '<label>Supply exchange <output id=treaty-supply-out>0%</output><input id=treaty-supply type=range min=-50 max=50 step=5 value=0></label>' +
        '<label>Duration <output id=treaty-dur-out>4 seasons (1 yr)</output><input id=treaty-dur type=range min=1 max=12 step=1 value=4></label>' +
        '<p id=treaty-exchange-preview style="font-size:12px;opacity:.85;margin:-4px 0 8px">Using preset treaty buffs/debuffs. Move sliders to set a custom army/supply swap.</p>' +
        '<label>Treaty name<input required maxlength=90 id=treaty-title placeholder="e.g. Strait Trade Accord"></label>' +
        '<label>Terms (optional)<textarea rows=3 id=treaty-notes placeholder="Conditions, borders, tariffs, or pledges."></textarea></label>' +
        '<div id=error role=alert></div><div class=actions><button class=primary>📜 Send offer</button></div></form>';
      $("treaty-a").value = first;
      $("treaty-a").disabled = true;
      $("treaty-b").value = ids.find((i) => i !== first) ?? first;
      const updateTreatyPreview = () => {
        const sendArmy = Number($("treaty-army").value);
        const recvSupply = Number($("treaty-supply").value);
        const nameA = realmName(Number($("treaty-a").value), entries);
        const nameB = realmName(Number($("treaty-b").value), entries);
        const fmt = (n, u) => (n > 0 ? "+" + n + u : n + u);
        $("treaty-army-out").textContent =
          sendArmy > 0
            ? "Send " + sendArmy
            : sendArmy < 0
              ? "Receive " + Math.abs(sendArmy)
              : "0";
        $("treaty-supply-out").textContent =
          recvSupply > 0
            ? "Receive " + recvSupply + "%"
            : recvSupply < 0
              ? "Send " + Math.abs(recvSupply) + "%"
              : "0%";
        if (!sendArmy && !recvSupply) {
          $("treaty-exchange-preview").textContent =
            "Using preset treaty buffs/debuffs. Move sliders to set a custom army/supply swap.";
        } else {
          $("treaty-exchange-preview").textContent =
            nameA +
            ": " +
            fmt(-sendArmy, " army") +
            ", " +
            fmt(recvSupply, "% supply") +
            " · " +
            nameB +
            ": " +
            fmt(sendArmy, " army") +
            ", " +
            fmt(-recvSupply, "% supply");
        }
      };
      $("treaty-army").oninput = updateTreatyPreview;
      $("treaty-supply").oninput = updateTreatyPreview;
      $("treaty-dur").oninput = () => {
        const s = Number($("treaty-dur").value);
        $("treaty-dur-out").textContent =
          s + " season" + (s === 1 ? "" : "s") + " (" + formatDuration(s * 5 * 60000) + ")";
      };
      $("treaty-a").onchange = updateTreatyPreview;
      $("treaty-b").onchange = updateTreatyPreview;
      $("treaty-cancel").onclick = () => go("war");
      $("treaty-form").onsubmit = async (ev) => {
        ev.preventDefault();
        if (busy) return;
        const a = Number($("treaty-a").value);
        const b = Number($("treaty-b").value);
        if (a === b) {
          $("error").textContent = "Choose a different partner realm.";
          return;
        }
        if (!(await requireUnlock(a, "sign this treaty"))) return;
        const kind = $("treaty-kind").value;
        const info = TREATY_TYPES[kind];
        const sendArmy = Number($("treaty-army").value);
        const recvSupply = Number($("treaty-supply").value);
        const durSeasons = Number($("treaty-dur").value) || 4;
        const hasExchange = sendArmy !== 0 || recvSupply !== 0;
        const exchangeLine = hasExchange
          ? "\nExchange: armyA=" +
            -sendArmy +
            " supplyA=" +
            recvSupply +
            " armyB=" +
            sendArmy +
            " supplyB=" +
            -recvSupply
          : "";
        const title = $("treaty-title").value.trim();
        const notes = $("treaty-notes").value.trim();
        busy = true;
        revision++;
        try {
          const res = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              realm: a,
              type: "lore",
              name: TREATY_OFFER_PREFIX + title,
              author: "",
              lore:
                "Signed in " +
                worldClock().label +
                "\nTreaty type: " +
                kind +
                " (" +
                info.label +
                ")\nPartner realm #" +
                b +
                " (" +
                realmName(b, entries) +
                ")\nBuff: " +
                info.buff +
                "\nDebuff: " +
                info.debuff +
                "\nDurationSeasons: " +
                durSeasons +
                exchangeLine +
                (notes ? "\n\n" + notes : ""),
              culture: "",
              points: [],
            }),
          });
          const saved = await res.json();
          if (!res.ok) throw Error(saved.error || "Could not sign treaty.");
          entries = [saved, ...entries];
          busy = false;
          go("war");
        } catch (err) {
          $("error").textContent = err.message;
        } finally {
          busy = false;
        }
      };
    };
    for (const btn of panel.querySelectorAll("[data-accept-treaty]")) {
      btn.onclick = async () => {
        const tr = pacts.find((p) => p.id === btn.dataset.acceptTreaty);
        if (!tr) return;
        const s = getSession();
        if (!s || !Number.isInteger(s.realm)) return openLogin();
        if (s.realm !== tr.realmB) {
          alert(
            "Only " +
              realmName(tr.realmB, entries) +
              " can accept this treaty offer.",
          );
          return;
        }
        if (!(await requireUnlock(s.realm, "accept treaty"))) return;
        busy = true;
        revision++;
        try {
          const res = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...tr.entry,
              name: TREATY_PREFIX + tr.title,
              lore:
                tr.entry.lore +
                "\nAccepted by " +
                realmName(s.realm, entries) +
                " in " +
                worldClock().label +
                ".",
            }),
          });
          const saved = await res.json();
          if (!res.ok) throw Error(saved.error || "Could not accept treaty.");
          entries = entries.filter((v) => v.id !== saved.id);
          entries = [saved, ...entries];
          busy = false;
          render();
        } catch (err) {
          alert(err.message);
        } finally {
          busy = false;
        }
      };
    }
    for (const btn of panel.querySelectorAll("[data-reject-treaty]")) {
      btn.onclick = async () => {
        const tr = pacts.find((p) => p.id === btn.dataset.rejectTreaty);
        if (!tr) return;
        const s = getSession();
        if (!s || !Number.isInteger(s.realm)) return openLogin();
        if (s.realm !== tr.realmB) {
          alert(
            "Only " +
              realmName(tr.realmB, entries) +
              " can reject this treaty offer.",
          );
          return;
        }
        if (!(await requireUnlock(s.realm, "reject treaty"))) return;
        if (!confirm("Reject treaty offer '" + tr.title + "'?")) return;
        busy = true;
        revision++;
        try {
          const res = await fetch("/api", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: tr.id, version: tr.entry.version }),
          });
          if (!res.ok) throw Error("Could not reject treaty.");
          entries = entries.filter((v) => v.id !== tr.id);
          busy = false;
          render();
        } catch (err) {
          alert(err.message);
        } finally {
          busy = false;
        }
      };
    }
    for (const btn of panel.querySelectorAll("[data-revoke]")) {
      btn.onclick = async () => {
        const tr = pacts.find((p) => p.id === btn.dataset.revoke);
        if (!tr || !confirm("Revoke treaty '" + tr.title + "'?")) return;
        if (!(await requireUnlock(tr.realmA, "revoke this treaty"))) return;
        busy = true;
        revision++;
        try {
          const res = await fetch("/api", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: tr.id, version: tr.entry.version }),
          });
          const saved = await res.json();
          if (!res.ok) throw Error(saved.error || "Could not revoke treaty.");
          entries = entries.filter((v) => v.id !== tr.id);
          busy = false;
          render();
        } catch (err) {
          alert(err.message);
        } finally {
          busy = false;
        }
      };
    }
    for (const btn of panel.querySelectorAll("[data-join-cta]")) {
      btn.onclick = async () => {
        const s = getSession();
        if (!s || !Number.isInteger(s.realm)) return openLogin();
        const w = ongoing.find((x) => x.id === btn.dataset.joinCta);
        const enemyId = Number(btn.dataset.ctaEnemy);
        const allyId = Number(btn.dataset.ctaAlly);
        if (!w || !Number.isInteger(enemyId)) return;
        if (!(await requireUnlock(s.realm, "join your ally's war"))) return;
        busy = true;
        revision++;
        try {
          await checkDeclaration(s.realm, enemyId);
          const res = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              realm: s.realm,
              type: "lore",
              name: WAR_PREFIX + w.title + " (Allied)",
              author: "",
              lore:
                "Joined via Call to Arms in " +
                worldClock().label +
                "\nTarget realm #" +
                enemyId +
                " (" +
                realmName(enemyId, entries) +
                ")\nHonoring alliance with #" +
                allyId +
                " (" +
                realmName(allyId, entries) +
                ")",
              culture: "",
              points: [],
            }),
          });
          if (!res.ok) throw Error("Could not join war.");
          const saved = await res.json();
          entries = entries.filter((v) => v.id !== saved.id);
          entries = [saved, ...entries];
          busy = false;
          render();
        } catch (err) {
          alert(err.message);
        } finally {
          busy = false;
        }
      };
    }
    for (const btn of panel.querySelectorAll("[data-call-ally]")) {
      btn.onclick = async () => {
        const w = ongoing.find((x) => x.id === btn.dataset.callAlly);
        const allyId = Number(btn.dataset.allyId);
        if (!w || !Number.isInteger(allyId)) return;
        const my = getSession()?.realm;
        if (!Number.isInteger(my)) return openLogin();
        if (!(await requireUnlock(my, "send a Call to Arms"))) return;
        busy = true;
        revision++;
        try {
          const res = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...w.entry,
              lore:
                (w.entry.lore || "") +
                "\nCallToArms: #" +
                allyId +
                " from #" +
                my +
                " (" +
                worldClock().label +
                ")",
            }),
          });
          if (!res.ok) throw Error("Could not send Call to Arms.");
          const saved = await res.json();
          entries = entries.filter((v) => v.id !== saved.id);
          entries = [saved, ...entries];
          busy = false;
          alert(
            "Call to Arms sent to " + realmName(allyId, entries) + "!",
          );
          render();
        } catch (err) {
          alert(err.message);
        } finally {
          busy = false;
        }
      };
    }
    const showMatchSummary = () => {
      const ownership = buildOwnership(entries);
      let totalLandPx = 0;
      const landByRealm = new Map();
      for (const [rid, rows] of ownership.entries()) {
        let px = 0;
        for (const row of rows) {
          if (!row?.length) continue;
          for (let k = 0; k < row.length; k += 2) px += (row[k + 1] ?? row[k]) - row[k];
        }
        landByRealm.set(rid, px);
        totalLandPx += px;
      }
      const warsWon = new Map();
      for (const w of parseWars(entries)) {
        if (!w.concluded) continue;
        const m = (w.entry?.lore || "").match(/Settlement:\s*\w+\s+winner\s+#(\d+)/);
        if (m) {
          const id = Number(m[1]);
          warsWon.set(id, (warsWon.get(id) || 0) + 1);
        }
      }
      const rows = allRealmIds(entries)
        .map((id) => {
          const st = realmStats(id, entries);
          const px = landByRealm.get(id) || 0;
          const pct = totalLandPx ? Math.round((px / totalLandPx) * 1000) / 10 : 0;
          const won = warsWon.get(id) || 0;
          const score = Math.round(pct * 10 + st.army / 40 + st.cities * 25 + won * 60);
          return {
            id,
            name: realmName(id, entries),
            pct,
            army: st.army,
            cities: st.cities,
            forts: st.strongholds,
            ports: st.ports,
            won,
            treaties: st.treaties.length,
            score,
          };
        })
        .sort((a, b) => b.score - a.score);
      const medals = ["🥇", "🥈", "🥉"];
      const podium = rows
        .slice(0, 3)
        .map(
          (r, i) =>
            '<div class="podium-card podium-' +
            (i + 1) +
            '"><span class="podium-medal">' +
            medals[i] +
            "</span><strong>" +
            esc(r.name) +
            "</strong><small>" +
            r.pct +
            "% land · " +
            r.army +
            " army · " +
            r.won +
            " wins</small></div>",
        )
        .join("");
      const table = rows
        .map(
          (r, i) =>
            "<tr><td>#" +
            (i + 1) +
            "</td><td><strong>" +
            esc(r.name) +
            "</strong></td><td>" +
            r.pct +
            "%</td><td>" +
            r.army +
            "</td><td>" +
            r.cities +
            "/" +
            r.forts +
            "/" +
            r.ports +
            "</td><td>" +
            r.won +
            "</td></tr>",
        )
        .join("");
      panel.innerHTML =
        '<button class=back data-go="war">‹ War room</button><small>Final Results</small><h2>🏆 Match Standings</h2>' +
        '<div class="podium-grid">' +
        podium +
        "</div>" +
        '<table class="rules-table"><thead><tr><th>#</th><th>Realm</th><th>Land</th><th>Army</th><th>C/F/P</th><th>Wins</th></tr></thead><tbody>' +
        table +
        '</tbody></table><div class="actions" style="flex-wrap:wrap"><a class="primary" href="./replay.html" style="padding:10px 14px;border-radius:6px;text-decoration:none;background:var(--pine);color:#fff">📼 Watch Full Replay</a>' +
        (getSession()?.realm === 2
          ? '<button type=button id="summary-restart-match">🔄 Restart match</button>'
          : "") +
        "</div>";
      if ($("summary-restart-match")) {
        $("summary-restart-match").onclick = restartMatch;
      }
    };
    const restartMatch = async () => {
      const s = getSession();
      if (!s || s.realm !== 2) return alert("Only the admin (Sultan of Hildegar) can restart the match.");
      if (!confirm("Restart the match for everyone? This clears the end-match vote/results and reopens play.")) return;
      const existing = entries.find((e) => e.id === "match-state");
      if (!existing) return render();
      try {
        const res = await fetch("/api", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: existing.id, version: existing.version }),
        });
        if (!res.ok) throw Error("Could not restart match.");
        entries = entries.filter((v) => v.id !== existing.id);
        render();
      } catch (err) {
        alert(err.message);
      }
    };
    const saveMatchState = async (endNow = false) => {
      const s = getSession();
      if (!s || !Number.isInteger(s.realm)) return openLogin();
      const existing = entries.find((e) => e.id === "match-state");
      const curLore = existing?.lore || "";
      const votes = new Set(
        [...curLore.matchAll(/EndVote:\s*#(\d+)/g)].map((m) => Number(m[1])),
      );
      if (!endNow) votes.add(s.realm);
      const concluded = endNow || votes.size >= 4;
      const nextLore =
        [...votes].map((id) => "EndVote: #" + id).join("\n") +
        (concluded ? "\nEnded: yes\nEndedAt: " + worldClock().label : "");
      try {
        const res = await fetch("/api", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: "match-state",
            realm: s.realm,
            type: "lore",
            name: concluded ? "🏁 Match Concluded" : "🗳 End Match Vote",
            author: "",
            culture: "",
            lore: nextLore.trim(),
            points: [],
            ...(existing ? { version: existing.version } : {}),
          }),
        });
        if (!res.ok) throw Error("Could not update match state.");
        const saved = await res.json();
        entries = entries.filter((v) => v.id !== saved.id);
        entries.unshift(saved);
        if (concluded) showMatchSummary();
        else render();
      } catch (err) {
        alert(err.message);
      }
    };
    if ($("view-match-results")) $("view-match-results").onclick = showMatchSummary;
    if ($("restart-match")) $("restart-match").onclick = restartMatch;
    if ($("vote-end-match")) $("vote-end-match").onclick = () => saveMatchState(false);
    if ($("admin-end-match"))
      $("admin-end-match").onclick = () => {
        if (confirm("End the match for everyone now and show the winner & standings?")) {
          saveMatchState(true);
        }
      };
    for (const btn of panel.querySelectorAll("[data-defend-front]")) {
      btn.onclick = async () => {
        const s = getSession();
        if (!s || !Number.isInteger(s.realm)) return openLogin();
        const order = [...landOrders(entries), ...parseShips(entries)].find(
          (o) => o.id === btn.dataset.defendFront,
        );
        const f = order && readFront(order);
        if (!order || !f || f.enemy !== s.realm) return;
        const avail = realmStats(s.realm, entries).army;
        if (avail <= 0) return alert("No available troops left at home.");
        const raw = prompt(
          "Send defenders to reinforce this front (1 – " + avail + " available):",
          String(Math.min(avail, Math.max(50, Math.round(avail / 4)))),
        );
        const amt = Math.floor(Number(raw));
        if (!amt || amt < 1 || amt > avail) return;
        if (!(await requireUnlock(s.realm, "reinforce defense"))) return;
        const nextFront = { ...f, defenders: f.defenders + amt };
        try {
          const saved = await postRecord(
            setFront(
              order.entry,
              nextFront,
              order.troops,
              "Defense reinforced (+" + amt + ")",
            ),
          );
          entries = entries.filter((v) => v.id !== saved.id);
          entries.unshift(saved);
          render();
        } catch (err) {
          alert(err.message);
        }
      };
    }
    for (const btn of panel.querySelectorAll("[data-boost-front]")) {
      btn.onclick = async () => {
        const s = getSession();
        if (!s || !Number.isInteger(s.realm)) return openLogin();
        const order = [...landOrders(entries), ...parseShips(entries)].find(
          (o) => o.id === btn.dataset.boostFront,
        );
        const f = order && readFront(order);
        if (!order || !f || order.realm !== s.realm) return;
        const avail = realmStats(s.realm, entries).army;
        if (avail <= 0) return alert("No available troops left at home.");
        const raw = prompt(
          "Send reinforcements to this offensive (1 – " + avail + " available):",
          String(Math.min(avail, Math.max(50, Math.round(avail / 4)))),
        );
        const amt = Math.floor(Number(raw));
        if (!amt || amt < 1 || amt > avail) return;
        if (!(await requireUnlock(s.realm, "reinforce offensive"))) return;
        try {
          const saved = await postRecord(
            landedCrew(
              order.entry,
              order.troops + amt,
              "Reinforced (+" + amt + ")",
            ),
          );
          entries = entries.filter((v) => v.id !== saved.id);
          entries.unshift(saved);
          render();
        } catch (err) {
          alert(err.message);
        }
      };
    }
    $("expand-land").onclick = async () => {
      const s = getSession();
      if (!s || !Number.isInteger(s.realm)) return openLogin();
      if (!(await requireUnlock(s.realm, "expand your territory"))) return;
      realm = s.realm;
      edit({
        realm: s.realm,
        type: "region",
        points: [],
        claimUnclaimed: true,
      });
    };
    $("declare-war").onclick = () => {
      const attacker = getSession()?.realm;
      if (!Number.isInteger(attacker)) return openLogin();
      const options = ids
        .map(
          (i) =>
            '<option value="' + i + '">' + esc(realmName(i, entries)) + "</option>",
        )
        .join("");
      const myRealm = getSession()?.realm;
    panel.innerHTML =
        '<form id="war-form"><button type=button id="war-cancel" class=back>‹ War room</button><h2>Declare war</h2>' +
        '<p>For a naval attack, choose Fleet → Occupy land after docking. Select a point on a shared border to launch a land front.</p>' +
        "<label>Attacker<select id=war-attacker>" +
        options +
        "</select></label><label>Target realm<select id=war-defender>" +
        options +
        '</select></label><label>War name<input required maxlength=90 id=war-title placeholder="e.g. War of the Strait"></label>' +
        '<label>Casus belli / terms<textarea rows=4 required id=war-notes placeholder="State why war is declared and what territory is claimed."></textarea></label>' +
        '<div id=error role=alert></div><div class=actions><button class=primary>Publish declaration</button></div></form>';
      $("war-attacker").value = attacker;
      $("war-attacker").disabled = true;
      $("war-defender").value = ids.find((i) => i !== attacker) ?? attacker;
      $("war-cancel").onclick = () => go("war");
      $("war-form").onsubmit = async (ev) => {
        ev.preventDefault();
        if (busy) return;
        const att = Number($("war-attacker").value);
        const def = Number($("war-defender").value);
        if (att === def) {
          $("error").textContent = "Choose a different target realm.";
          return;
        }
        if (hasConflict(att,def)) {
          $("error").textContent = "There is already a war or pending ceasefire with this realm.";
          return;
        }
        const activeTreaty = activeTreatyBetween(att, def, entries);
        if (activeTreaty) {
          $("error").textContent =
            "Cannot declare war on " +
            realmName(def, entries) +
            " while \"" +
            activeTreaty.title +
            "\" is active (" +
            formatDuration(activeTreaty.remainingMs) +
            " left).";
          return;
        }
        if (!(await requireUnlock(att, "declare war"))) return;
        const title = $("war-title").value.trim();
        const notes = $("war-notes").value.trim();
        const stats = realmStats(att, entries);
        busy = true;
        revision++;
        try {
          await checkDeclaration(att, def);
          const res = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              realm: att,
              type: "lore",
              name: WAR_PREFIX + title,
              author: "",
              lore:
                "Declared in " +
                worldClock().label +
                "\nTarget realm #" +
                def +
                " (" +
                realmName(def, entries) +
                ")\nAttacker army: " +
                stats.army +
                " available\n\n" +
                notes,
              culture: "",
              points: [],
            }),
          });
          const saved = await res.json();
          if (!res.ok) throw Error(saved.error || "Could not declare war.");
          entries = [saved, ...entries];
          busy = false;
          go("war");
        } catch (err) {
          $("error").textContent = err.message;
        } finally {
          busy = false;
        }
      };
    };
    for (const btn of panel.querySelectorAll("[data-conquer]")) {
      btn.onclick = () => {
        const war = allWars.find((w) => w.id === btn.dataset.conquer);
        if (!war) return;
        const s = getSession();
        if (!s || !Number.isInteger(s.realm)) return openLogin();
        if (s.realm !== war.attacker && s.realm !== war.defender) {
          alert(
            "Only " +
              realmName(war.attacker, entries) +
              (war.defender !== null
                ? " or " + realmName(war.defender, entries)
                : "") +
              " can launch this offensive.",
          );
          return;
        }
        const enemyRealm =
          s.realm === war.attacker ? war.defender : war.attacker;
        const ownership = buildOwnership(entries);
        const borders =
          enemyRealm !== null && realmsShareBorder(s.realm, enemyRealm, ownership);
        if (!borders) return alert("No shared land border. Use Fleet to send a landing force.");
        const openConquest = () => {
          realm = s.realm;
          openLandFront(war,realm,enemyRealm);
        };
        if (hasRealmKey(s.realm) && !isRealmUnlocked(s.realm)) {
          requireUnlock(s.realm, "launch an offensive").then((ok) => {
            if (ok) openConquest();
          });
          return;
        }
        openConquest();
      };
    }
    for (const btn of panel.querySelectorAll("[data-peace]")) {
      btn.onclick = () => {
        const war = allWars.find((w) => w.id === btn.dataset.peace);
        if (!war) return;
        const att = realmName(war.attacker, entries);
        const def =
          war.defender !== null ? realmName(war.defender, entries) : "Opponent";
        const myRealm = getSession()?.realm;
    panel.innerHTML =
          '<form id="peace-form"><button type=button id="peace-cancel" class=back>‹ War room</button><h2>Offer peace treaty</h2>' +
          "<p>Sending a treaty for <strong>" +
          esc(war.title) +
          "</strong> (" +
          esc(att) +
          " vs " +
          esc(def) +
          ") triggers an immediate <strong>ceasefire</strong> — neither side can attack until the other party accepts or rejects it.</p>" +
          "<label>Proposed outcome<select id=peace-outcome>" +
          "<option>White peace</option>" +
          "<option>" +
          esc(att) +
          " victory</option>" +
          "<option>" +
          esc(def) +
          " victory</option>" +
          "<option>Truce / border treaty</option>" +
          "</select></label>" +
          '<label>Treaty terms (optional)<textarea rows=4 id=peace-terms placeholder="e.g. Border set at the northern river."></textarea></label>' +
          '<div id=error role=alert></div><div class=actions><button class=primary>🕊 Send peace offer</button></div></form>';
        $("peace-cancel").onclick = () => go("war");
        $("peace-form").onsubmit = async (ev) => {
          ev.preventDefault();
          if (busy) return;
          const outcome = $("peace-outcome").value;
          const terms = $("peace-terms").value.trim();
          const e = war.entry;
          const s = getSession();
          if (!s || !Number.isInteger(s.realm)) return openLogin();
          if (s.realm !== war.attacker && s.realm !== war.defender) {
            $("error").textContent =
              "Only " + att + " or " + def + " can offer peace.";
            return;
          }
          if (!(await requireUnlock(s.realm, "offer peace"))) return;
          busy = true;
          revision++;
          try {
            const res = await fetch("/api", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...e,
                name: TRUCE_PREFIX + war.title,
                lore:
                  e.lore +
                  "\n\n---\nPeace proposed by #" +
                  s.realm +
                  " (" +
                  realmName(s.realm, entries) +
                  ") in " +
                  worldClock().label +
                  "\nOutcome: " +
                  outcome +
                  (terms ? "\nTerms: " + terms : ""),
              }),
            });
            const saved = await res.json();
            if (!res.ok) throw Error(saved.error || "Could not send offer.");
            entries = entries.filter((v) => v.id !== saved.id);
            entries = [saved, ...entries];
            busy = false;
            go("war");
          } catch (err) {
            $("error").textContent = err.message;
          } finally {
            busy = false;
          }
        };
      };
    }
    for (const btn of panel.querySelectorAll("[data-victory]")) {
      btn.onclick = () => {
        const war = allWars.find((w) => w.id === btn.dataset.victory);
        if (!war) return;
        const scores = parseWarScores(war);
        const attScore = scores.get(war.attacker) || 0;
        const defScore = war.defender !== null ? scores.get(war.defender) || 0 : 0;
        const surrender = parseSurrender(war, entries);
        const winner = surrender
          ? surrender.winner
          : attScore >= VICTORY_POINTS
            ? war.attacker
            : defScore >= VICTORY_POINTS
              ? war.defender
              : null;
        if (winner === null) return;
        const loser = winner === war.attacker ? war.defender : war.attacker;
        const s = getSession();
        if (!s || !Number.isInteger(s.realm)) return openLogin();
        if (s.realm !== winner) {
          alert(
            "Only " +
              realmName(winner, entries) +
              " has enough win points to claim victory.",
          );
          return;
        }
        const termOpts = Object.entries(SETTLEMENT_TYPES)
          .map(
            ([k, v]) =>
              '<option value="' +
              k +
              '">' +
              esc(v.label) +
              " (Winner: " +
              esc(v.winnerBuff) +
              " / Loser: " +
              esc(v.loserDebuff) +
              ")</option>",
          )
          .join("");
        const myRealm = getSession()?.realm;
    panel.innerHTML =
          '<form id="victory-form"><button type=button id="victory-cancel" class=back>‹ War room</button><h2>Claim decisive victory</h2>' +
          "<p>As the victor of <strong>" +
          esc(war.title) +
          "</strong>, only <strong>" +
          esc(realmName(winner, entries)) +
          "</strong> decides the post-war terms (lasts 1 in-game year / 2 hrs).</p>" +
          "<label>Post-war settlement<select id=victory-term>" +
          termOpts +
          '</select></label><div id=error role=alert></div><div class=actions><button class=primary>🏆 Impose terms & end war</button></div></form>';
        $("victory-cancel").onclick = () => go("war");
        $("victory-form").onsubmit = async (ev) => {
          ev.preventDefault();
          if (busy) return;
          if (!(await requireUnlock(winner, "claim victory"))) return;
          const kind = $("victory-term").value;
          const info = SETTLEMENT_TYPES[kind];
          busy = true;
          revision++;
          try {
            const res = await fetch("/api", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...war.entry,
                name: PEACE_PREFIX + war.title,
                lore:
                  war.entry.lore +
                  "\n\n---\n🏆 DECISIVE VICTORY claimed by " +
                  realmName(winner, entries) +
                  " in " +
                  worldClock().label +
                  " (" +
                  Math.max(attScore, defScore) +
                  "/" +
                  VICTORY_POINTS +
                  " win points)\nTerms: " +
                  info.label +
                  " (" +
                  info.winnerBuff +
                  " / " +
                  info.loserDebuff +
                  ")\nSettlement: " +
                  kind +
                  " winner #" +
                  winner +
                  " loser #" +
                  loser,
              }),
            });
            const saved = await res.json();
            if (!res.ok) throw Error(saved.error || "Could not claim victory.");
            entries = entries.filter((v) => v.id !== saved.id);
            entries = [saved, ...entries];
            busy = false;
            go("war");
          } catch (err) {
            $("error").textContent = err.message;
          } finally {
            busy = false;
          }
        };
      };
    }
    for (const btn of panel.querySelectorAll("[data-accept-peace]")) {
      btn.onclick = async () => {
        const war = allWars.find((w) => w.id === btn.dataset.acceptPeace);
        if (!war) return;
        const s = getSession();
        if (!s || !Number.isInteger(s.realm)) return openLogin();
        const other = war.proposedBy === war.attacker ? war.defender : war.attacker;
        if (s.realm !== other) {
          alert(
            "Only " +
              realmName(other, entries) +
              " can accept this peace offer.",
          );
          return;
        }
        if (!(await requireUnlock(s.realm, "accept peace"))) return;
        busy = true;
        revision++;
        try {
          const res = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...war.entry,
              name: PEACE_PREFIX + war.title,
              lore:
                war.entry.lore +
                "\nAccepted by " +
                realmName(s.realm, entries) +
                " in " +
                worldClock().label +
                ".",
            }),
          });
          const saved = await res.json();
          if (!res.ok) throw Error(saved.error || "Could not accept treaty.");
          entries = entries.filter((v) => v.id !== saved.id);
          entries = [saved, ...entries];
          busy = false;
          render();
        } catch (err) {
          alert(err.message);
        } finally {
          busy = false;
        }
      };
    }
    for (const btn of panel.querySelectorAll("[data-reject-peace]")) {
      btn.onclick = async () => {
        const war = allWars.find((w) => w.id === btn.dataset.rejectPeace);
        if (!war) return;
        const s = getSession();
        if (!s || !Number.isInteger(s.realm)) return openLogin();
        if (s.realm !== war.attacker && s.realm !== war.defender) {
          alert("Only the warring kingdoms can respond to this offer.");
          return;
        }
        if (!(await requireUnlock(s.realm, "reject peace"))) return;
        busy = true;
        revision++;
        try {
          const res = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...war.entry,
              name: WAR_PREFIX + war.title,
              lore:
                war.entry.lore +
                "\nOffer rejected by " +
                realmName(s.realm, entries) +
                " in " +
                worldClock().label +
                " — war resumes!",
            }),
          });
          const saved = await res.json();
          if (!res.ok) throw Error(saved.error || "Could not reject treaty.");
          entries = entries.filter((v) => v.id !== saved.id);
          entries = [saved, ...entries];
          busy = false;
          render();
        } catch (err) {
          alert(err.message);
        } finally {
          busy = false;
        }
      };
    }
  } else if (id === "fleet") {
    const now = Date.now();
    const surface = geography(entries);
    const ships = parseShips(entries, now, surface);
    const traders = ambientTradeShips(entries, now);
    const enRoute = ships.filter((s) => !s.arrived);
    const docked = ships.filter((s) => s.arrived);
    const myRealm = getSession()?.realm;
    const active = parseWars(entries, now).filter(w => w.active);
    const activeWarCheck = (a, b) => active.some(w =>
      (w.attacker === a && w.defender === b) || (w.attacker === b && w.defender === a));
    docked.sort((a,b) => Number(b.realm === myRealm) - Number(a.realm === myRealm));
    const reserves = Number.isInteger(myRealm) ? realmStats(myRealm, entries, now).army : 0;
    const landingInfo = new Map();
    for (const ship of docked) {
      if (ship.realm !== myRealm || readFront(ship)) continue;
      landingInfo.set(ship.id, inspectLanding(ship, reserves));
    }
    const captureBtns = (s) => {
      if (myRealm !== s.realm) return "";
      const near = nearbyEnemyShips(s, entries, now, activeWarCheck, BATTLE_RADIUS, surface, ships, traders);
      return [
        ...near.launched.map(
          (t) =>
            '<button type=button class=primary data-battle-ship="' +
            t.id +
            '" data-captor="' +
            s.id +
            '">⚔ Battle ' +
            esc(t.name) +
            " (" + t.troops + " men · " +
            Math.round(t.distancePx) +
            " px)</button>",
        ),
        ...near.traders.map(
          (t) =>
            '<button type=button class=primary data-seize-lane="' +
            t.laneId +
            '" data-captor="' +
            s.id +
            '">🏴 Seize cargo (' +
            esc(t.name) +
            ", " +
            t.distancePx +
            " px)</button>",
        ),
      ].join("");
    };
    panel.innerHTML =
      '<button class=back data-go="war">‹ War room</button><small>Real-time voyages & trade</small><h2>Fleet & ships</h2>' +
      "<p><strong>" +
      traders.length +
      " active trade ships</strong> sail your shipping lanes automatically (+1 XP/min each). Launched ships depart only from a built <strong>port</strong> and ride lanes at <strong>2× speed</strong> (160 px/min vs 80 px/min open sea). Dock and click <strong>Occupy land</strong> for an automatic advance. Reinforce instantly from your home army. During war, choose <strong>Battle</strong> within 160 px. The larger crew wins and the losing ship sinks. Equal crews draw. Merchant cargo can still be seized.</p>" +
      '<button class="primary wide" id="launch-ship">⛵ Launch ship</button>' +
      "<h3>En route · " +
      enRoute.length +
      "</h3>" +
      (enRoute
        .map(
          (s) =>
            '<div class="ship-card' +
            (s.expressway ? " expressway" : "") +
            '"><strong>' +
            esc(s.name) +
            "</strong><small>" +
            esc(realmName(s.realm, entries)) +
            " · " +
            (s.expressway ? "⚡ 2× Expressway (160 px/min)" : "Open sea (80 px/min)") +
            " · " + s.troops + " men" +
            " · ETA " +
            formatDuration(s.remainingMs) +
            '</small><div class="ship-bar"><div style="width:' +
            Math.round(s.progress * 100) +
            '%"></div></div><div class="actions" style="margin:0">' +
            captureBtns(s) +
            '<button type=button data-locate-ship="' +
            s.id +
            '">Locate</button><button type=button data-go="' +
            s.id +
            '">Log</button><button type=button data-scuttle="' +
            s.id +
            '">Recall</button></div></div>',
        )
        .join("") || "<p>No ships currently at sea.</p>") +
      (docked.length
        ? "<h3>Arrived · " +
          docked.length +
          "</h3>" +
          docked
            .map(
              (s) =>
                '<div class="ship-card' +
                (s.expressway ? " expressway" : "") +
                '"><strong>' +
                esc(s.name) +
                "</strong><small>" +
                esc(realmName(s.realm, entries)) +
                " · Arrived · " + s.troops + " men" +
                (s.occupied
                  ? " · Settled · Enemy fronts only"
                  : " · 220 px radius") +
                '<br><span data-front-status="' + s.id + '">' + esc(landingInfo.get(s.id)?.text ?? frontStatus(s)) + '</span>' +
                '</small><div class="actions" style="margin:0">' +
                captureBtns(s) +
                (s.realm === myRealm
                  ? '<button type=button data-reinforce="' + s.id + '"' + (reserves ? '' : ' disabled') +
                    '>Reinforce · ' + reserves + ' available</button>' : '') +
                (s.realm === myRealm && !readFront(s)
                  ? '<button type=button data-scuttle="' + s.id + '">Recall</button>' : '') +
                (landingInfo.get(s.id)?.ready
                  ? '<button type=button class=primary data-occupy-ship="' +
                    s.id +
                    '">🏴 Occupy land</button>'
                  : "") +
                (s.realm === myRealm && !readFront(s)
                  ? '<button type=button data-build-port="' +
                    s.id +
                    '">⚓ Build port here</button>'
                  : "") +
                '<button type=button data-locate-ship="' +
                s.id +
                '">Locate</button><button type=button data-go="' +
                s.id +
                '">Log</button></div></div>',
            )
            .join("")
        : "");
    for (const btn of panel.querySelectorAll("[data-build-port]")) {
      btn.onclick = async () => {
        const s = ships.find((x) => x.id === btn.dataset.buildPort);
        if (!s || !requireSessionRealm(s.realm, "build a port")) return;
        if (!(await requireUnlock(s.realm, "build a port"))) return;
        const cap = buildCaps(s.realm, entries).port;
        if (!cap.ok) {
          alert(
            "Port limit reached (" +
              cap.count +
              "/" +
              cap.max +
              "). Grow Trade Level or build routes first.",
          );
          return;
        }
        const [px, py] = s.end.map(Math.round);
        const curOwner = ownerAt(px, py, buildOwnership(entries));
        if (curOwner !== null && curOwner !== s.realm) {
          alert(
            "That coast belongs to " +
              realmName(curOwner, entries) +
              ". Occupy it in war before building a port.",
          );
          return;
        }
        if (curOwner === null) {
          busy = true;
          revision++;
          try {
            const saved = await postRecord({
              realm: s.realm,
              type: "region",
              name: "",
              author: "",
              culture: "",
              lore: "Claim: unclaimed\nPort foothold (" + s.name + ")",
              points: [[px, py, 24, 0]],
              style: [2, 100, 65, 100, 0, 0],
            });
            entries = entries.filter((v) => v.id !== saved.id);
            entries.unshift(saved);
          } catch (err) {
            alert(err.message);
            busy = false;
            return;
          } finally {
            busy = false;
          }
        }
        realm = s.realm;
        edit({
          realm: s.realm,
          type: "port",
          points: [[px, py]],
        });
        map.focus([px, py]);
      };
    }
    for (const btn of panel.querySelectorAll("[data-reinforce]")) {
      btn.onclick = () => {
        $("reinforcements")?.remove();
        const form = document.createElement("form");
        form.id = "reinforcements";
        form.innerHTML = '<label>Send men<input type=number required min=1 step=1 max="' + reserves +
          '" value="' + reserves + '"></label><input type=range aria-label="Men to send" min=1 max="' +
          reserves + '" value="' + reserves + '"><small></small><div class=actions><button class=primary>Send now</button><button type=button>Cancel</button></div>';
        btn.closest(".ship-card").append(form);
        const [input, slider] = form.querySelectorAll("input");
        const show = () => {
          form.querySelector("small").textContent = Math.max(0,reserves-Number(input.value)) + " men left at home";
        };
        input.oninput = () => { slider.value = input.value; show(); };
        slider.oninput = () => { input.value = slider.value; show(); };
        form.querySelector("button[type=button]").onclick = () => form.remove();
        show();
        form.onsubmit = async event => {
          event.preventDefault();
          const men = Number(input.value);
          if (busy || !(await requireUnlock(myRealm, "reinforce this ship")) || busy) return;
          busy = true;
          revision++;
          try {
            const res = await fetch("/api");
            if (!res.ok) throw Error("Could not check home manpower.");
            entries = await res.json();
            const ship = parseShips(entries).find(s => s.id === btn.dataset.reinforce &&
              s.realm === myRealm && s.arrived);
            if (!ship) throw Error("That landing is no longer available.");
            const available = realmStats(myRealm, entries).army;
            if (!available) throw Error("No men are available at home.");
            const attack = readFront(ship);
            if (attack && !progress(attack, ship.troops).remaining)
              throw Error("This fight is over. Reinforce after the result is recorded.");
            if (!Number.isSafeInteger(men) || men < 1 || men > available)
              throw Error("Choose a whole number from 1 to " + available + ".");
            if(attack) (attack.waves ??= []).push([Date.now(),men]);
            const update = await fetch("/api", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(setFront(ship.entry,attack,ship.troops+men,"Reinforced: +"+men+" in "+worldClock().label)),
            });
            if (!update.ok) throw Error("Reinforcement failed. Check the fleet and try again.");
            const saved = await update.json();
            entries = [saved, ...entries.filter(e => e.id !== saved.id)];
          } catch (err) {
            alert(err.message);
          } finally {
            busy = false;
            render();
          }
        };
      };
    }
    for (const btn of panel.querySelectorAll("[data-battle-ship]")) {
      btn.onclick = async () => {
        if (busy) return;
        const attacker = ships.find(x => x.id === btn.dataset.captor);
        const target = ships.find(x => x.id === btn.dataset.battleShip);
        if (!attacker || !target || !(await requireUnlock(attacker.realm, "fight a naval battle"))) return;
        if (busy || !confirm("Battle " + target.name + "? " + attacker.troops +
          " vs " + target.troops + " men. The losing ship sinks. Equal crews draw.")) return;
        busy = true;
        revision++;
        try {
          // A voyage may have moved or been recalled since the panel opened.
          const snapshot = await fetch("/api");
          if (!snapshot.ok) throw Error("Could not verify the fleets.");
          const latest = await snapshot.json();
          const current = parseShips(latest, Date.now(), geography(latest));
          const lookup = ship => current.find(x => x.id === ship.id &&
            x.realm === ship.realm && x.entry.version === ship.entry.version);
          const battle = navalBattle(lookup(attacker), lookup(target),
            (a, b) => isAtWarWith(a, b, latest));
          entries = latest;
          if (!battle) {
            alert("Draw. Both ships remain in service.");
            return;
          }
          const res = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({...battle.report,lore:battle.report.lore+
              "\nCasualties: #"+battle.loser.realm+" -"+battle.loser.troops+", #"+battle.winner.realm+" -0 @"+Date.now()}),
          });
          if (!res.ok) throw Error("Battle could not be recorded. Check the fleet and try again.");
          const saved = await res.json();
          entries = [saved, ...entries.filter(v => v.id !== saved.id)];
          alert(battle.result + " " + battle.loser.name + " sank.");
        } catch (err) {
          alert(err.message);
        } finally {
          busy = false;
          render();
        }
      };
    }
    for (const btn of panel.querySelectorAll("[data-seize-lane]")) {
      btn.onclick = async () => {
        const laneId = btn.dataset.seizeLane;
        const captor = ships.find((x) => x.id === btn.dataset.captor);
        if (!captor || !requireSessionRealm(captor.realm, "seize enemy cargo")) return;
        if (!(await requireUnlock(captor.realm, "seize enemy cargo"))) return;
        busy = true;
        revision++;
        try {
          const res = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...captor.entry,
              lore:
                (captor.entry.lore || "") +
                (/^Departure: /m.test(captor.entry.lore) ? "" : "\nDeparture: " + new Date(captor.entry.updated).getTime()) +
                "\nRaided: " +
                laneId +
                "@" +
                Date.now(),
            }),
          });
          if (!res.ok) throw Error("Could not seize cargo.");
          const saved = await res.json();
          entries = entries.filter((v) => v.id !== saved.id);
          entries = [saved, ...entries];
          busy = false;
          alert(captor.name + " seized enemy trade cargo! (+15 Trade XP)");
          render();
        } catch (err) {
          alert(err.message);
        } finally {
          busy = false;
        }
      };
    }
    for (const btn of panel.querySelectorAll("[data-occupy-ship]")) {
      btn.onclick = async () => {
        if (busy || !(await requireUnlock(myRealm, "occupy land")) || busy) return;
        busy = true;
        revision++;
        try {
          const res = await fetch("/api");
          if (!res.ok) throw Error("Could not verify this landing.");
          entries = await res.json();
          const ship = parseShips(entries).find(s => s.id === btn.dataset.occupyShip && s.realm === myRealm);
          if (!ship || readFront(ship)) throw Error("This ship is no longer available.");
          if (!ship.troops) throw Error("Reinforce this ship before occupying land.");
          const front = planLanding(ship, entries);
          front.start = Date.now();
          front.key = crypto.randomUUID();
          await postRecord(setFront(ship.entry, front, ship.troops, "Landing started"));
          map.focus(ship.end);
        } catch (err) {
          alert(err.message);
        } finally {
          busy = false;
          render();
        }
      };
    }
    for (const btn of panel.querySelectorAll("[data-locate-ship]")) {
      btn.onclick = () => {
        const s = ships.find((x) => x.id === btn.dataset.locateShip);
        if (s) map.focus(s.position);
      };
    }
    for (const btn of panel.querySelectorAll("[data-scuttle]")) {
      btn.onclick = async () => {
        const s = ships.find((x) => x.id === btn.dataset.scuttle);
        if (!s || !requireSessionRealm(s.realm, "recall this ship")) return;
        if (!(await requireUnlock(s.realm, "recall this ship"))) return;
        if (!confirm("Recall / remove ship '" + s.name + "'?")) return;
        busy = true;
        revision++;
        try {
          const res = await fetch("/api", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: s.id, version: s.entry.version }),
          });
          if (!res.ok) throw Error("Could not recall ship.");
          entries = entries.filter((v) => v.id !== s.id);
          busy = false;
          render();
        } catch (err) {
          alert(err.message);
        } finally {
          busy = false;
        }
      };
    }
    $("launch-ship").onclick = () => {
      const s = getSession();
      if (!s || !Number.isInteger(s.realm)) return openLogin();
      const myPorts = entries.filter(
        (e) => e.type === "port" && e.realm === s.realm && e.points?.length,
      );
      if (!myPorts.length) {
        const myRealm = getSession()?.realm;
    panel.innerHTML =
          '<button class=back data-go="fleet">‹ Fleet</button><h2>Port required</h2><p>' +
          esc(realmName(s.realm, entries)) +
          ' has no built port yet. Ships can only depart from a port.</p><button class="primary wide" data-go="port">＋ Establish a port</button>';
        return;
      }
      const allPorts = entries.filter((e) => e.type === "port" && e.points?.length);
      draft = { type: "ship-dest", realm: s.realm, points: [] };
      const portOpts = myPorts
        .map(
          (p) =>
            '<option value="' + p.id + '">' + esc(displayName(p)) + "</option>",
        )
        .join("");
      const destOpts =
        '<option value="__custom__">Unexplored / custom (tap map)</option>' +
        allPorts
          .map(
            (p) =>
              '<option value="' +
              p.id +
              '">' +
              esc(displayName(p) + " · " + realmName(p.realm, entries)) +
              "</option>",
          )
          .join("");
      const launchStats = realmStats(s.realm, entries);
      const maxMen = launchStats.army;
      const defaultMen = Math.min(maxMen, launchStats.activeWarCount ? 30 : 0);
    panel.innerHTML =
        '<form id="ship-form"><button type=button id="ship-cancel" class=back>‹ Fleet</button><h2>Launch ship</h2>' +
        "<label>Departure port<select id=ship-origin>" +
        portOpts +
        "</select></label><label>Destination<select id=ship-dest>" +
        destOpts +
        '</select></label><div id="ship-eta" class="campaign-strip">Tap the map to choose a destination (or pick a port).</div>' +
        '<label>Troops embarked <output id=ship-troops-out>' +
        defaultMen +
        " / " +
        maxMen +
        ' men</output><input id=ship-troops type=range min=0 max="' +
        maxMen +
        '" step=1 value="' +
        defaultMen +
        '"></label>' +
        '<p id=ship-troops-note style="font-size:12px;opacity:.85;margin:-4px 0 8px">' +
        (launchStats.army - defaultMen) +
        " army left defending home. Survivors stay deployed until recall.</p>" +
        '<label>Ship name<input required maxlength=80 id=ship-name placeholder="e.g. HMS Dawn"></label>' +
        '<label>Mission / cargo (optional)<textarea rows=3 id=ship-notes placeholder="Exploration, trade, or reinforcements."></textarea></label>' +
        '<div id=error role=alert></div><div class=actions><button class=primary>⛵ Set sail</button></div></form>';
      $("ship-troops").oninput = () => {
        const val = Number($("ship-troops").value);
        $("ship-troops-out").textContent = val + " / " + maxMen + " men";
        $("ship-troops-note").textContent =
          (launchStats.army - val) +
          " army left defending home. Survivors stay deployed until recall.";
      };
      const getOrigin = () =>
        myPorts.find((p) => p.id === $("ship-origin").value)?.points[0];
      const getDest = () => {
        const val = $("ship-dest").value;
        if (val === "__custom__") return draft?.points?.[0] || null;
        return allPorts.find((p) => p.id === val)?.points[0] || null;
      };
      const updateEta = () => {
        const a = getOrigin(),
          b = getDest();
        const box = $("ship-eta");
        if (!box) return;
        if (!a || !b) {
          box.textContent = "Tap anywhere on the map to pick a destination.";
          return;
        }
        const v = computeVoyage(a, b, entries, geography(entries));
        box.innerHTML =
          "<strong>" +
          (v.expressway
            ? "⚡ 2× Expressway shipping lane!"
            : "Open sea / unexplored") +
          "</strong><br>Distance: " +
          v.distance +
          " px · Speed: " +
          Math.round(v.speed / 60) +
          " px/min · ETA: <strong>" +
          formatDuration(v.durationMs) +
          "</strong>";
      };
      $("ship-origin").onchange = updateEta;
      $("ship-dest").onchange = () => {
        const dest = getDest();
        if (dest && $("ship-dest").value !== "__custom__") draft.points = [dest];
        map.update(entries, draft);
        updateEta();
      };
      $("ship-cancel").onclick = () => {
        draft = null;
        go("fleet");
      };
      map.update(entries, draft);
      updateEta();
      draft.onDestination = () => {
        $("ship-dest").value = "__custom__";
        updateEta();
      };
      $("ship-form").onsubmit = async (ev) => {
        ev.preventDefault();
        if (busy) return;
        if (!(await requireUnlock(s.realm, "launch a ship"))) return;
        const origin = myPorts.find((p) => p.id === $("ship-origin").value);
        const dest = getDest();
        if (!origin || !dest) {
          $("error").textContent = "Select a destination port or tap the map.";
          return;
        }
        const v = computeVoyage(origin.points[0], dest, entries, geography(entries));
        const name = $("ship-name").value.trim();
        const notes = $("ship-notes").value.trim();
        const troops = Number($("ship-troops").value) || 0;
        busy = true;
        revision++;
        try {
          const snapshot = await fetch("/api");
          if (!snapshot.ok) throw Error("Cannot verify available manpower.");
          const latest = await snapshot.json();
          if (!Number.isSafeInteger(troops) || troops < 0 || troops > realmStats(s.realm, latest).army)
            throw Error("Home manpower changed. Choose fewer men.");
          if (!latest.some(e => e.id === origin.id && e.realm === s.realm && e.type === "port"))
            throw Error("This departure port is no longer available.");
          const res = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              realm: s.realm,
              type: "lore",
              name: SHIP_PREFIX + name,
              author: "",
              lore:
                "Origin port: " +
                origin.id +
                "\nRoute: " +
                origin.points[0][0] +
                "," +
                origin.points[0][1] +
                " -> " +
                dest[0] +
                "," +
                dest[1] +
                "\nExpressway: " +
                (v.expressway ? "yes" : "no") +
                (v.laneId ? "\nLane: " + v.laneId : "") +
                "\nDistance: " +
                v.distance +
                "\nDurationMs: " +
                v.durationMs +
                "\nTroops: " +
                troops +
                (notes ? "\n\n" + notes : ""),
              culture: "",
              points: [],
            }),
          });
          const saved = await res.json();
          if (!res.ok) throw Error(saved.error || "Could not launch ship.");
          entries = [saved, ...entries];
          draft = null;
          busy = false;
          go("fleet");
        } catch (err) {
          $("error").textContent = err.message;
        } finally {
          busy = false;
        }
      };
    };
  } else if (id === "rules") {
    panel.innerHTML =
      "<small>Handbook</small><h2>Rules & Info</h2>" +
      "<h3>Quick how-to</h3>" +
      '<ol class="rules-list">' +
      "<li><strong>Sign in:</strong> Pick your kingdom (locked realms require their ruler password once).</li>" +
      "<li><strong>Build & trade:</strong> Add cities, strongholds, ports, roads, and shipping lanes to grow your army and Trade XP.</li>" +
      "<li><strong>Sail & occupy:</strong> Open <strong>War → ⛵ Fleet</strong> to launch ships from a port. Click <strong>🏴 Occupy land</strong> after arrival. Troops advance automatically within 220 px. Enemy land requires an active war. Local troops defend, supported by towns, ports and forts within 120 px. A tie holds the border.</li>" +
      "<li><strong>Wage war:</strong> Declare war in <strong>War</strong>. Choose Land front, tap enemy territory within 45 px of your border, then allocate men. At sea use Fleet → Occupy land. Six rounds over 30 seconds inflict attrition. Victors advance automatically. Casualties recover over 30 minutes, even offline.</li>" +
      "<li><strong>Reinforce:</strong> Landed survivors can keep attacking. Reinforce sends the number you choose instantly, up to your available home army. Recall returns survivors.</li>" +
      "<li><strong>Naval battles:</strong> In Fleet, choose Battle against an enemy within 160 px. The ship sent with more men sinks the other. Ties leave both intact. A naval win alone grants no land.</li>" +
      "<li><strong>Capture & rename:</strong> Enemy cities, forts, ports, and named terrain inside occupied land transfer to you — click to rename or move.</li>" +
      "<li><strong>End a war:</strong> Reach <strong>100 WP</strong> to claim victory and impose terms, or send a <strong>peace offer</strong> for the other side to accept or reject.</li>" +
      "</ol>" +
      "<h3>World clock</h3>" +
      '<ul class="rules-list">' +
      "<li><strong>30 mins</strong> = 1 season · <strong>10 mins</strong> = 1 month · <strong>2 hrs</strong> = 1 year (1500s era)</li>" +
      "<li>War cooldown = <strong>1 season (30 mins)</strong></li>" +
      "</ul>" +
      "<h3>Army & supply</h3>" +
      '<table class="rules-table"><tr><th>Source</th><th>Effect</th></tr>' +
      "<tr><td>Base realm</td><td>100 army</td></tr>" +
      "<tr><td>City</td><td>+100 army</td></tr>" +
      "<tr><td>Stronghold</td><td>+80 army</td></tr>" +
      "<tr><td>Port</td><td>+50 army</td></tr>" +
      "<tr><td>Road</td><td>+40 army · +10% supply</td></tr>" +
      "<tr><td>Shipping lane</td><td>+60 army · +15% supply</td></tr>" +
      "</table>" +
      "<h3>Build limits</h3>" +
      '<table class="rules-table"><tr><th>Building</th><th>Start</th><th>Unlock more</th><th>Max</th></tr>' +
      "<tr><td>Cities</td><td>2</td><td>+1 per 2 Trade Lv · +1 per 2 routes</td><td>20</td></tr>" +
      "<tr><td>Strongholds</td><td>1</td><td>+0.75 per city · +1 per active war</td><td>20</td></tr>" +
      "<tr><td>Ports</td><td>1</td><td>+0.5 per city · +1 per 3 Trade Lv</td><td>15</td></tr>" +
      "</table>" +
      "<h3>Treaties (two-party consent)</h3>" +
      "<p>Sent offers stay pending with no effect until the <strong>receiving kingdom</strong> clicks <strong>Accept</strong> (or <strong>Reject</strong>). Accepted treaties stack for both sides.</p>" +
      '<table class="rules-table"><tr><th>Treaty</th><th>Buff</th><th>Debuff</th></tr>' +
      Object.values(TREATY_TYPES)
        .map(
          (tr) =>
            "<tr><td>" +
            esc(tr.label) +
            '</td><td><span class="buff">' +
            esc(tr.buff) +
            '</span></td><td><span class="debuff">' +
            esc(tr.debuff) +
            "</span></td></tr>",
        )
        .join("") +
      "</table>" +
      "<h3>War, sieges & casualties</h3>" +
      '<table class="rules-table"><tr><th>Target / Rule</th><th>Losses / Limit</th><th>Win pts</th></tr>' +
      "<tr><td>Land front</td><td>Within 45 px of your border</td><td>—</td></tr>" +
      "<tr><td>Local defence</td><td>20–45% of available troops</td><td>—</td></tr>" +
      "<tr><td>Landing zone</td><td>Within 220 px of arrived ship</td><td>—</td></tr>" +
      "<tr><td>Plain land push</td><td>Scaled by defender / attacker army</td><td>+5 WP</td></tr>" +
      "<tr><td>Port siege</td><td>+5% protection</td><td>+20 WP</td></tr>" +
      "<tr><td>City siege</td><td>+5% protection</td><td>+30 WP</td></tr>" +
      "<tr><td>Stronghold siege</td><td>+20% protection</td><td>+40 WP</td></tr>" +
      "</table>" +
      '<ul class="rules-list">' +
      "<li>Active war: <strong>+10% rally</strong>, <strong>-20% supply</strong> (both sides).</li>" +
      "<li>Each exchange costs attackers attrition in addition to combat losses. Nearby buildings add up to 50% protection.</li>" +
      "<li>Each battle’s casualties regenerate steadily over 30 minutes. A small rebuilding force remains after a defeat.</li>" +
      "<li>Land survivors return home after the battle. Ship survivors stay deployed until recalled.</li>" +
      "<li>Offering peace triggers an immediate <strong>ceasefire</strong> until the other side accepts or rejects.</li>" +
      "</ul>" +
      "<h3>Victory settlement terms (100 WP)</h3>" +
      "<p>Only the winning kingdom chooses the terms (lasts 1 year / 2 hrs):</p>" +
      '<table class="rules-table"><tr><th>Settlement</th><th>Winner</th><th>Loser</th></tr>' +
      Object.values(SETTLEMENT_TYPES)
        .map(
          (st) =>
            "<tr><td>" +
            esc(st.label) +
            '</td><td><span class="buff">' +
            esc(st.winnerBuff) +
            '</span></td><td><span class="debuff">' +
            esc(st.loserDebuff) +
            "</span></td></tr>",
        )
        .join("") +
      "</table>" +
      "<h3>Fleet & Trade XP</h3>" +
      '<table class="rules-table"><tr><th>Voyage / Trade</th><th>Speed / XP</th></tr>' +
      "<tr><td>Open sea / unexplored</td><td>20 px/min (from built port)</td></tr>" +
      "<tr><td>Shipping lane expressway</td><td>40 px/min (2× buff; diverts when needed)</td></tr>" +
      "<tr><td>Ambient trade ships</td><td>+1 XP/min per shipping lane</td></tr>" +
      "<tr><td>Arrived launched ship</td><td>+25 XP (100 XP / Trade Level)</td></tr>" +
      "</table>" +
      "<h3>Realm locks</h3>" +
      '<ul class="rules-list">' +
      "<li>Guests can browse freely; all edits, wars, treaties, and launches are locked to your signed-in Sultanate.</li>" +
      "<li>Locked kingdoms require their ruler password once per browser.</li>" +
      "</ul>";
  } else if (id === "feed") {
    const myRealm = getSession()?.realm;
    panel.innerHTML =
      "<small>Across " +
      allRealmIds(entries).length +
      " realms</small><h2>Chronicle</h2>" +
      (entries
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
    const layers = entries.filter((v) => isBrush(v.type));
    const adminLand =
      getSession()?.realm === 2 && isRealmUnlocked(2);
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
        const input = prompt("Enter admin ruler password (Sultan of Hildegar):");
        if (input === null) return;
        const ok = await verifyRealmKey(2, input);
        if (!ok) return alert("Incorrect admin password.");
        setSession({ realm: 2 });
        realm = 2;
        updateAccountButton();
        render();
      };
    }
  } else if (section === "build" || section === "lorebook") {
    const group = section === "build" ? build : book,
      items = entries.filter((v) => v.type === type);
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
    const ids = allRealmIds(entries);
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
            realmName(i, entries),
            entries.find((v) => v.realm === i && v.type === "realm")?.name ||
              "",
          ),
        )
        .join("");
    $("new-kingdom").onclick = () => {
      const id = nextRealmId(entries);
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
        const cap = buildCaps(s.realm, entries)[newType];
        if (!cap.ok) {
          alert(
            types[newType] +
              " limit reached (" +
              cap.count +
              "/" +
              cap.max +
              ") for " +
              realmName(s.realm, entries) +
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
function edit(item) {
  draft = structuredClone(item);
  pendingLayers = [];
  if (isBrush(item.type)) draft.style ??= defaults(item.type);
  const t = item.type,
    isRealm = t === "realm",
    customRealm = isRealm && isCustomRealm(item.realm),
    geo = build.includes(t) || isBrush(t) || isRealm;
  if (isRealm) {
    draft.meta ??= {
      title: customRealm ? item.name || "" : names[item.realm],
      color: item.realm % CREST_COLORS.length,
      emblem: item.realm % EMBLEMS.length,
      size: 24,
      angle: 0,
    };
  }
  const realmOptions = allRealmIds(entries);
  if (!realmOptions.includes(item.realm)) realmOptions.push(item.realm);
  panel.innerHTML =
    "<form id=editor><button type=button id=cancel class=back>‹ Cancel</button><h2>" +
    (item.id ? "Edit " : "New ") +
    (customRealm ? "kingdom" : types[t].toLowerCase()) +
    "</h2>" +
    (customRealm
      ? '<label>Kingdom / Sultan name<input required maxlength=80 id=realmTitle placeholder="e.g. Sultan of Ember"></label>' +
        "<label>Banner color<div class=swatches id=realmColor>" +
        CREST_COLORS.map(
          (c, i) =>
            '<button type=button data-color="' +
            i +
            '" aria-label="Color ' +
            (i + 1) +
            '" aria-pressed="' +
            (draft.meta.color === i) +
            '" style="background:#' +
            c +
            '"></button>',
        ).join("") +
        "</div></label>" +
        "<label>Crest emblem<div class=\"swatches emblem-swatches\" id=realmEmblem>" +
        EMBLEMS.map(
          (sym, i) =>
            '<button type=button data-emblem="' +
            i +
            '" aria-pressed="' +
            (draft.meta.emblem === i) +
            '">' +
            sym +
            "</button>",
        ).join("") +
        "</div></label>" +
        '<div class=instructions>Tap the map to place the kingdom’s name label (optional).<button type=button id=undo>Clear</button></div>' +
        "<label>Label size <output id=fontValue>" +
        draft.meta.size +
        ' px</output><input id=fontSize type=range min=10 max=72 value="' +
        draft.meta.size +
        '"></label>' +
        "<label>Label angle <output id=angleValue>" +
        draft.meta.angle +
        '°</output><input id=angle size=3 type=range min=-90 max=90 value="' +
        draft.meta.angle +
        '"></label>'
      : isRealm
        ? '<div class=instructions>Tap or drag on the map to reposition the Sultanate name.<button type=button id=undo>Reset</button></div>' +
          "<label>Label size <output id=fontValue>" +
          draft.meta.size +
          ' px</output><input id=fontSize type=range min=10 max=72 value="' +
          draft.meta.size +
          '"></label>' +
          "<label>Label angle <output id=angleValue>" +
          draft.meta.angle +
          '°</output><input id=angle size=3 type=range min=-90 max=90 value="' +
          draft.meta.angle +
          '"></label>'
        : "") +
    "<label>Realm<select id=country>" +
    realmOptions
      .map(
        (i) =>
          '<option value="' +
          i +
          '">' +
          esc(i === item.realm && customRealm ? draft.meta.title || "New kingdom" : realmName(i, entries)) +
          "</option>",
      )
      .join("") +
    "</select></label>" +
    (isRoute(t)
      ? "<label>Path style<select id=pathStyle><option value=straight>Straight</option><option value=curve>Curved spline</option></select></label>"
      : "") +
    (isBrush(t)
      ? (t === "region" ? '<div id="campaign-strip"></div>' : "") +
        controls(t, draft.style, swatch) +
        "<p>" +
        (t === "land"
          ? "Paint over water to raise islands or extend a coast."
          : t === "region"
            ? "Paint land and publish to transfer control. Your realm sets the color."
            : "Paint on existing land or a saved island.") +
        "</p>"
      : geo && !isRealm
        ? "<div class=instructions>" +
          hints[t] +
          (isRoute(t)
            ? " Tap each turn in order. Curves need three points."
            : " Tap again to move it.") +
          "<button type=button id=undo>" +
          (isRoute(t) ? "Undo point" : "Clear") +
          "</button></div>"
        : "") +
    "<label>" +
    ({ realm: "Ruler or title", lore: "Title", hero: "Hero’s name" }[t] ||
      "Name") +
    (isBrush(t)
      ? " (optional)<input maxlength=120 id=title></label><label>Label size <output id=fontValue>" +
        (draft.style[6] ?? 22) +
        ' px</output><input id=fontSize type=range min=10 max=72 value="' +
        (draft.style[6] ?? 22) +
        '"></label><label>'
      : customRealm
        ? ' (optional)<input maxlength=120 id=title></label><label>'
        : "<input required maxlength=120 id=title></label><label>") +
    ({ hero: "Biography and deeds", realm: "History", lore: "Story" }[t] ||
      "Description (optional)") +
    "<textarea id=lore " +
    (geo ? "" : "required") +
    ' rows="' +
    (geo ? 3 : 7) +
    '"></textarea></label>' +
    (t === "realm" || item.culture
      ? "<label>Culture & traditions<textarea rows=4 id=culture></textarea></label>"
      : "") +
    "<label>Your name (optional)<input id=author maxlength=60></label><div id=error role=alert></div><div class=actions><button class=primary>Publish</button>" +
    (item.id && (t !== "realm" || customRealm)
      ? "<button type=button id=remove>Delete</button>"
      : "") +
    "</div></form>";
  if (isRoute(t)) {
    const control = $("pathStyle");
    control.value = draft.curved ? "curve" : "straight";
    control.onchange = () => {
      draft.curved = control.value === "curve";
      map.update(entries, draft);
      feedback(
        placementError(t, draft.points, true, geography(entries), draft.curved),
      );
    };
  }
  const sessionRealm = getSession()?.realm;
  $("country").value = item.realm;
  $("country").disabled =
    t === "realm" || (Number.isInteger(sessionRealm) && item.realm === sessionRealm);
  for (let k of ["author", "lore", "culture"])
    if ($(k)) $(k).value = item[k] || "";
  $("title").value = item.name || "";
  $("cancel").onclick = () => {
    if (!busy) {
      draft = null;
      pendingLayers = [];
      render(true);
    }
  };
  if (isRealm) {
    if (customRealm) {
      $("realmTitle").value = draft.meta.title || "";
      $("realmTitle").oninput = () => {
        draft.meta.title = $("realmTitle").value;
        const opt = $("country").querySelector(
          'option[value="' + item.realm + '"]',
        );
        if (opt) opt.textContent = draft.meta.title || "New kingdom";
        map.renameRealm(draft.meta.title, draft.meta.size, draft.meta.angle);
      };
      $("realmColor").onclick = (ev) => {
        const btn = ev.target.closest("[data-color]");
        if (!btn) return;
        draft.meta.color = Number(btn.dataset.color);
        for (const b of $("realmColor").querySelectorAll("button"))
          b.setAttribute("aria-pressed", String(b === btn));
      };
      $("realmEmblem").onclick = (ev) => {
        const btn = ev.target.closest("[data-emblem]");
        if (!btn) return;
        draft.meta.emblem = Number(btn.dataset.emblem);
        for (const b of $("realmEmblem").querySelectorAll("button"))
          b.setAttribute("aria-pressed", String(b === btn));
      };
    }
    $("fontSize").oninput = () => {
      draft.meta.size = Number($("fontSize").value);
      $("fontValue").textContent = draft.meta.size + " px";
      map.renameRealm(undefined, draft.meta.size, draft.meta.angle);
    };
    $("angle").oninput = () => {
      draft.meta.angle = Number($("angle").value);
      $("angleValue").textContent = draft.meta.angle + "°";
      map.renameRealm(undefined, draft.meta.size, draft.meta.angle);
    };
    if (!customRealm) {
      $("undo").onclick = () => {
        draft.points = [];
        draft.meta.size = 24;
        draft.meta.angle = 0;
        $("fontSize").value = 24;
        $("fontValue").textContent = "24 px";
        $("angle").value = 0;
        $("angleValue").textContent = "0°";
        map.update(entries, draft);
        feedback();
      };
    }
  }
  if (isBrush(t)) {
    let redo = [],
      undo = [];
    const refreshBrush = () => {
      map.update(entries, draft, pendingLayers);
      feedback();
      updateCampaignStrip();
      $("redo").disabled = !redo.length;
    };
    const updateCampaignStrip = () => {
      const strip = $("campaign-strip");
      if (!strip || t !== "region") return;
      const stats = realmStats(draft.realm, entries);
      const added = draft.id ? 0 : draft.points.length;
      const used = stats.regionDabsThisSeason + added;
      const over = used > stats.allowance;
      strip.className = "campaign-strip" + (over ? " over" : "");
      strip.innerHTML =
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
    };
    updateCampaignStrip();
    const splitOnTexture = (patch) => {
      if (!draft.points.length) return false;
      const frozen = {
        ...draft,
        points: draft.points,
        style: draft.style.slice(),
      };
      pendingLayers.push(frozen);
      const nextStyle = draft.style.slice();
      for (const [k, v] of Object.entries(patch)) nextStyle[Number(k)] = v;
      draft.id = undefined;
      draft.version = undefined;
      draft.name = "";
      draft.points = [];
      draft.style = nextStyle;
      if ($("title")) $("title").value = "";
      undo = [];
      redo = [];
      bindMaterials(draft, refreshBrush, mountain, splitOnTexture);
      refreshBrush();
      return true;
    };
    bindMaterials(draft, refreshBrush, mountain, splitOnTexture);
    $("redo").disabled = true;
    $("radius").oninput = () => {
      $("size").textContent = $("radius").value;
    };
    $("mode").onchange = () => feedback();
    $("country").onchange = () => {
      draft.realm = Number($("country").value);
      refreshBrush();
    };
    $("fontSize").oninput = () => {
      draft.style[6] = Number($("fontSize").value);
      $("fontValue").textContent = draft.style[6] + " px";
      map.rename(draft.name || "", draft.style[6]);
    };
    $("title").oninput = () => {
      draft.name = $("title").value;
      map.rename(draft.name);
    };
    $("undo").disabled = true;
    $("undo").onclick = () => {
      if (undo.length) {
        redo.push(draft.points);
        draft.points = undo.pop();
        refreshBrush();
      } else if (pendingLayers.length) {
        const prev = pendingLayers.pop();
        draft.id = prev.id;
        draft.version = prev.version;
        draft.name = prev.name;
        draft.points = prev.points;
        draft.style = prev.style.slice();
        if ($("title")) $("title").value = draft.name || "";
        redo = [];
        bindMaterials(draft, refreshBrush, mountain, splitOnTexture);
        refreshBrush();
      }
    };
    $("redo").onclick = () => {
      if (redo.length) {
        undo.push(draft.points);
        draft.points = redo.pop();
        refreshBrush();
      }
    };
    draft.onPaint = (stroke) => {
      undo.push(draft.points);
      if ($("mode").value === "erase") {
        const ids = new Map();
        draft.points = draft.points
          .filter(
            ([a, b]) =>
              !stroke.some(([x, y, r]) => Math.hypot(a - x, b - y) <= r),
          )
          .map((p) => {
            if (!ids.has(p[3])) ids.set(p[3], ids.size);
            const point = p.slice();
            point[3] = ids.get(p[3]);
            return point;
          });
      } else draft.points = joinStroke(draft.points, stroke);
      redo = [];
      $("redo").disabled = true;
    };
    draft.canUndo = () => !!undo.length || !!pendingLayers.length;
  } else if (geo && (!isRealm || customRealm))
    $("undo").onclick = () => {
      draft.points.pop();
      map.update(entries, draft);
      feedback();
    };
  $("editor").onsubmit = (e) => {
    e.preventDefault();
    save("POST");
  };
  if (item.id && (t !== "realm" || customRealm))
    $("remove").onclick = () => {
      if (confirm("Delete this entry for everyone?")) save("DELETE");
    };
  panel.parentElement.scrollTop = 0;
  map.update(entries, geo ? draft : null);
  feedback();
}
async function save(method) {
  if (busy) return;
  const data = {
    ...draft,
    realm: Number($("country").value),
    name: $("title").value.trim(),
    lore: $("lore").value,
    culture: $("culture")?.value || "",
    author: $("author").value,
  };
  if (data.type === "realm") {
    if (isCustomRealm(data.realm)) {
      const title = $("realmTitle").value.trim();
      if (!title) return feedback("Enter a kingdom or sultan name.");
      data.meta = { ...draft.meta, title };
    } else if (data.points.length || (draft.meta && (draft.meta.size !== 24 || draft.meta.angle !== 0))) {
      data.meta = { ...draft.meta, title: names[data.realm] };
    } else {
      delete data.meta;
    }
  }
  if (data.type === "region" && data.claimUnclaimed && !/\bClaim:\s*unclaimed\b/i.test(data.lore || "")) {
    data.lore = ((data.lore || "").trim() ? data.lore.trim() + "\n" : "") + "Claim: unclaimed";
  }
  delete data.claimUnclaimed;
  if (Number.isInteger(getSession()?.realm) && data.realm !== getSession().realm) {
    return feedback(
      "Signed in as " +
        realmName(getSession().realm, entries) +
        ". Switch kingdom to edit " +
        realmName(data.realm, entries) +
        ".",
    );
  }
  if (
    hasRealmKey(data.realm) &&
    !isRealmUnlocked(data.realm) &&
    !(await requireUnlock(data.realm, method === "DELETE" ? "delete" : "publish"))
  )
    return;
  if (method === "POST" && pendingLayers.length) {
    const queue = [
      ...pendingLayers.filter((l) => l.points.length),
      ...(data.points.length ? [data] : []),
    ];
    if (!queue.length) return feedback("Paint on the map first.");
    busy = true;
    revision++;
    let lastSaved = null;
    try {
      for (const layer of queue) {
        const res = await fetch("/api", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...layer,
            name: (layer.name || "").trim(),
            culture: layer.culture || "",
            author: data.author || "",
            lore: layer.lore || data.lore || "",
          }),
        });
        const saved = await res.json();
        if (!res.ok) throw Error(saved.error || "Could not save layer.");
        entries = entries.filter((v) => v.id !== saved.id);
        entries = [saved, ...entries];
        lastSaved = saved;
      }
      pendingLayers = [];
      draft = null;
      busy = false;
      go(lastSaved.id);
    } catch (err) {
      if ($("error")) $("error").textContent = err.message;
    } finally {
      busy = false;
    }
    return;
  }
  if (
    method === "POST" &&
    !data.id &&
    ["city", "stronghold", "port"].includes(data.type)
  ) {
    const cap = buildCaps(data.realm, entries)[data.type];
    if (!cap.ok)
      return feedback(
        types[data.type] +
          " limit reached (" +
          cap.count +
          "/" +
          cap.max +
          "). Grow Trade Level or build routes first.",
      );
  }
  if (
    method === "POST" &&
    ["city", "stronghold", "port"].includes(data.type) &&
    data.points?.length
  ) {
    const owner = ownerAt(
      data.points[0][0],
      data.points[0][1],
      buildOwnership(entries),
    );
    if (owner !== data.realm) {
      return feedback(
        owner === null
          ? "Expand your territory here first before building a " +
              data.type +
              "."
          : "You cannot build a " +
              data.type +
              " inside " +
              realmName(owner, entries) +
              "'s territory.",
      );
    }
  }
  const error = placementError(
    data.type,
    data.points,
    false,
    geography(entries),
    data.curved,
  );
  if (method === "POST" && error) return feedback(error);
  return publishRecord(data, method);
}
async function publishRecord(data, method, automatic = false) {
  busy = true;
  revision++;
  try {
    const res = await fetch("/api", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }),
      saved = await res.json();
    if (!res.ok)
      throw Error(
        res.status === 409 && !saved.error?.startsWith("Terrain conflicts")
          ? "This entry changed. Copy your text and reopen it to see the latest version."
          : saved.error,
      );
    entries = entries.filter((v) => v.id !== saved.id);
    if (method === "POST") entries = [saved, ...entries];
    if (method === "POST" && saved.type === "region" && data.shipId) {
      const shipEntry = entries.find((v) => v.id === data.shipId);
      if (shipEntry) {
        try {
          const sRes = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(finishOrder(shipEntry,
              data.landingTroops - (data.battle?.attLoss || 0),
              data.warId ? "Campaign landing: -" + data.battle.attLoss + " in " + worldClock().label
                : "Occupied: yes (" + worldClock().label + ")")),
          });
          if (!sRes.ok) throw Error("Ship changed");
          const updatedShip = await sRes.json();
          entries = [updatedShip, ...entries.filter(v => v.id !== updatedShip.id)];
        } catch {
          alert("Land saved, but the crew update failed. Check Fleet before another attack.");
        }
      }
    }
    if (method === "POST" && saved.type === "region" && data.warId) {
      const opponent = data.warId && parseWars(entries).find(w => w.id === data.warId);
      const enemyId = opponent?.attacker === saved.realm ? opponent.defender : opponent?.attacker;
      const captured = findCapturedStructures(saved, entries).filter(e => e.realm === enemyId);
      const namesCaptured = [];
      for (const target of captured) {
        try {
          const capRes = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...target,
              realm: saved.realm,
              lore:
                (target.lore ? target.lore + "\n\n" : "") +
                "Captured by " +
                realmName(saved.realm, entries) +
                " in " +
                worldClock().label +
                ".",
            }),
          });
          if (capRes.ok) {
            const updated = await capRes.json();
            entries = entries.filter((v) => v.id !== updated.id);
            entries.unshift(updated);
            namesCaptured.push(
              (updated.name || types[updated.type]) +
                " (" +
                types[updated.type] +
                ")",
            );
          }
        } catch {
          // Best-effort capture; region save already succeeded.
        }
      }
      if (!automatic && namesCaptured.length) {
        alert(
          "Captured " +
            namesCaptured.length +
            ": " +
            namesCaptured.join(", ") +
            "!",
        );
      }
      // Record enemy counter-attack / battle casualties on the active war entry.
      const myWars = parseWars(entries).filter(
        (w) => w.id === data.warId && w.active && (w.attacker === saved.realm || w.defender === saved.realm),
      );
      if (myWars.length && saved.points?.length) {
        const war = myWars[0];
        const enemyRealm =
          war.attacker === saved.realm ? war.defender : war.attacker;
        if (enemyRealm !== null) {
          const myStats = realmStats(saved.realm, entries);
          const enemyStats = realmStats(enemyRealm, entries);
          const { attLoss, defLoss, points } = data.battle ?? computeBattle(
            data.landingTroops ?? myStats.army,
            enemyStats.army,
            Math.min(saved.points.length, 20),
            captured,
          );
          try {
            const warRes = await fetch("/api", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...war.entry,
                lore:
                  war.entry.lore +
                  "\n\n⚔ Skirmish in " +
                  worldClock().label +
                  " (" +
                  realmName(saved.realm, entries) +
                  " advance)" +
                  (data.shipId ? (data.landFront ? "\nLand front: " : "\nLanding: ") + data.landingTroops + " vs " + data.defenders + " defenders" : "") +
                  "\nWinScore: #" +
                  saved.realm +
                  " +" +
                  points +
                  "\nCasualties: #" +
                  saved.realm +
                  " -" +
                  attLoss +
                  ", #" +
                  enemyRealm +
                  " -" +
                  defLoss +
                  " @" +
                  Date.now() +
                  (captured.filter((c) => c.type === "city").length
                    ? "\nCitiesLost: #" +
                      enemyRealm +
                      " +" +
                      captured.filter((c) => c.type === "city").length
                    : ""),
              }),
            });
            if (warRes.ok) {
              const updatedWar = await warRes.json();
              entries = entries.filter((v) => v.id !== updatedWar.id);
              entries.unshift(updatedWar);
              if (!automatic && !namesCaptured.length) {
                alert(
                  "Battle fought! " +
                    realmName(saved.realm, entries) +
                    " -" +
                    attLoss +
                    " army · " +
                    realmName(enemyRealm, entries) +
                    " -" +
                    defLoss +
                    " army.",
                );
              }
            }
          } catch {
            // Best-effort battle log; region save already succeeded.
          }
        }
      }
    }
    if (automatic) return;
    draft = null;
    busy = false;
    go(
      method === "DELETE"
        ? saved.type === "realm"
          ? "atlas"
          : "r" + saved.realm
        : saved.type === "realm"
          ? "r" + saved.realm
          : saved.id,
    );
  } catch (err) {
    if (automatic) throw err;
    if ($("error")) $("error").textContent = err.message;
  } finally {
    busy = false;
  }
}
const SEEN_DIPLOMACY_KEY = "sultan-chronicles-seen-diplomacy";
function getSeenDiplomacy() {
  try {
    return new Set(JSON.parse(globalThis.localStorage?.getItem(SEEN_DIPLOMACY_KEY) || "[]"));
  } catch {
    return new Set();
  }
}
function markSeenDiplomacy(token) {
  try {
    const seen = getSeenDiplomacy();
    seen.add(token);
    globalThis.localStorage?.setItem(SEEN_DIPLOMACY_KEY, JSON.stringify([...seen].slice(-100)));
  } catch {}
}
function checkDiplomacyAlerts() {
  const box = $("diplomacy-popup");
  if (!box) return;
  const s = getSession();
  if (!s || !Number.isInteger(s.realm)) return;
  const myRealm = s.realm;
  const seen = getSeenDiplomacy();
  const candidates = [];
  for (const w of parseWars(entries)) {
    if (w.pendingTruce) {
      const target = w.proposedBy === w.attacker ? w.defender : w.attacker;
      if (target === myRealm) {
        candidates.push({
          token: "truce:" + w.id + ":" + (w.entry.version || 0),
          title: "🕊 Peace offer received",
          body:
            realmName(w.proposedBy, entries) +
            " proposed a ceasefire & peace treaty for \"" +
            w.title +
            "\". Respond in the War room to accept or reject.",
        });
      }
    } else if (w.active && w.defender === myRealm) {
      candidates.push({
        token: "war:" + w.id + ":" + (w.entry.version || 0),
        title: "⚔ War declared!",
        body:
          realmName(w.attacker, entries) +
          " declared \"" +
          w.title +
          "\" against your Sultanate.",
      });
    }
  }
  for (const tr of parseTreaties(entries)) {
    if (tr.realmB === myRealm) {
      candidates.push({
        token: "treaty:" + tr.id + ":" + (tr.entry.version || 0),
        title: tr.pending
          ? "⏳ " + tr.label + " offer"
          : "📜 " + tr.label + " accepted",
        body:
          realmName(tr.realmA, entries) +
          (tr.pending ? " offered \"" : " signed \"") +
          tr.title +
          "\" (" +
          tr.buff +
          " / " +
          tr.debuff +
          (tr.pending ? "). Open the War room to accept or reject." : ")."),
      });
    }
  }
  for (const tr of parseTreaties(entries)) {
    if (tr.kind === "alliance" && !tr.pending && (tr.realmA === myRealm || tr.realmB === myRealm)) {
      const allyId = tr.realmA === myRealm ? tr.realmB : tr.realmA;
      if (allyId === null) continue;
      for (const w of parseWars(entries)) {
        if (!w.active || (w.attacker !== allyId && w.defender !== allyId)) continue;
        const enemyId = w.attacker === allyId ? w.defender : w.attacker;
        if (
          enemyId === null ||
          enemyId === myRealm ||
          parseWars(entries).some(other => !other.concluded && ((other.attacker === myRealm && other.defender === enemyId) || (other.attacker === enemyId && other.defender === myRealm)))
        )
          continue;
        const manualTag = new RegExp("CallToArms:\\s*#" + myRealm + "\\b").test(
          w.entry.lore || "",
        )
          ? ":manual:" + (w.entry.version || 0)
          : "";
        candidates.push({
          token: "cta:" + w.id + ":" + allyId + ":" + enemyId + manualTag,
          title: "📣 Call to Arms!",
          body:
            "Your ally " +
            realmName(allyId, entries) +
            " is at war with " +
            realmName(enemyId, entries) +
            ' ("' +
            w.title +
            '"). Open the War room to join or decline.',
        });
      }
    }
  }
  const next = candidates.find((c) => !seen.has(c.token));
  if (!next) return;
  box.innerHTML =
    "<strong>" +
    esc(next.title) +
    "</strong><p>" +
    esc(next.body) +
    '</p><div class="actions" style="margin:0"><button type=button class=primary id="dip-open">Open War room</button><button type=button id="dip-dismiss">Dismiss</button></div>';
  box.hidden = false;
  $("dip-dismiss").onclick = () => {
    markSeenDiplomacy(next.token);
    box.hidden = true;
  };
  $("dip-open").onclick = () => {
    markSeenDiplomacy(next.token);
    box.hidden = true;
    go("war");
  };
}
async function checkDeclaration(a,b) {
  const res = await fetch("/api");
  if (!res.ok) throw Error("Cannot verify the war room.");
  const wars = parseWars(await res.json());
  if (wars.some(w => !w.concluded && ((w.attacker === a && w.defender === b) ||
      (w.attacker === b && w.defender === a))))
    throw Error("There is already a war or pending ceasefire with this realm.");
}

async function postRecord(record) {
  const res = await fetch("/api", {method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify(record)});
  if (!res.ok) throw Error("The fleet changed. Refreshing the landing.");
  const saved = await res.json();
  entries = [saved, ...entries.filter(e => e.id !== saved.id)];
  return saved;
}

// The fleet refreshes every five seconds. Reuse the terrain scan until a record changes.
const landingPreviews = new WeakMap();
function inspectLanding(ship, reserves) {
  let cache = landingPreviews.get(entries);
  if (!cache) {
    cache = {ownership:buildOwnership(entries), plans:new Map()};
    landingPreviews.set(entries,cache);
  }
  if (!cache.plans.has(ship.id)) {
    try {
      cache.plans.set(ship.id,planLanding(ship,entries,Date.now(),cache.ownership));
    } catch (err) {
      cache.plans.set(ship.id,{error:err.message});
    }
  }
  const plan = cache.plans.get(ship.id);
  if (plan.error) return {text:plan.error};
  const defenders = plan.enemy===null ? 0 : localDefense(plan.enemy,plan.points[0],entries,realmStats(plan.enemy,entries).army).defenders;
  const target = plan.enemy === null ? "Unclaimed land" :
    realmName(plan.enemy,entries) + " · " + defenders + " local defenders · +" + plan.armor + "% protection";
  const need = Math.floor(defenders*(1+(plan.armor||0)/100))+1-ship.troops;
  const hint = need <= 0 ? "Ready to advance" : reserves >= need ?
    "Reinforce with " + need + " more to outnumber them" : "Need " + need + " more men to win";
  return {ready:ship.troops > 0, text:target + " · " + hint};
}

function armyRankings(ranking) {
  return ranking.map(s=>row("r"+s.realm,s.realm,realmName(s.realm,entries),
    "Army "+s.army+" · "+s.battleLosses+" recovering · "+s.supplyBonusPct+
    "% supply ("+s.cities+"c "+s.strongholds+"s "+s.ports+"p "+s.roads+"r "+s.shipping+"sh)")).join("");
}
let lastRankUpdate = 0;
function armyPanel(id) {
  if(!Number.isInteger(id)) return "";
  const s=realmStats(id,entries);
  const {land,guard,fighting,attrition}=s.deployed;
  const cells=[[s.army,"Available"],[s.capacity,"Capacity"],[s.shipArmyCost,"Fleet"],[land,"Land fronts"],[guard,"Defending"],[s.battleLosses,"Recovering"]];
  return '<div class="strength-card"><div class="war-clock-head"><strong>Your army</strong><span>'+esc(realmName(id,entries))+
    '</span></div><div class="strength-grid">'+cells.map(([n,label])=>'<div><b>'+n+'</b><small>'+label+'</small></div>').join("")+
    '</div><div class="war-meta">In combat · '+fighting+' still fighting · '+attrition+' lost so far<br>'+
    (s.battleLosses ? "Recovering automatically over 5 min" : "Reserves ready")+
    '</div></div>';
}
function commandPanel(id) {
  if(!Number.isInteger(id)) return "";
  const orders=[...landOrders(entries), ...parseShips(entries)].filter(order=>{
    const f=readFront(order);
    return f && (order.realm===id || f.enemy===id);
  });
  return '<div id="live-army">'+armyPanel(id)+'</div>'+orders.map(order=>{
    const f=readFront(order);
    const isDef = f.enemy === id;
    const isAtt = order.realm === id;
    return '<div class="ship-card"><strong>'+ (order.land?"Land front":"Landing")+' · '+esc(realmName(order.realm,entries))+
      ' → '+(f.enemy===null?"Unclaimed":esc(realmName(f.enemy,entries)))+'</strong><small data-front-status="'+order.id+'">'+
      esc(frontStatus(order))+'</small><div class="actions" style="margin:6px 0 0">'+
      (isDef
        ? '<button type=button class=primary data-defend-front="'+order.id+'">🛡 Reinforce defense</button>'
        : isAtt
          ? '<button type=button class=primary data-boost-front="'+order.id+'">⚔ Reinforce</button>'
          : '')+
      '<button type=button data-focus-front="'+order.id+'">Locate</button></div></div>';
  }).join("");
}
function openLandFront(war,realm,target) {
  const available=realmStats(realm,entries).army;
  if(!available) return alert("No available troops. Recall ships or wait for recovery.");
  draft={type:"land-front",realm,points:[]};
  panel.innerHTML='<form id="front-form"><button class=back type=button id=cancel>‹ War room</button><h2>Land front</h2>'+
    '<p>Tap '+esc(realmName(target,entries))+' territory within 45 px of your shared border.</p>'+
    '<div id="front-preview" class="campaign-strip">Select a border position</div>'+
    '<label>Troops to send<input id=front-men type=number required min=1 max="'+available+'" value="'+Math.max(1,Math.floor(available/4))+'"></label>'+
    '<input aria-label="Front strength" id=front-slider type=range min=1 max="'+available+'" value="'+Math.max(1,Math.floor(available/4))+'">'+
    '<small id=front-home></small><div id=error role=alert></div><div class=actions><button class=primary id=front-submit disabled>Launch offensive</button></div></form>';
  const men=$("front-men"),slider=$("front-slider");
  function allocation(){ $("front-home").textContent=Math.max(0,available-Number(men.value))+" available after deployment"; }
  men.oninput=()=>{slider.value=men.value;allocation();};
  slider.oninput=()=>{men.value=slider.value;allocation();};
  allocation();
  const plan=(world,end)=>{
    const f=planLanding({land:true,realm,target,end,arrived:true},world);
    if(f.warId!==war.id) throw Error("The war changed. Reopen the war room.");
    if(landOrders(world).some(o=>o.realm===realm&&Math.hypot(o.end[0]-end[0],o.end[1]-end[1])<50))
      throw Error("Another front is already fighting here. Choose a different position.");
    return f;
  };
  draft.onDestination=()=>{
    $("front-submit").disabled=true;
    try{
      const f=plan(entries,draft.points[0]);
      $("front-preview").textContent=f.defenders+" local defenders · "+f.forts+" forts · +"+f.armor+"% protection";
      $("front-submit").disabled=false;
    }catch(err){$("front-preview").textContent=err.message;}
  };
  $("cancel").onclick=()=>{if(!busy){draft=null;render();}};
  $("front-form").onsubmit=async ev=>{
    ev.preventDefault();
    if(busy||!draft?.points.length||!(await requireUnlock(realm,"launch a front"))||busy)return;
    busy=true;revision++;
    try{
      const res=await fetch("/api");
      if(!res.ok)throw Error("Could not verify the front.");
      const world=await res.json(),n=Number(men.value);
      if(!Number.isSafeInteger(n)||n<1||n>realmStats(realm,world).army)throw Error("Not enough available troops.");
      const f=plan(world,draft.points[0]);
      f.start=Date.now();f.key=crypto.randomUUID();
      entries=world;
      await postRecord(setFront({name:LAND_PREFIX+draft.points[0].join(", "),type:"lore",realm,points:[],author:"",culture:"",lore:""},f,n,"Offensive launched"));
      draft=null;render();
    }catch(err){$("error").textContent=err.message;}
    finally{busy=false;}
  };
  map.update(entries,draft);
}

function finishOrder(entry,remaining,note) {
  if(entry.name.startsWith(LAND_PREFIX)) return {...entry,name:"⚑ Front report · "+entry.name.slice(LAND_PREFIX.length),
    lore:note+" · "+remaining+" survivors returned home"};
  return setFront(entry,null,remaining,note);
}
function frontStatus(ship) {
  const f = readFront(ship);
  if (!f) return ship.campaign ? "Campaign complete · Survivors ready" :
    ship.entry.lore.includes("Landing repelled") ? "Landing repelled · Reinforce to retry" : "";
  const p = progress(f,ship.troops);
  const label = f.warId ? realmName(f.enemy,entries) + " · " : "Unclaimed land · ";
  return label + (p.done ? (p.wins ? "Securing territory" : "Attack repelled") :
    p.remaining ? (ship.troops-p.losses) + " vs " + (f.defenders-p.defLoss) +
      " defenders · " + p.remaining + "s" :
      "Advancing · " + Math.round(100*p.count/f.points.length) + "%");
}

let lastArmyPanel, nextFrontAttempt = 0;
async function tickFronts() {
  if ($("army-rankings") && Date.now()-lastRankUpdate>=5000) {
    lastRankUpdate=Date.now();
    const ranking=allRealmIds(entries).map(i=>realmStats(i,entries)).sort((a,b)=>b.army-a.army);
    const html=armyRankings(ranking);
    if ($("army-rankings").innerHTML!==html) $("army-rankings").innerHTML=html;
  }
  if ($("live-army")) {
    const html=armyPanel(getSession()?.realm);
    if (html!==lastArmyPanel) { $("live-army").innerHTML=html; lastArmyPanel=html; }
  }
  if (draft || busy || !entries.some(e => e.type === "lore" && e.lore?.includes("Advance: "))) return;
  const ships = [...landOrders(entries),...parseShips(entries)];
  const fronts = [];
  let ready;
  for (const ship of ships) {
    const f = readFront(ship);
    if (!f) continue;
    const p = progress(f, ship.troops);
    const label = document.querySelector('[data-front-status="' + ship.id + '"]');
    if (label) label.textContent = frontStatus(ship);
    if (p.count) fronts.push({realm:ship.realm,enemy:f.enemy,points:f.points.slice(0,p.count)});
    if ((p.done || (f.warId && !parseWars(entries).some(w=>w.id===f.warId && w.active))) && ship.realm === getSession()?.realm && isRealmUnlocked(ship.realm))
      ready ??= ship;
  }
  map.fronts(fronts);
  if (!ready || Date.now() < nextFrontAttempt) return;
  busy = true;
  revision++;
  try {
    const res = await fetch("/api");
    if (!res.ok) throw Error("Waiting for the shared atlas.");
    entries = await res.json();
    const ship = [...landOrders(entries),...parseShips(entries)].find(s => s.id === ready.id && s.realm === ready.realm);
    const f = ship && readFront(ship);
    if (!f) return;
    const war = parseWars(entries).find(w => w.id === f.warId && w.active &&
      ((w.attacker === ship.realm && w.defender === f.enemy) ||
       (w.defender === ship.realm && w.attacker === f.enemy)));
    const stop = reason => postRecord(finishOrder(ship.entry,ship.troops,reason));
    if (f.warId && !war) return await stop("Landing cancelled: war ended");
    if (!progress(f,ship.troops).done) return;
    const tag = "Landing ID: " + ship.id + "/" + f.start;
    if (entries.some(e => e.type === "region" && e.lore?.includes(tag)))
      return await stop("Landing already recorded");
    let current;
    try { current = planLanding(ship,entries); }
    catch (err) { return await stop("Landing cancelled: " + err.message); }
    if (current.warId !== f.warId || current.enemy !== f.enemy)
      return await stop("Landing cancelled: border changed");
    const {wins,losses,defLoss} = progress(f,ship.troops);
    if (!wins) {
      await postRecord(finishOrder(ship.entry,ship.troops-losses,"Attack repelled · lost " + losses));
      if (war) await postRecord({...war.entry,lore:war.entry.lore +
        "\nAttack repelled. Casualties: #" + ship.realm + " -" + losses + ", #" + f.enemy + " -" + defLoss+" @"+Date.now()});
      return;
    }
    const region = {realm:ship.realm,landFront:ship.land,type:"region",landingKey:f.key,name:"",author:"",culture:"",
      points:current.points,style:defaults("region"),shipId:ship.id,landingTroops:ship.troops,
      defenders:f.defenders,warId:f.warId,lore:tag + (war ? "" : "\nClaim: unclaimed")};
    if (war) {
      const captures = findCapturedStructures(region,entries).filter(e => e.realm === f.enemy);
      region.battle = {...computeBattle(ship.troops,f.defenders,region.points.length,captures),
        attLoss:losses,defLoss};
    }
    await publishRecord(region, "POST", true);
  } catch (err) {
    nextFrontAttempt = Date.now() + 10000;
    $("status").textContent = "Landing retry pending";
    console.warn("Landing sync failed",err.message);
  } finally {
    busy = false;
    if (!draft && !panel.querySelector("form")) render();
    else if (!draft) map.update(entries, null);
  }
}

let refreshing = false;
async function refresh() {
  if (refreshing || busy || draft || panel.querySelector("form")) return;
  refreshing = true;
  const seq = revision;
  let next;
  try {
    const res = await fetch("/api");
    if (!res.ok) throw Error();
    next = await res.json();
  } catch {
    $("status").textContent = "Offline · retrying";
    return;
  } finally {
    refreshing = false;
  }
  if (seq !== revision || busy || draft || panel.querySelector("form")) return;
  $("status").textContent = "Connected";
  // Preserve the point arrays that key the terrain and ownership caches.
  const previous = new Map(entries.map(e => [e.id, e]));
  const merged = next.map(e => {
    const old = previous.get(e.id);
    return old && old.version === e.version && old.updated === e.updated ? old : e;
  });
  if (merged.length !== entries.length || merged.some((e, i) => e !== entries[i])) {
    entries = merged;
    render();
  }
  checkDiplomacyAlerts();
}
function strengthCard(id) {
  const s = realmStats(id, entries);
  const t = tradeStats(id, entries);
  const caps = buildCaps(id, entries);
  return (
    '<div class="strength-card"><div class="war-clock-head"><strong>Army ' +
    s.army +
    "</strong><span>+" +
    s.supplyBonusPct +
    "% supply · Trade Lv." +
    t.level +
    " (" +
    t.xp +
    " XP" +
    (t.xpPerMin ? ", +" + t.xpPerMin + "/min" : "") +
    ')</span></div><div class="strength-grid"><div><b>' +
    s.cities +
    "/" +
    caps.city.max +
    "</b><small>Cities</small></div><div><b>" +
    s.strongholds +
    "/" +
    caps.stronghold.max +
    "</b><small>Forts</small></div><div><b>" +
    s.ports +
    "/" +
    caps.port.max +
    "</b><small>Ports</small></div><div><b>" +
    s.roads +
    "</b><small>Roads</small></div><div><b>" +
    s.shipping +
    "</b><small>Sea lanes</small></div><div><b>" +
    s.battleLosses +
    '</b><small>Recovering</small></div></div><div class="war-meta" style="margin-top:8px">' +
    (s.warCooldownMs > 0
      ? "War cooldown: " + formatDuration(s.warCooldownMs)
      : "Campaign ready") +
    (s.treaties.length ? " · " + s.treaties.length + " treaties" : "") +
    (s.activeWarCount
      ? '<br><span class="debuff">Wartime: ' +
        s.warSupplyPct +
        '% supply</span> · <span class="buff">+' +
        s.warArmyPct +
        "% rally</span>"
      : "") +
    (s.attritionArmyPct < 0
      ? '<br><span class="debuff">Conquest attrition: ' +
        s.attritionArmyPct +
        "% army" +
        (s.attritionSupplyPct < 0 ? ", " + s.attritionSupplyPct + "% supply" : "") +
        "</span>"
      : "") +
    (s.battleLosses > 0
      ? '<br><span class="debuff">Recovering: -' +
        s.battleLosses +
        " army</span>"
      : "") +
    (s.shipsAtSea > 0 || s.shipArmyCost > 0
      ? '<br><span class="debuff">Deployed fleet (' +
        s.shipsAtSea +
        " at sea): -" +
        s.shipArmyCost +
        " army" +
        (s.shipSupplyPct ? ", " + s.shipSupplyPct + "% supply" : "") +
        "</span>"
      : "") +
    (s.settlement?.count
      ? '<br><span>Post-war terms: ' +
        (s.settlement.supplyPct
          ? '<span class="' +
            (s.settlement.supplyPct > 0 ? "buff" : "debuff") +
            '">' +
            (s.settlement.supplyPct > 0 ? "+" : "") +
            s.settlement.supplyPct +
            "% supply</span> "
          : "") +
        (s.settlement.armyPct
          ? '<span class="' +
            (s.settlement.armyPct > 0 ? "buff" : "debuff") +
            '">' +
            (s.settlement.armyPct > 0 ? "+" : "") +
            s.settlement.armyPct +
            "% army</span> "
          : "") +
        (s.settlement.allowanceDelta
          ? '<span class="buff">+' +
            s.settlement.allowanceDelta +
            " dabs/szn</span>"
          : "") +
        "</span>"
      : "") +
    ' · <button type=button class=back data-go=war style="display:inline;padding:0;font-size:12px">Open war room</button></div></div>'
  );
}
function updateClock() {
  const el = $("era-clock");
  if (!el) return;
  const c = worldClock();
  const active = parseWars(entries).filter((w) => w.active).length;
  el.textContent = (active ? "⚔ " : "") + c.label;
}
const SESSION_KEY = "sultan-chronicles-session";
function getSession() {
  try {
    const raw = globalThis.localStorage?.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
function setSession(val) {
  try {
    if (val === null) globalThis.localStorage?.removeItem(SESSION_KEY);
    else globalThis.localStorage?.setItem(SESSION_KEY, JSON.stringify(val));
  } catch {}
}
function updateAccountButton() {
  const btn = $("account-btn");
  if (!btn) return;
  const s = getSession();
  if (s && Number.isInteger(s.realm)) {
    btn.textContent = "👑 " + realmName(s.realm, entries).replace(/^Sultan of /i, "");
  } else if (s && s.guest) {
    btn.textContent = "Sign in";
  } else {
    btn.textContent = "Sign in";
  }
}
function openLogin() {
  const screen = $("login-screen");
  const select = $("login-realm");
  const passWrap = $("login-pass-wrap");
  const pass = $("login-pass");
  const err = $("login-error");
  if (!screen || !select) return;
  const ids = allRealmIds(entries);
  select.innerHTML = ids
    .map(
      (i) =>
        '<option value="' +
        i +
        '">' +
        (hasRealmKey(i) ? "🔒 " : "") +
        esc(realmName(i, entries)) +
        "</option>",
    )
    .join("");
  const current = getSession();
  if (current && Number.isInteger(current.realm) && ids.includes(current.realm))
    select.value = current.realm;
  const syncPass = () => {
    const locked = hasRealmKey(Number(select.value)) && !isRealmUnlocked(Number(select.value));
    passWrap.hidden = !locked;
    pass.required = locked;
    err.textContent = "";
  };
  select.onchange = syncPass;
  syncPass();
  pass.value = "";
  screen.hidden = false;
  $("login-guest").onclick = () => {
    setSession({ guest: true });
    screen.hidden = true;
    updateAccountButton();
  };
  $("login-form").onsubmit = async (ev) => {
    ev.preventDefault();
    const id = Number(select.value);
    if (hasRealmKey(id) && !isRealmUnlocked(id)) {
      const ok = await verifyRealmKey(id, pass.value);
      if (!ok) {
        err.textContent = "Incorrect ruler password for " + realmName(id, entries) + ".";
        pass.focus();
        return;
      }
    }
    realm = id;
    setSession({ realm: id });
    screen.hidden = true;
    updateAccountButton();
    render();
  };
}
if ($("account-btn")) $("account-btn").onclick = openLogin;
{
  const initial = getSession();
  if (initial && Number.isInteger(initial.realm)) realm = initial.realm;
  updateAccountButton();
  if (!initial) openLogin();
}
render();
refresh();
setInterval(refresh, 8000);
setInterval(tickFronts, 1000);
setInterval(updateClock, 30000);
setInterval(() => {
  if (!draft && !busy && !document.hidden) {
    map.tickFleet();
    if (location.hash === "#fleet" && $("launch-ship") && !$("reinforcements")) render();
  }
}, 5000);
setInterval(async () => {
  if (draft || busy) return;
  const my = getSession()?.realm;
  const now = Date.now();
  const surface = geography(entries);
  const label = worldClock(now).label;
  for (const botId of allRealmIds(entries).slice(0, 8)) {
    if (draft || busy) break;
    if (botId === my) continue;
    if (!isRealmOfflineForBot(botId, entries, now)) continue;
    const action = decideBotAction(botId, entries, surface, now);
    if (!action) continue;
    const payload = buildBotPayload(botId, action, label);
    if (!payload) continue;
    try {
      const saved = await postRecord(payload);
      entries = entries.filter((v) => v.id !== saved.id);
      entries.unshift(saved);
      map.update(entries, null);
      break;
    } catch {
      // Skip transient conflict on this tick.
    }
  }
}, BOT_TICK_MS);
if (typeof BUILD_VERSION !== "undefined") {
  const checkVersion = async () => {
    try {
      const r = await fetch("./version.json?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) return;
      const v = await r.json();
      if (v.build && v.build !== BUILD_VERSION && !draft && !busy && !panel.querySelector("form")) {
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
