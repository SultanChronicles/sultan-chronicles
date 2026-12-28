import { realmName } from "../game/realms.js";
import {
  worldClock,
  parseWarScores,
  parseSurrender,
  SETTLEMENT_TYPES,
  VICTORY_POINTS,
  WAR_PREFIX,
  TRUCE_PREFIX,
  PEACE_PREFIX,
} from "../game/era.js";
import { api } from "../runtime.js";
import { state } from "../state.js";
import { $, panel, esc } from "./dom.js";
export function bindPeace({
  allWars,
  getSession,
  go,
  openLogin,
  requireUnlock,
  render,
}) {
  for (const btn of panel.querySelectorAll("[data-peace]")) {
    btn.onclick = () => {
      const war = allWars.find((w) => w.id === btn.dataset.peace);
      if (!war) return;
      const att = realmName(war.attacker, state.entries);
      const def =
        war.defender !== null
          ? realmName(war.defender, state.entries)
          : "Opponent";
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
        "<div id=error role=alert></div><div class=actions><button class=primary>🕊 Send peace offer</button></div></form>";
      $("peace-cancel").onclick = () => go("war");
      $("peace-form").onsubmit = async (ev) => {
        ev.preventDefault();
        if (state.busy) return;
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
        state.busy = true;
        state.revision++;
        try {
          const res = await api({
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
                realmName(s.realm, state.entries) +
                ") in " +
                worldClock().label +
                "\nOutcome: " +
                outcome +
                (terms ? "\nTerms: " + terms : ""),
            }),
          });
          const saved = await res.json();
          if (!res.ok) throw Error(saved.error || "Could not send offer.");
          state.entries = state.entries.filter((v) => v.id !== saved.id);
          state.entries = [saved, ...state.entries];
          state.busy = false;
          go("war");
        } catch (err) {
          $("error").textContent = err.message;
        } finally {
          state.busy = false;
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
      const defScore =
        war.defender !== null ? scores.get(war.defender) || 0 : 0;
      const surrender = parseSurrender(war, state.entries);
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
            realmName(winner, state.entries) +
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
        esc(realmName(winner, state.entries)) +
        "</strong> decides the post-war terms (lasts 1 in-game year / 2 hrs).</p>" +
        "<label>Post-war settlement<select id=victory-term>" +
        termOpts +
        "</select></label><div id=error role=alert></div><div class=actions><button class=primary>🏆 Impose terms & end war</button></div></form>";
      $("victory-cancel").onclick = () => go("war");
      $("victory-form").onsubmit = async (ev) => {
        ev.preventDefault();
        if (state.busy) return;
        if (!(await requireUnlock(winner, "claim victory"))) return;
        const kind = $("victory-term").value;
        const info = SETTLEMENT_TYPES[kind];
        state.busy = true;
        state.revision++;
        try {
          const res = await api({
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...war.entry,
              name: PEACE_PREFIX + war.title,
              lore:
                war.entry.lore +
                "\n\n---\n🏆 DECISIVE VICTORY claimed by " +
                realmName(winner, state.entries) +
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
          state.entries = state.entries.filter((v) => v.id !== saved.id);
          state.entries = [saved, ...state.entries];
          state.busy = false;
          go("war");
        } catch (err) {
          $("error").textContent = err.message;
        } finally {
          state.busy = false;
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
      const other =
        war.proposedBy === war.attacker ? war.defender : war.attacker;
      if (s.realm !== other) {
        alert(
          "Only " +
            realmName(other, state.entries) +
            " can accept this peace offer.",
        );
        return;
      }
      if (!(await requireUnlock(s.realm, "accept peace"))) return;
      state.busy = true;
      state.revision++;
      try {
        const res = await api({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...war.entry,
            name: PEACE_PREFIX + war.title,
            lore:
              war.entry.lore +
              "\nAccepted by " +
              realmName(s.realm, state.entries) +
              " in " +
              worldClock().label +
              ".",
          }),
        });
        const saved = await res.json();
        if (!res.ok) throw Error(saved.error || "Could not accept treaty.");
        state.entries = state.entries.filter((v) => v.id !== saved.id);
        state.entries = [saved, ...state.entries];
        state.busy = false;
        render();
      } catch (err) {
        alert(err.message);
      } finally {
        state.busy = false;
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
      state.busy = true;
      state.revision++;
      try {
        const res = await api({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...war.entry,
            name: WAR_PREFIX + war.title,
            lore:
              war.entry.lore +
              "\nOffer rejected by " +
              realmName(s.realm, state.entries) +
              " in " +
              worldClock().label +
              " — war resumes!",
          }),
        });
        const saved = await res.json();
        if (!res.ok) throw Error(saved.error || "Could not reject treaty.");
        state.entries = state.entries.filter((v) => v.id !== saved.id);
        state.entries = [saved, ...state.entries];
        state.busy = false;
        render();
      } catch (err) {
        alert(err.message);
      } finally {
        state.busy = false;
      }
    };
  }
}
