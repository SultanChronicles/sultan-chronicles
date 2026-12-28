import { realmName, allRealmIds } from "../game/realms.js";
import {
  worldClock,
  parseWars,
  realmStats,
  buildOwnership,
} from "../game/era.js";
import { api } from "../runtime.js";
import { state } from "../state.js";
import { $, panel, esc } from "./dom.js";
export function bindMatchControls({ getSession, render, openLogin }) {
  const showMatchSummary = () => {
    const ownership = buildOwnership(state.entries);
    let totalLandPx = 0;
    const landByRealm = new Map();
    for (const [rid, rows] of ownership.entries()) {
      let px = 0;
      for (const row of rows) {
        if (!row?.length) continue;
        for (let k = 0; k < row.length; k += 2)
          px += (row[k + 1] ?? row[k]) - row[k];
      }
      landByRealm.set(rid, px);
      totalLandPx += px;
    }
    const warsWon = new Map();
    for (const w of parseWars(state.entries)) {
      if (!w.concluded) continue;
      const m = (w.entry?.lore || "").match(
        /Settlement:\s*\w+\s+winner\s+#(\d+)/,
      );
      if (m) {
        const id = Number(m[1]);
        warsWon.set(id, (warsWon.get(id) || 0) + 1);
      }
    }
    const rows = allRealmIds(state.entries)
      .map((id) => {
        const st = realmStats(id, state.entries);
        const px = landByRealm.get(id) || 0;
        const pct = totalLandPx
          ? Math.round((px / totalLandPx) * 1000) / 10
          : 0;
        const won = warsWon.get(id) || 0;
        const score = Math.round(
          pct * 10 + st.army / 40 + st.cities * 25 + won * 60,
        );
        return {
          id,
          name: realmName(id, state.entries),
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
      '</tbody></table><div class="actions" style="flex-wrap:wrap"><a class="primary" href="./replay.html" style="padding:10px 14px;border-radius:6px;text-decoration:none;background:var(--pine);color:#fff">📼 Watch archived V1 replay</a>' +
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
    if (!s || s.realm !== 2)
      return alert(
        "Only the admin (Sultan of Hildegar) can restart the match.",
      );
    if (
      !confirm(
        "Restart the match for everyone? This clears the end-match vote/results and reopens play.",
      )
    )
      return;
    const existing = state.entries.find((e) => e.id === "match-state");
    if (!existing) return render();
    try {
      const res = await api({
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: existing.id, version: existing.version }),
      });
      if (!res.ok) throw Error("Could not restart match.");
      state.entries = state.entries.filter((v) => v.id !== existing.id);
      render();
    } catch (err) {
      alert(err.message);
    }
  };
  const saveMatchState = async (endNow = false) => {
    const s = getSession();
    if (!s || !Number.isInteger(s.realm)) return openLogin();
    const existing = state.entries.find((e) => e.id === "match-state");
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
      const res = await api({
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
      state.entries = state.entries.filter((v) => v.id !== saved.id);
      state.entries.unshift(saved);
      if (concluded) showMatchSummary();
      else render();
    } catch (err) {
      alert(err.message);
    }
  };
  if ($("view-match-results"))
    $("view-match-results").onclick = showMatchSummary;
  if ($("restart-match")) $("restart-match").onclick = restartMatch;
  if ($("vote-end-match"))
    $("vote-end-match").onclick = () => saveMatchState(false);
  if ($("admin-end-match"))
    $("admin-end-match").onclick = () => {
      if (
        confirm(
          "End the match for everyone now and show the winner & standings?",
        )
      ) {
        saveMatchState(true);
      }
    };
}
