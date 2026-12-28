import { landOrders } from "../game/fronts.js";
import { realmName, allRealmIds } from "../game/realms.js";
import {
  worldClock,
  formatDuration,
  parseWars,
  parseTreaties,
  realmStats,
  parseWarScores,
  parseSurrender,
  VICTORY_POINTS,
} from "../game/era.js";
import { parseShips } from "../game/fleet.js";
import { state } from "../state.js";
import { panel, esc } from "./dom.js";
import { bindTreaties } from "./treaties.js";
import { bindMatchControls } from "./match.js";
import { bindCampaigns } from "./campaigns.js";
import { bindPeace } from "./peace.js";
export function renderWar({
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
}) {
  const clock = worldClock();
  const allWars = parseWars(state.entries);
  const ongoing = allWars.filter((w) => !w.concluded);
  const hasConflict = (a, b) =>
    ongoing.some(
      (w) =>
        (w.attacker === a && w.defender === b) ||
        (w.attacker === b && w.defender === a),
    );
  const treaties = allWars.filter((w) => w.concluded);
  const pacts = parseTreaties(state.entries);
  const ids = allRealmIds(state.entries);
  const ranking = ids
    .map((i) => realmStats(i, state.entries))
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
      if (!w.active || (w.attacker !== allyId && w.defender !== allyId))
        continue;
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
        esc(realmName(c.allyId, state.entries)) +
        "</strong> is at war with <strong>" +
        esc(realmName(c.enemyId, state.entries)) +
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
      const ms = state.entries.find((e) => e.id === "match-state");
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
        (myVoted
          ? "✓ Voted to end (" + votes.size + "/4)"
          : "🗳 Vote to end (" + votes.size + "/4)") +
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
    ongoing.filter((w) => w.active).length +
    " · Ceasefires · " +
    ongoing.filter((w) => w.pendingTruce).length +
    "</h3>" +
    (ongoing
      .map((w) => {
        const att = realmName(w.attacker, state.entries);
        const def =
          w.defender !== null
            ? realmName(w.defender, state.entries)
            : "Unknown";
        const scores = parseWarScores(w);
        const attScore = scores.get(w.attacker) || 0;
        const defScore = w.defender !== null ? scores.get(w.defender) || 0 : 0;
        const surrender = parseSurrender(w, state.entries);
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
              esc(realmName(surrender.loser, state.entries)) +
              " surrendered (" +
              surrender.citiesLost +
              "/" +
              surrender.startingCities +
              " cities lost, " +
              Math.round(
                (surrender.casualties / surrender.startingArmy) * 100,
              ) +
              "% casualties)"
            : w.pendingTruce
              ? " · ⏳ Ceasefire — awaiting " +
                esc(
                  realmName(
                    w.proposedBy === w.attacker ? w.defender : w.attacker,
                    state.entries,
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
            : myRealm !== w.attacker && myRealm !== w.defender
              ? ""
              : '<button type=button data-go="fleet">Fleet</button><button type=button data-conquer="' +
                w.id +
                '">Land front</button><button type=button data-peace="' +
                w.id +
                '">🕊 Offer peace</button>') +
          (!w.pendingTruce && (myRealm === w.attacker || myRealm === w.defender)
            ? (() => {
                const enemyId =
                  myRealm === w.attacker ? w.defender : w.attacker;
                return myAlliances
                  .map((tr) => (tr.realmA === myRealm ? tr.realmB : tr.realmA))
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
                      esc(realmName(allyId, state.entries)) +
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
            const att = realmName(w.attacker, state.entries);
            const def =
              w.defender !== null
                ? realmName(w.defender, state.entries)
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
        const a = realmName(tr.realmA, state.entries);
        const b =
          tr.realmB !== null ? realmName(tr.realmB, state.entries) : "All";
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
    '<div id="army-rankings">' +
    armyRankings(ranking) +
    "</div>";
  for (const b of panel.querySelectorAll("[data-focus-front]"))
    b.onclick = () => {
      const order = [
        ...landOrders(state.entries),
        ...parseShips(state.entries),
      ].find((o) => o.id === b.dataset.focusFront);
      if (order) map.focus(order.end);
    };
  bindTreaties({
    getSession,
    openLogin,
    ids,
    go,
    requireUnlock,
    pacts,
    render,
    ongoing,
    checkDeclaration,
  });
  bindMatchControls({ getSession, render, openLogin });
  bindCampaigns({
    getSession,
    openLogin,
    requireUnlock,
    postRecord,
    render,
    edit,
    ids,
    go,
    hasConflict,
    checkDeclaration,
    allWars,
    openLandFront,
  });
  bindPeace({ allWars, getSession, go, openLogin, requireUnlock, render });
}
