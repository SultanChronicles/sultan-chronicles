import { planLanding, readFront, setFront, progress } from "../game/fronts.js";
import { geography } from "../map/geography.js";
import { realmName } from "../game/realms.js";
import {
  worldClock,
  formatDuration,
  parseWars,
  isAtWarWith,
  realmStats,
  buildCaps,
  buildOwnership,
  ownerAt,
} from "../game/era.js";
import {
  SHIP_PREFIX,
  computeVoyage,
  parseShips,
  ambientTradeShips,
  nearbyEnemyShips,
  navalBattle,
  BATTLE_RADIUS,
} from "../game/fleet.js";
import { api } from "../runtime.js";
import { state } from "../state.js";
import { $, panel, esc } from "./dom.js";
export function renderFleet({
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
}) {
  const now = Date.now();
  const surface = geography(state.entries);
  const ships = parseShips(state.entries, now, surface);
  const traders = ambientTradeShips(state.entries, now);
  const enRoute = ships.filter((s) => !s.arrived);
  const docked = ships.filter((s) => s.arrived);
  const myRealm = getSession()?.realm;
  const active = parseWars(state.entries, now).filter((w) => w.active);
  const activeWarCheck = (a, b) =>
    active.some(
      (w) =>
        (w.attacker === a && w.defender === b) ||
        (w.attacker === b && w.defender === a),
    );
  docked.sort(
    (a, b) => Number(b.realm === myRealm) - Number(a.realm === myRealm),
  );
  const reserves = Number.isInteger(myRealm)
    ? realmStats(myRealm, state.entries, now).army
    : 0;
  const landingInfo = new Map();
  for (const ship of docked) {
    if (ship.realm !== myRealm || readFront(ship)) continue;
    landingInfo.set(ship.id, inspectLanding(ship, reserves));
  }
  const captureBtns = (s) => {
    if (myRealm !== s.realm) return "";
    const near = nearbyEnemyShips(
      s,
      state.entries,
      now,
      activeWarCheck,
      BATTLE_RADIUS,
      surface,
      ships,
      traders,
    );
    return [
      ...near.launched.map(
        (t) =>
          '<button type=button class=primary data-battle-ship="' +
          t.id +
          '" data-captor="' +
          s.id +
          '">⚔ Battle ' +
          esc(t.name) +
          " (" +
          t.troops +
          " men · " +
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
          esc(realmName(s.realm, state.entries)) +
          " · " +
          (s.expressway
            ? "⚡ 2× Expressway (160 px/min)"
            : "Open sea (80 px/min)") +
          " · " +
          s.troops +
          " men" +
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
              esc(realmName(s.realm, state.entries)) +
              " · Arrived · " +
              s.troops +
              " men" +
              (s.occupied
                ? " · Settled · Enemy fronts only"
                : " · 220 px radius") +
              '<br><span data-front-status="' +
              s.id +
              '">' +
              esc(landingInfo.get(s.id)?.text ?? frontStatus(s)) +
              "</span>" +
              '</small><div class="actions" style="margin:0">' +
              captureBtns(s) +
              (s.realm === myRealm
                ? '<button type=button data-reinforce="' +
                  s.id +
                  '"' +
                  (reserves ? "" : " disabled") +
                  ">Reinforce · " +
                  reserves +
                  " available</button>"
                : "") +
              (s.realm === myRealm && !readFront(s)
                ? '<button type=button data-scuttle="' +
                  s.id +
                  '">Recall</button>'
                : "") +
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
      const cap = buildCaps(s.realm, state.entries).port;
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
      const curOwner = ownerAt(px, py, buildOwnership(state.entries));
      if (curOwner !== null && curOwner !== s.realm) {
        alert(
          "That coast belongs to " +
            realmName(curOwner, state.entries) +
            ". Occupy it in war before building a port.",
        );
        return;
      }
      if (curOwner === null) {
        state.busy = true;
        state.revision++;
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
          state.entries = state.entries.filter((v) => v.id !== saved.id);
          state.entries.unshift(saved);
        } catch (err) {
          alert(err.message);
          state.busy = false;
          return;
        } finally {
          state.busy = false;
        }
      }
      state.realm = s.realm;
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
      form.innerHTML =
        '<label>Send men<input type=number required min=1 step=1 max="' +
        reserves +
        '" value="' +
        reserves +
        '"></label><input type=range aria-label="Men to send" min=1 max="' +
        reserves +
        '" value="' +
        reserves +
        '"><small></small><div class=actions><button class=primary>Send now</button><button type=button>Cancel</button></div>';
      btn.closest(".ship-card").append(form);
      const [input, slider] = form.querySelectorAll("input");
      const show = () => {
        form.querySelector("small").textContent =
          Math.max(0, reserves - Number(input.value)) + " men left at home";
      };
      input.oninput = () => {
        slider.value = input.value;
        show();
      };
      slider.oninput = () => {
        input.value = slider.value;
        show();
      };
      form.querySelector("button[type=button]").onclick = () => form.remove();
      show();
      form.onsubmit = async (event) => {
        event.preventDefault();
        const men = Number(input.value);
        if (
          state.busy ||
          !(await requireUnlock(myRealm, "reinforce this ship")) ||
          state.busy
        )
          return;
        state.busy = true;
        state.revision++;
        try {
          const res = await api();
          if (!res.ok) throw Error("Could not check home manpower.");
          state.entries = await res.json();
          const ship = parseShips(state.entries).find(
            (s) =>
              s.id === btn.dataset.reinforce &&
              s.realm === myRealm &&
              s.arrived,
          );
          if (!ship) throw Error("That landing is no longer available.");
          const available = realmStats(myRealm, state.entries).army;
          if (!available) throw Error("No men are available at home.");
          const attack = readFront(ship);
          if (attack && !progress(attack, ship.troops).remaining)
            throw Error(
              "This fight is over. Reinforce after the result is recorded.",
            );
          if (!Number.isSafeInteger(men) || men < 1 || men > available)
            throw Error("Choose a whole number from 1 to " + available + ".");
          if (attack) (attack.waves ??= []).push([Date.now(), men]);
          const update = await api({
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              setFront(
                ship.entry,
                attack,
                ship.troops + men,
                "Reinforced: +" + men + " in " + worldClock().label,
              ),
            ),
          });
          if (!update.ok)
            throw Error("Reinforcement failed. Check the fleet and try again.");
          const saved = await update.json();
          state.entries = [
            saved,
            ...state.entries.filter((e) => e.id !== saved.id),
          ];
        } catch (err) {
          alert(err.message);
        } finally {
          state.busy = false;
          render();
        }
      };
    };
  }
  for (const btn of panel.querySelectorAll("[data-battle-ship]")) {
    btn.onclick = async () => {
      if (state.busy) return;
      const attacker = ships.find((x) => x.id === btn.dataset.captor);
      const target = ships.find((x) => x.id === btn.dataset.battleShip);
      if (
        !attacker ||
        !target ||
        !(await requireUnlock(attacker.realm, "fight a naval battle"))
      )
        return;
      if (
        state.busy ||
        !confirm(
          "Battle " +
            target.name +
            "? " +
            attacker.troops +
            " vs " +
            target.troops +
            " men. The losing ship sinks. Equal crews draw.",
        )
      )
        return;
      state.busy = true;
      state.revision++;
      try {
        // A voyage may have moved or been recalled since the panel opened.
        const snapshot = await api();
        if (!snapshot.ok) throw Error("Could not verify the fleets.");
        const latest = await snapshot.json();
        const current = parseShips(latest, Date.now(), geography(latest));
        const lookup = (ship) =>
          current.find(
            (x) =>
              x.id === ship.id &&
              x.realm === ship.realm &&
              x.entry.version === ship.entry.version,
          );
        const battle = navalBattle(lookup(attacker), lookup(target), (a, b) =>
          isAtWarWith(a, b, latest),
        );
        state.entries = latest;
        if (!battle) {
          alert("Draw. Both ships remain in service.");
          return;
        }
        const res = await api({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...battle.report,
            lore:
              battle.report.lore +
              "\nCasualties: #" +
              battle.loser.realm +
              " -" +
              battle.loser.troops +
              ", #" +
              battle.winner.realm +
              " -0 @" +
              Date.now(),
          }),
        });
        if (!res.ok)
          throw Error(
            "Battle could not be recorded. Check the fleet and try again.",
          );
        const saved = await res.json();
        state.entries = [
          saved,
          ...state.entries.filter((v) => v.id !== saved.id),
        ];
        alert(battle.result + " " + battle.loser.name + " sank.");
      } catch (err) {
        alert(err.message);
      } finally {
        state.busy = false;
        render();
      }
    };
  }
  for (const btn of panel.querySelectorAll("[data-seize-lane]")) {
    btn.onclick = async () => {
      const laneId = btn.dataset.seizeLane;
      const captor = ships.find((x) => x.id === btn.dataset.captor);
      if (!captor || !requireSessionRealm(captor.realm, "seize enemy cargo"))
        return;
      if (!(await requireUnlock(captor.realm, "seize enemy cargo"))) return;
      state.busy = true;
      state.revision++;
      try {
        const res = await api({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...captor.entry,
            lore:
              (captor.entry.lore || "") +
              (/^Departure: /m.test(captor.entry.lore)
                ? ""
                : "\nDeparture: " + new Date(captor.entry.updated).getTime()) +
              "\nRaided: " +
              laneId +
              "@" +
              Date.now(),
          }),
        });
        if (!res.ok) throw Error("Could not seize cargo.");
        const saved = await res.json();
        state.entries = state.entries.filter((v) => v.id !== saved.id);
        state.entries = [saved, ...state.entries];
        state.busy = false;
        alert(captor.name + " seized enemy trade cargo! (+15 Trade XP)");
        render();
      } catch (err) {
        alert(err.message);
      } finally {
        state.busy = false;
      }
    };
  }
  for (const btn of panel.querySelectorAll("[data-occupy-ship]")) {
    btn.onclick = async () => {
      if (
        state.busy ||
        !(await requireUnlock(myRealm, "occupy land")) ||
        state.busy
      )
        return;
      state.busy = true;
      state.revision++;
      try {
        const res = await api();
        if (!res.ok) throw Error("Could not verify this landing.");
        state.entries = await res.json();
        const ship = parseShips(state.entries).find(
          (s) => s.id === btn.dataset.occupyShip && s.realm === myRealm,
        );
        if (!ship || readFront(ship))
          throw Error("This ship is no longer available.");
        if (!ship.troops)
          throw Error("Reinforce this ship before occupying land.");
        const front = planLanding(ship, state.entries);
        front.start = Date.now();
        front.key = crypto.randomUUID();
        await postRecord(
          setFront(ship.entry, front, ship.troops, "Landing started"),
        );
        map.focus(ship.end);
      } catch (err) {
        alert(err.message);
      } finally {
        state.busy = false;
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
      state.busy = true;
      state.revision++;
      try {
        const res = await api({
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: s.id, version: s.entry.version }),
        });
        if (!res.ok) throw Error("Could not recall ship.");
        state.entries = state.entries.filter((v) => v.id !== s.id);
        state.busy = false;
        render();
      } catch (err) {
        alert(err.message);
      } finally {
        state.busy = false;
      }
    };
  }
  $("launch-ship").onclick = () => {
    const s = getSession();
    if (!s || !Number.isInteger(s.realm)) return openLogin();
    const myPorts = state.entries.filter(
      (e) => e.type === "port" && e.realm === s.realm && e.points?.length,
    );
    if (!myPorts.length) {
      const myRealm = getSession()?.realm;
      panel.innerHTML =
        '<button class=back data-go="fleet">‹ Fleet</button><h2>Port required</h2><p>' +
        esc(realmName(s.realm, state.entries)) +
        ' has no built port yet. Ships can only depart from a port.</p><button class="primary wide" data-go="port">＋ Establish a port</button>';
      return;
    }
    const allPorts = state.entries.filter(
      (e) => e.type === "port" && e.points?.length,
    );
    state.draft = { type: "ship-dest", realm: s.realm, points: [] };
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
            esc(displayName(p) + " · " + realmName(p.realm, state.entries)) +
            "</option>",
        )
        .join("");
    const launchStats = realmStats(s.realm, state.entries);
    const maxMen = launchStats.army;
    const defaultMen = Math.min(maxMen, launchStats.activeWarCount ? 30 : 0);
    panel.innerHTML =
      '<form id="ship-form"><button type=button id="ship-cancel" class=back>‹ Fleet</button><h2>Launch ship</h2>' +
      "<label>Departure port<select id=ship-origin>" +
      portOpts +
      "</select></label><label>Destination<select id=ship-dest>" +
      destOpts +
      '</select></label><div id="ship-eta" class="campaign-strip">Tap the map to choose a destination (or pick a port).</div>' +
      "<label>Troops embarked <output id=ship-troops-out>" +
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
      "<div id=error role=alert></div><div class=actions><button class=primary>⛵ Set sail</button></div></form>";
    $("ship-troops").oninput = () => {
      const val = Number($("ship-troops").value);
      $("ship-troops-out").textContent = val + " / " + maxMen + " men";
      $("ship-troops-note").textContent =
        launchStats.army -
        val +
        " army left defending home. Survivors stay deployed until recall.";
    };
    const getOrigin = () =>
      myPorts.find((p) => p.id === $("ship-origin").value)?.points[0];
    const getDest = () => {
      const val = $("ship-dest").value;
      if (val === "__custom__") return state.draft?.points?.[0] || null;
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
      const v = computeVoyage(a, b, state.entries, geography(state.entries));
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
      if (dest && $("ship-dest").value !== "__custom__")
        state.draft.points = [dest];
      map.update(state.entries, state.draft);
      updateEta();
    };
    $("ship-cancel").onclick = () => {
      state.draft = null;
      go("fleet");
    };
    map.update(state.entries, state.draft);
    updateEta();
    state.draft.onDestination = () => {
      $("ship-dest").value = "__custom__";
      updateEta();
    };
    $("ship-form").onsubmit = async (ev) => {
      ev.preventDefault();
      if (state.busy) return;
      if (!(await requireUnlock(s.realm, "launch a ship"))) return;
      const origin = myPorts.find((p) => p.id === $("ship-origin").value);
      const dest = getDest();
      if (!origin || !dest) {
        $("error").textContent = "Select a destination port or tap the map.";
        return;
      }
      const v = computeVoyage(
        origin.points[0],
        dest,
        state.entries,
        geography(state.entries),
      );
      const name = $("ship-name").value.trim();
      const notes = $("ship-notes").value.trim();
      const troops = Number($("ship-troops").value) || 0;
      state.busy = true;
      state.revision++;
      try {
        const snapshot = await api();
        if (!snapshot.ok) throw Error("Cannot verify available manpower.");
        const latest = await snapshot.json();
        if (
          !Number.isSafeInteger(troops) ||
          troops < 0 ||
          troops > realmStats(s.realm, latest).army
        )
          throw Error("Home manpower changed. Choose fewer men.");
        if (
          !latest.some(
            (e) =>
              e.id === origin.id && e.realm === s.realm && e.type === "port",
          )
        )
          throw Error("This departure port is no longer available.");
        const res = await api({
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
        state.entries = [saved, ...state.entries];
        state.draft = null;
        state.busy = false;
        go("fleet");
      } catch (err) {
        $("error").textContent = err.message;
      } finally {
        state.busy = false;
      }
    };
  };
}
