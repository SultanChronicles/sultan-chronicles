import { LAND_PREFIX, localDefense } from "../game/military.js";
import {
  landOrders,
  planLanding,
  readFront,
  setFront,
  progress,
} from "../game/fronts.js";
import { defaults } from "../map/materials.js";
import { realmName, allRealmIds } from "../game/realms.js";
import {
  parseWars,
  realmStats,
  findCapturedStructures,
  buildOwnership,
  computeBattle,
} from "../game/era.js";
import { isRealmUnlocked } from "../keys.js";
import { parseShips } from "../game/fleet.js";
import { api } from "../runtime.js";
import { state } from "../state.js";
import { $, panel, esc } from "./dom.js";
export function finishOrder(entry, remaining, note) {
  if (entry.name.startsWith(LAND_PREFIX))
    return {
      ...entry,
      name: "⚑ Front report · " + entry.name.slice(LAND_PREFIX.length),
      lore: note + " · " + remaining + " survivors returned home",
    };
  return setFront(entry, null, remaining, note);
}
export function createFronts({
  render,
  requireUnlock,
  postRecord,
  map,
  armyRankings,
  armyPanel,
  getSession,
  frontStatus,
  publishRecord,
}) {
  // The fleet refreshes every five seconds. Reuse the terrain scan until a record changes.
  const landingPreviews = new WeakMap();
  function inspectLanding(ship, reserves) {
    let cache = landingPreviews.get(state.entries);
    if (!cache) {
      cache = { ownership: buildOwnership(state.entries), plans: new Map() };
      landingPreviews.set(state.entries, cache);
    }
    if (!cache.plans.has(ship.id)) {
      try {
        cache.plans.set(
          ship.id,
          planLanding(ship, state.entries, Date.now(), cache.ownership),
        );
      } catch (err) {
        cache.plans.set(ship.id, { error: err.message });
      }
    }
    const plan = cache.plans.get(ship.id);
    if (plan.error) return { text: plan.error };
    const defenders =
      plan.enemy === null
        ? 0
        : localDefense(
            plan.enemy,
            plan.points[0],
            state.entries,
            realmStats(plan.enemy, state.entries).army,
          ).defenders;
    const target =
      plan.enemy === null
        ? "Unclaimed land"
        : realmName(plan.enemy, state.entries) +
          " · " +
          defenders +
          " local defenders · +" +
          plan.armor +
          "% protection";
    const need =
      Math.floor(defenders * (1 + (plan.armor || 0) / 100)) + 1 - ship.troops;
    const hint =
      need <= 0
        ? "Ready to advance"
        : reserves >= need
          ? "Reinforce with " + need + " more to outnumber them"
          : "Need " + need + " more men to win";
    return { ready: ship.troops > 0, text: target + " · " + hint };
  }

  let lastRankUpdate = 0;
  function openLandFront(war, realm, target) {
    const available = realmStats(realm, state.entries).army;
    if (!available)
      return alert("No available troops. Recall ships or wait for recovery.");
    state.draft = { type: "land-front", realm, points: [] };
    panel.innerHTML =
      '<form id="front-form"><button class=back type=button id=cancel>‹ War room</button><h2>Land front</h2>' +
      "<p>Tap " +
      esc(realmName(target, state.entries)) +
      " territory within 45 px of your shared border.</p>" +
      '<div id="front-preview" class="campaign-strip">Select a border position</div>' +
      '<label>Troops to send<input id=front-men type=number required min=1 max="' +
      available +
      '" value="' +
      Math.max(1, Math.floor(available / 4)) +
      '"></label>' +
      '<input aria-label="Front strength" id=front-slider type=range min=1 max="' +
      available +
      '" value="' +
      Math.max(1, Math.floor(available / 4)) +
      '">' +
      "<small id=front-home></small><div id=error role=alert></div><div class=actions><button class=primary id=front-submit disabled>Launch offensive</button></div></form>";
    const men = $("front-men"),
      slider = $("front-slider");
    function allocation() {
      $("front-home").textContent =
        Math.max(0, available - Number(men.value)) +
        " available after deployment";
    }
    men.oninput = () => {
      slider.value = men.value;
      allocation();
    };
    slider.oninput = () => {
      men.value = slider.value;
      allocation();
    };
    allocation();
    const plan = (world, end) => {
      const f = planLanding(
        { land: true, realm, target, end, arrived: true },
        world,
      );
      if (f.warId !== war.id)
        throw Error("The war changed. Reopen the war room.");
      if (
        landOrders(world).some(
          (o) =>
            o.realm === realm &&
            Math.hypot(o.end[0] - end[0], o.end[1] - end[1]) < 50,
        )
      )
        throw Error(
          "Another front is already fighting here. Choose a different position.",
        );
      return f;
    };
    state.draft.onDestination = () => {
      $("front-submit").disabled = true;
      try {
        const f = plan(state.entries, state.draft.points[0]);
        $("front-preview").textContent =
          f.defenders +
          " local defenders · " +
          f.forts +
          " forts · +" +
          f.armor +
          "% protection";
        $("front-submit").disabled = false;
      } catch (err) {
        $("front-preview").textContent = err.message;
      }
    };
    $("cancel").onclick = () => {
      if (!state.busy) {
        state.draft = null;
        render();
      }
    };
    $("front-form").onsubmit = async (ev) => {
      ev.preventDefault();
      if (
        state.busy ||
        !state.draft?.points.length ||
        !(await requireUnlock(realm, "launch a front")) ||
        state.busy
      )
        return;
      state.busy = true;
      state.revision++;
      try {
        const res = await api();
        if (!res.ok) throw Error("Could not verify the front.");
        const world = await res.json(),
          n = Number(men.value);
        if (
          !Number.isSafeInteger(n) ||
          n < 1 ||
          n > realmStats(realm, world).army
        )
          throw Error("Not enough available troops.");
        const f = plan(world, state.draft.points[0]);
        f.start = Date.now();
        f.key = crypto.randomUUID();
        state.entries = world;
        await postRecord(
          setFront(
            {
              name: LAND_PREFIX + state.draft.points[0].join(", "),
              type: "lore",
              realm,
              points: [],
              author: "",
              culture: "",
              lore: "",
            },
            f,
            n,
            "Offensive launched",
          ),
        );
        state.draft = null;
        render();
      } catch (err) {
        $("error").textContent = err.message;
      } finally {
        state.busy = false;
      }
    };
    map.update(state.entries, state.draft);
  }

  let lastArmyPanel,
    nextFrontAttempt = 0;
  async function tickFronts() {
    if ($("army-rankings") && Date.now() - lastRankUpdate >= 5000) {
      lastRankUpdate = Date.now();
      const ranking = allRealmIds(state.entries)
        .map((i) => realmStats(i, state.entries))
        .sort((a, b) => b.army - a.army);
      const html = armyRankings(ranking);
      if ($("army-rankings").innerHTML !== html)
        $("army-rankings").innerHTML = html;
    }
    if ($("live-army")) {
      const html = armyPanel(getSession()?.realm);
      if (html !== lastArmyPanel) {
        $("live-army").innerHTML = html;
        lastArmyPanel = html;
      }
    }
    if (
      state.draft ||
      state.busy ||
      !state.entries.some(
        (e) => e.type === "lore" && e.lore?.includes("Advance: "),
      )
    )
      return;
    const ships = [...landOrders(state.entries), ...parseShips(state.entries)];
    const fronts = [];
    let ready;
    for (const ship of ships) {
      const f = readFront(ship);
      if (!f) continue;
      const p = progress(f, ship.troops);
      const label = document.querySelector(
        '[data-front-status="' + ship.id + '"]',
      );
      if (label) label.textContent = frontStatus(ship);
      if (p.count)
        fronts.push({
          realm: ship.realm,
          enemy: f.enemy,
          points: f.points.slice(0, p.count),
        });
      if (
        (p.done ||
          (f.warId &&
            !parseWars(state.entries).some(
              (w) => w.id === f.warId && w.active,
            ))) &&
        ship.realm === getSession()?.realm &&
        isRealmUnlocked(ship.realm)
      )
        ready ??= ship;
    }
    map.fronts(fronts);
    if (!ready || Date.now() < nextFrontAttempt) return;
    state.busy = true;
    state.revision++;
    try {
      const res = await api();
      if (!res.ok) throw Error("Waiting for the shared atlas.");
      state.entries = await res.json();
      const ship = [
        ...landOrders(state.entries),
        ...parseShips(state.entries),
      ].find((s) => s.id === ready.id && s.realm === ready.realm);
      const f = ship && readFront(ship);
      if (!f) return;
      const war = parseWars(state.entries).find(
        (w) =>
          w.id === f.warId &&
          w.active &&
          ((w.attacker === ship.realm && w.defender === f.enemy) ||
            (w.defender === ship.realm && w.attacker === f.enemy)),
      );
      const stop = (reason) =>
        postRecord(finishOrder(ship.entry, ship.troops, reason));
      if (f.warId && !war) return await stop("Landing cancelled: war ended");
      if (!progress(f, ship.troops).done) return;
      const tag = "Landing ID: " + ship.id + "/" + f.start;
      if (
        state.entries.some((e) => e.type === "region" && e.lore?.includes(tag))
      )
        return await stop("Landing already recorded");
      let current;
      try {
        current = planLanding(ship, state.entries);
      } catch (err) {
        return await stop("Landing cancelled: " + err.message);
      }
      if (current.warId !== f.warId || current.enemy !== f.enemy)
        return await stop("Landing cancelled: border changed");
      const { wins, losses, defLoss } = progress(f, ship.troops);
      if (!wins) {
        await postRecord(
          finishOrder(
            ship.entry,
            ship.troops - losses,
            "Attack repelled · lost " + losses,
          ),
        );
        if (war)
          await postRecord({
            ...war.entry,
            lore:
              war.entry.lore +
              "\nAttack repelled. Casualties: #" +
              ship.realm +
              " -" +
              losses +
              ", #" +
              f.enemy +
              " -" +
              defLoss +
              " @" +
              Date.now(),
          });
        return;
      }
      const region = {
        realm: ship.realm,
        landFront: ship.land,
        type: "region",
        landingKey: f.key,
        name: "",
        author: "",
        culture: "",
        points: current.points,
        style: defaults("region"),
        shipId: ship.id,
        landingTroops: ship.troops,
        defenders: f.defenders,
        warId: f.warId,
        lore: tag + (war ? "" : "\nClaim: unclaimed"),
      };
      if (war) {
        const captures = findCapturedStructures(region, state.entries).filter(
          (e) => e.realm === f.enemy,
        );
        region.battle = {
          ...computeBattle(
            ship.troops,
            f.defenders,
            region.points.length,
            captures,
          ),
          attLoss: losses,
          defLoss,
        };
      }
      await publishRecord(region, "POST", true);
    } catch (err) {
      nextFrontAttempt = Date.now() + 10000;
      $("status").textContent = "Landing retry pending";
      console.warn("Landing sync failed", err.message);
    } finally {
      state.busy = false;
      if (!state.draft && !panel.querySelector("form")) render();
      else if (!state.draft) map.update(state.entries, null);
    }
  }

  return { inspectLanding, openLandFront, tickFronts };
}
