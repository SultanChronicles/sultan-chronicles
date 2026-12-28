import { landOrders, readFront, setFront } from "../game/fronts.js";
import { realmName } from "../game/realms.js";
import {
  worldClock,
  formatDuration,
  activeTreatyBetween,
  realmStats,
  realmsShareBorder,
  buildOwnership,
  WAR_PREFIX,
} from "../game/era.js";
import { hasRealmKey, isRealmUnlocked } from "../keys.js";
import { parseShips, landedCrew } from "../game/fleet.js";
import { api } from "../runtime.js";
import { state } from "../state.js";
import { $, panel, esc } from "./dom.js";
export function bindCampaigns({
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
}) {
  for (const btn of panel.querySelectorAll("[data-defend-front]")) {
    btn.onclick = async () => {
      const s = getSession();
      if (!s || !Number.isInteger(s.realm)) return openLogin();
      const order = [
        ...landOrders(state.entries),
        ...parseShips(state.entries),
      ].find((o) => o.id === btn.dataset.defendFront);
      const f = order && readFront(order);
      if (!order || !f || f.enemy !== s.realm) return;
      const avail = realmStats(s.realm, state.entries).army;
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
        state.entries = state.entries.filter((v) => v.id !== saved.id);
        state.entries.unshift(saved);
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
      const order = [
        ...landOrders(state.entries),
        ...parseShips(state.entries),
      ].find((o) => o.id === btn.dataset.boostFront);
      const f = order && readFront(order);
      if (!order || !f || order.realm !== s.realm) return;
      const avail = realmStats(s.realm, state.entries).army;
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
        state.entries = state.entries.filter((v) => v.id !== saved.id);
        state.entries.unshift(saved);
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
    state.realm = s.realm;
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
          '<option value="' +
          i +
          '">' +
          esc(realmName(i, state.entries)) +
          "</option>",
      )
      .join("");
    const myRealm = getSession()?.realm;
    panel.innerHTML =
      '<form id="war-form"><button type=button id="war-cancel" class=back>‹ War room</button><h2>Declare war</h2>' +
      "<p>For a naval attack, choose Fleet → Occupy land after docking. Select a point on a shared border to launch a land front.</p>" +
      "<label>Attacker<select id=war-attacker>" +
      options +
      "</select></label><label>Target realm<select id=war-defender>" +
      options +
      '</select></label><label>War name<input required maxlength=90 id=war-title placeholder="e.g. War of the Strait"></label>' +
      '<label>Casus belli / terms<textarea rows=4 required id=war-notes placeholder="State why war is declared and what territory is claimed."></textarea></label>' +
      "<div id=error role=alert></div><div class=actions><button class=primary>Publish declaration</button></div></form>";
    $("war-attacker").value = attacker;
    $("war-attacker").disabled = true;
    $("war-defender").value = ids.find((i) => i !== attacker) ?? attacker;
    $("war-cancel").onclick = () => go("war");
    $("war-form").onsubmit = async (ev) => {
      ev.preventDefault();
      if (state.busy) return;
      const att = Number($("war-attacker").value);
      const def = Number($("war-defender").value);
      if (att === def) {
        $("error").textContent = "Choose a different target realm.";
        return;
      }
      if (hasConflict(att, def)) {
        $("error").textContent =
          "There is already a war or pending ceasefire with this realm.";
        return;
      }
      const activeTreaty = activeTreatyBetween(att, def, state.entries);
      if (activeTreaty) {
        $("error").textContent =
          "Cannot declare war on " +
          realmName(def, state.entries) +
          ' while "' +
          activeTreaty.title +
          '" is active (' +
          formatDuration(activeTreaty.remainingMs) +
          " left).";
        return;
      }
      if (!(await requireUnlock(att, "declare war"))) return;
      const title = $("war-title").value.trim();
      const notes = $("war-notes").value.trim();
      const stats = realmStats(att, state.entries);
      state.busy = true;
      state.revision++;
      try {
        await checkDeclaration(att, def);
        const res = await api({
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
              realmName(def, state.entries) +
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
  for (const btn of panel.querySelectorAll("[data-conquer]")) {
    btn.onclick = () => {
      const war = allWars.find((w) => w.id === btn.dataset.conquer);
      if (!war) return;
      const s = getSession();
      if (!s || !Number.isInteger(s.realm)) return openLogin();
      if (s.realm !== war.attacker && s.realm !== war.defender) {
        alert(
          "Only " +
            realmName(war.attacker, state.entries) +
            (war.defender !== null
              ? " or " + realmName(war.defender, state.entries)
              : "") +
            " can launch this offensive.",
        );
        return;
      }
      const enemyRealm = s.realm === war.attacker ? war.defender : war.attacker;
      const ownership = buildOwnership(state.entries);
      const borders =
        enemyRealm !== null &&
        realmsShareBorder(s.realm, enemyRealm, ownership);
      if (!borders)
        return alert(
          "No shared land border. Use Fleet to send a landing force.",
        );
      const openConquest = () => {
        state.realm = s.realm;
        openLandFront(war, state.realm, enemyRealm);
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
}
