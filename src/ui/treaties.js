import { realmName } from "../game/realms.js";
import {
  worldClock,
  formatDuration,
  TREATY_TYPES,
  TREATY_PREFIX,
  TREATY_OFFER_PREFIX,
  WAR_PREFIX,
} from "../game/era.js";
import { api } from "../runtime.js";
import { state } from "../state.js";
import { $, panel, esc } from "./dom.js";
export function bindTreaties({
  getSession,
  openLogin,
  ids,
  go,
  requireUnlock,
  pacts,
  render,
  ongoing,
  checkDeclaration,
}) {
  $("sign-treaty").onclick = () => {
    const first = getSession()?.realm;
    if (!Number.isInteger(first)) return openLogin();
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
      "</select></label>" +
      "<label>Army transfer <output id=treaty-army-out>0</output><input id=treaty-army type=range min=-300 max=300 step=10 value=0></label>" +
      "<label>Supply exchange <output id=treaty-supply-out>0%</output><input id=treaty-supply type=range min=-50 max=50 step=5 value=0></label>" +
      "<label>Duration <output id=treaty-dur-out>4 seasons (1 yr)</output><input id=treaty-dur type=range min=1 max=12 step=1 value=4></label>" +
      '<p id=treaty-exchange-preview style="font-size:12px;opacity:.85;margin:-4px 0 8px">Using preset treaty buffs/debuffs. Move sliders to set a custom army/supply swap.</p>' +
      '<label>Treaty name<input required maxlength=90 id=treaty-title placeholder="e.g. Strait Trade Accord"></label>' +
      '<label>Terms (optional)<textarea rows=3 id=treaty-notes placeholder="Conditions, borders, tariffs, or pledges."></textarea></label>' +
      "<div id=error role=alert></div><div class=actions><button class=primary>📜 Send offer</button></div></form>";
    $("treaty-a").value = first;
    $("treaty-a").disabled = true;
    $("treaty-b").value = ids.find((i) => i !== first) ?? first;
    const updateTreatyPreview = () => {
      const sendArmy = Number($("treaty-army").value);
      const recvSupply = Number($("treaty-supply").value);
      const nameA = realmName(Number($("treaty-a").value), state.entries);
      const nameB = realmName(Number($("treaty-b").value), state.entries);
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
        s +
        " season" +
        (s === 1 ? "" : "s") +
        " (" +
        formatDuration(s * 5 * 60000) +
        ")";
    };
    $("treaty-a").onchange = updateTreatyPreview;
    $("treaty-b").onchange = updateTreatyPreview;
    $("treaty-cancel").onclick = () => go("war");
    $("treaty-form").onsubmit = async (ev) => {
      ev.preventDefault();
      if (state.busy) return;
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
      state.busy = true;
      state.revision++;
      try {
        const res = await api({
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
              realmName(b, state.entries) +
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
  for (const btn of panel.querySelectorAll("[data-accept-treaty]")) {
    btn.onclick = async () => {
      const tr = pacts.find((p) => p.id === btn.dataset.acceptTreaty);
      if (!tr) return;
      const s = getSession();
      if (!s || !Number.isInteger(s.realm)) return openLogin();
      if (s.realm !== tr.realmB) {
        alert(
          "Only " +
            realmName(tr.realmB, state.entries) +
            " can accept this treaty offer.",
        );
        return;
      }
      if (!(await requireUnlock(s.realm, "accept treaty"))) return;
      state.busy = true;
      state.revision++;
      try {
        const res = await api({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...tr.entry,
            name: TREATY_PREFIX + tr.title,
            lore:
              tr.entry.lore +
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
  for (const btn of panel.querySelectorAll("[data-reject-treaty]")) {
    btn.onclick = async () => {
      const tr = pacts.find((p) => p.id === btn.dataset.rejectTreaty);
      if (!tr) return;
      const s = getSession();
      if (!s || !Number.isInteger(s.realm)) return openLogin();
      if (s.realm !== tr.realmB) {
        alert(
          "Only " +
            realmName(tr.realmB, state.entries) +
            " can reject this treaty offer.",
        );
        return;
      }
      if (!(await requireUnlock(s.realm, "reject treaty"))) return;
      if (!confirm("Reject treaty offer '" + tr.title + "'?")) return;
      state.busy = true;
      state.revision++;
      try {
        const res = await api({
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: tr.id, version: tr.entry.version }),
        });
        if (!res.ok) throw Error("Could not reject treaty.");
        state.entries = state.entries.filter((v) => v.id !== tr.id);
        state.busy = false;
        render();
      } catch (err) {
        alert(err.message);
      } finally {
        state.busy = false;
      }
    };
  }
  for (const btn of panel.querySelectorAll("[data-revoke]")) {
    btn.onclick = async () => {
      const tr = pacts.find((p) => p.id === btn.dataset.revoke);
      if (!tr || !confirm("Revoke treaty '" + tr.title + "'?")) return;
      if (!(await requireUnlock(tr.realmA, "revoke this treaty"))) return;
      state.busy = true;
      state.revision++;
      try {
        const res = await api({
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: tr.id, version: tr.entry.version }),
        });
        const saved = await res.json();
        if (!res.ok) throw Error(saved.error || "Could not revoke treaty.");
        state.entries = state.entries.filter((v) => v.id !== tr.id);
        state.busy = false;
        render();
      } catch (err) {
        alert(err.message);
      } finally {
        state.busy = false;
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
      state.busy = true;
      state.revision++;
      try {
        await checkDeclaration(s.realm, enemyId);
        const res = await api({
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
              realmName(enemyId, state.entries) +
              ")\nHonoring alliance with #" +
              allyId +
              " (" +
              realmName(allyId, state.entries) +
              ")",
            culture: "",
            points: [],
          }),
        });
        if (!res.ok) throw Error("Could not join war.");
        const saved = await res.json();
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
  for (const btn of panel.querySelectorAll("[data-call-ally]")) {
    btn.onclick = async () => {
      const w = ongoing.find((x) => x.id === btn.dataset.callAlly);
      const allyId = Number(btn.dataset.allyId);
      if (!w || !Number.isInteger(allyId)) return;
      const my = getSession()?.realm;
      if (!Number.isInteger(my)) return openLogin();
      if (!(await requireUnlock(my, "send a Call to Arms"))) return;
      state.busy = true;
      state.revision++;
      try {
        const res = await api({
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
        state.entries = state.entries.filter((v) => v.id !== saved.id);
        state.entries = [saved, ...state.entries];
        state.busy = false;
        alert("Call to Arms sent to " + realmName(allyId, state.entries) + "!");
        render();
      } catch (err) {
        alert(err.message);
      } finally {
        state.busy = false;
      }
    };
  }
}
