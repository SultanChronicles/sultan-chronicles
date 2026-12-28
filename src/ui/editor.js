import { joinStroke } from "../map/relief.js";
import { controls, bindMaterials, defaults } from "../map/materials.js";
import { mountain } from "../map/summits.js";
import { isBrush, geography } from "../map/geography.js";
import { swatch } from "../map/landscape.js";
import {
  BASE_REALMS as names,
  CREST_COLORS,
  EMBLEMS,
  isCustomRealm,
  realmName,
  allRealmIds,
} from "../game/realms.js";
import {
  worldClock,
  formatDuration,
  parseWars,
  realmStats,
  buildCaps,
  findCapturedStructures,
  buildOwnership,
  ownerAt,
  computeBattle,
} from "../game/era.js";
import { hasRealmKey, isRealmUnlocked } from "../keys.js";
import { placementError } from "../map/terrain.js";
import { api } from "../runtime.js";
import { state } from "../state.js";
import { $, panel, esc } from "./dom.js";
export function createEditor({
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
}) {
  function edit(item) {
    state.draft = structuredClone(item);
    state.pendingLayers = [];
    if (isBrush(item.type)) state.draft.style ??= defaults(item.type);
    const t = item.type,
      isRealm = t === "realm",
      customRealm = isRealm && isCustomRealm(item.realm),
      geo = build.includes(t) || isBrush(t) || isRealm;
    if (isRealm) {
      state.draft.meta ??= {
        title: customRealm ? item.name || "" : names[item.realm],
        color: item.realm % CREST_COLORS.length,
        emblem: item.realm % EMBLEMS.length,
        size: 24,
        angle: 0,
      };
    }
    const realmOptions = allRealmIds(state.entries);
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
              (state.draft.meta.color === i) +
              '" style="background:#' +
              c +
              '"></button>',
          ).join("") +
          "</div></label>" +
          '<label>Crest emblem<div class="swatches emblem-swatches" id=realmEmblem>' +
          EMBLEMS.map(
            (sym, i) =>
              '<button type=button data-emblem="' +
              i +
              '" aria-pressed="' +
              (state.draft.meta.emblem === i) +
              '">' +
              sym +
              "</button>",
          ).join("") +
          "</div></label>" +
          "<div class=instructions>Tap the map to place the kingdom’s name label (optional).<button type=button id=undo>Clear</button></div>" +
          "<label>Label size <output id=fontValue>" +
          state.draft.meta.size +
          ' px</output><input id=fontSize type=range min=10 max=72 value="' +
          state.draft.meta.size +
          '"></label>' +
          "<label>Label angle <output id=angleValue>" +
          state.draft.meta.angle +
          '°</output><input id=angle size=3 type=range min=-90 max=90 value="' +
          state.draft.meta.angle +
          '"></label>'
        : isRealm
          ? "<div class=instructions>Tap or drag on the map to reposition the Sultanate name.<button type=button id=undo>Reset</button></div>" +
            "<label>Label size <output id=fontValue>" +
            state.draft.meta.size +
            ' px</output><input id=fontSize type=range min=10 max=72 value="' +
            state.draft.meta.size +
            '"></label>' +
            "<label>Label angle <output id=angleValue>" +
            state.draft.meta.angle +
            '°</output><input id=angle size=3 type=range min=-90 max=90 value="' +
            state.draft.meta.angle +
            '"></label>'
          : "") +
      "<label>Realm<select id=country>" +
      realmOptions
        .map(
          (i) =>
            '<option value="' +
            i +
            '">' +
            esc(
              i === item.realm && customRealm
                ? state.draft.meta.title || "New kingdom"
                : realmName(i, state.entries),
            ) +
            "</option>",
        )
        .join("") +
      "</select></label>" +
      (isRoute(t)
        ? "<label>Path style<select id=pathStyle><option value=straight>Straight</option><option value=curve>Curved spline</option></select></label>"
        : "") +
      (isBrush(t)
        ? (t === "region" ? '<div id="campaign-strip"></div>' : "") +
          controls(t, state.draft.style, swatch) +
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
          (state.draft.style[6] ?? 22) +
          ' px</output><input id=fontSize type=range min=10 max=72 value="' +
          (state.draft.style[6] ?? 22) +
          '"></label><label>'
        : customRealm
          ? " (optional)<input maxlength=120 id=title></label><label>"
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
      control.value = state.draft.curved ? "curve" : "straight";
      control.onchange = () => {
        state.draft.curved = control.value === "curve";
        map.update(state.entries, state.draft);
        feedback(
          placementError(
            t,
            state.draft.points,
            true,
            geography(state.entries),
            state.draft.curved,
          ),
        );
      };
    }
    const sessionRealm = getSession()?.realm;
    $("country").value = item.realm;
    $("country").disabled =
      t === "realm" ||
      (Number.isInteger(sessionRealm) && item.realm === sessionRealm);
    for (let k of ["author", "lore", "culture"])
      if ($(k)) $(k).value = item[k] || "";
    $("title").value = item.name || "";
    $("cancel").onclick = () => {
      if (!state.busy) {
        state.draft = null;
        state.pendingLayers = [];
        render(true);
      }
    };
    if (isRealm) {
      if (customRealm) {
        $("realmTitle").value = state.draft.meta.title || "";
        $("realmTitle").oninput = () => {
          state.draft.meta.title = $("realmTitle").value;
          const opt = $("country").querySelector(
            'option[value="' + item.realm + '"]',
          );
          if (opt) opt.textContent = state.draft.meta.title || "New kingdom";
          map.renameRealm(
            state.draft.meta.title,
            state.draft.meta.size,
            state.draft.meta.angle,
          );
        };
        $("realmColor").onclick = (ev) => {
          const btn = ev.target.closest("[data-color]");
          if (!btn) return;
          state.draft.meta.color = Number(btn.dataset.color);
          for (const b of $("realmColor").querySelectorAll("button"))
            b.setAttribute("aria-pressed", String(b === btn));
        };
        $("realmEmblem").onclick = (ev) => {
          const btn = ev.target.closest("[data-emblem]");
          if (!btn) return;
          state.draft.meta.emblem = Number(btn.dataset.emblem);
          for (const b of $("realmEmblem").querySelectorAll("button"))
            b.setAttribute("aria-pressed", String(b === btn));
        };
      }
      $("fontSize").oninput = () => {
        state.draft.meta.size = Number($("fontSize").value);
        $("fontValue").textContent = state.draft.meta.size + " px";
        map.renameRealm(
          undefined,
          state.draft.meta.size,
          state.draft.meta.angle,
        );
      };
      $("angle").oninput = () => {
        state.draft.meta.angle = Number($("angle").value);
        $("angleValue").textContent = state.draft.meta.angle + "°";
        map.renameRealm(
          undefined,
          state.draft.meta.size,
          state.draft.meta.angle,
        );
      };
      if (!customRealm) {
        $("undo").onclick = () => {
          state.draft.points = [];
          state.draft.meta.size = 24;
          state.draft.meta.angle = 0;
          $("fontSize").value = 24;
          $("fontValue").textContent = "24 px";
          $("angle").value = 0;
          $("angleValue").textContent = "0°";
          map.update(state.entries, state.draft);
          feedback();
        };
      }
    }
    if (isBrush(t)) {
      let redo = [],
        undo = [];
      const refreshBrush = () => {
        map.update(state.entries, state.draft, state.pendingLayers);
        feedback();
        updateCampaignStrip();
        $("redo").disabled = !redo.length;
      };
      const updateCampaignStrip = () => {
        const strip = $("campaign-strip");
        if (!strip || t !== "region") return;
        const stats = realmStats(state.draft.realm, state.entries);
        const added = state.draft.id ? 0 : state.draft.points.length;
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
        if (!state.draft.points.length) return false;
        const frozen = {
          ...state.draft,
          points: state.draft.points,
          style: state.draft.style.slice(),
        };
        state.pendingLayers.push(frozen);
        const nextStyle = state.draft.style.slice();
        for (const [k, v] of Object.entries(patch)) nextStyle[Number(k)] = v;
        state.draft.id = undefined;
        state.draft.version = undefined;
        state.draft.name = "";
        state.draft.points = [];
        state.draft.style = nextStyle;
        if ($("title")) $("title").value = "";
        undo = [];
        redo = [];
        bindMaterials(state.draft, refreshBrush, mountain, splitOnTexture);
        refreshBrush();
        return true;
      };
      bindMaterials(state.draft, refreshBrush, mountain, splitOnTexture);
      $("redo").disabled = true;
      $("radius").oninput = () => {
        $("size").textContent = $("radius").value;
      };
      $("mode").onchange = () => feedback();
      $("country").onchange = () => {
        state.draft.realm = Number($("country").value);
        refreshBrush();
      };
      $("fontSize").oninput = () => {
        state.draft.style[6] = Number($("fontSize").value);
        $("fontValue").textContent = state.draft.style[6] + " px";
        map.rename(state.draft.name || "", state.draft.style[6]);
      };
      $("title").oninput = () => {
        state.draft.name = $("title").value;
        map.rename(state.draft.name);
      };
      $("undo").disabled = true;
      $("undo").onclick = () => {
        if (undo.length) {
          redo.push(state.draft.points);
          state.draft.points = undo.pop();
          refreshBrush();
        } else if (state.pendingLayers.length) {
          const prev = state.pendingLayers.pop();
          state.draft.id = prev.id;
          state.draft.version = prev.version;
          state.draft.name = prev.name;
          state.draft.points = prev.points;
          state.draft.style = prev.style.slice();
          if ($("title")) $("title").value = state.draft.name || "";
          redo = [];
          bindMaterials(state.draft, refreshBrush, mountain, splitOnTexture);
          refreshBrush();
        }
      };
      $("redo").onclick = () => {
        if (redo.length) {
          undo.push(state.draft.points);
          state.draft.points = redo.pop();
          refreshBrush();
        }
      };
      state.draft.onPaint = (stroke) => {
        undo.push(state.draft.points);
        if ($("mode").value === "erase") {
          const ids = new Map();
          state.draft.points = state.draft.points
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
        } else state.draft.points = joinStroke(state.draft.points, stroke);
        redo = [];
        $("redo").disabled = true;
      };
      state.draft.canUndo = () => !!undo.length || !!state.pendingLayers.length;
    } else if (geo && (!isRealm || customRealm))
      $("undo").onclick = () => {
        state.draft.points.pop();
        map.update(state.entries, state.draft);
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
    map.update(state.entries, geo ? state.draft : null);
    feedback();
  }
  async function save(method) {
    if (state.busy) return;
    const data = {
      ...state.draft,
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
        data.meta = { ...state.draft.meta, title };
      } else if (
        data.points.length ||
        (state.draft.meta &&
          (state.draft.meta.size !== 24 || state.draft.meta.angle !== 0))
      ) {
        data.meta = { ...state.draft.meta, title: names[data.realm] };
      } else {
        delete data.meta;
      }
    }
    if (
      data.type === "region" &&
      data.claimUnclaimed &&
      !/\bClaim:\s*unclaimed\b/i.test(data.lore || "")
    ) {
      data.lore =
        ((data.lore || "").trim() ? data.lore.trim() + "\n" : "") +
        "Claim: unclaimed";
    }
    delete data.claimUnclaimed;
    if (
      Number.isInteger(getSession()?.realm) &&
      data.realm !== getSession().realm
    ) {
      return feedback(
        "Signed in as " +
          realmName(getSession().realm, state.entries) +
          ". Switch kingdom to edit " +
          realmName(data.realm, state.entries) +
          ".",
      );
    }
    if (
      hasRealmKey(data.realm) &&
      !isRealmUnlocked(data.realm) &&
      !(await requireUnlock(
        data.realm,
        method === "DELETE" ? "delete" : "publish",
      ))
    )
      return;
    if (method === "POST" && state.pendingLayers.length) {
      const queue = [
        ...state.pendingLayers.filter((l) => l.points.length),
        ...(data.points.length ? [data] : []),
      ];
      if (!queue.length) return feedback("Paint on the map first.");
      state.busy = true;
      state.revision++;
      let lastSaved = null;
      try {
        for (const layer of queue) {
          const res = await api({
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
          state.entries = state.entries.filter((v) => v.id !== saved.id);
          state.entries = [saved, ...state.entries];
          lastSaved = saved;
        }
        state.pendingLayers = [];
        state.draft = null;
        state.busy = false;
        go(lastSaved.id);
      } catch (err) {
        if ($("error")) $("error").textContent = err.message;
      } finally {
        state.busy = false;
      }
      return;
    }
    if (
      method === "POST" &&
      !data.id &&
      ["city", "stronghold", "port"].includes(data.type)
    ) {
      const cap = buildCaps(data.realm, state.entries)[data.type];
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
        buildOwnership(state.entries),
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
                realmName(owner, state.entries) +
                "'s territory.",
        );
      }
    }
    const error = placementError(
      data.type,
      data.points,
      false,
      geography(state.entries),
      data.curved,
    );
    if (method === "POST" && error) return feedback(error);
    return publishRecord(data, method);
  }
  async function publishRecord(data, method, automatic = false) {
    state.busy = true;
    state.revision++;
    try {
      const res = await api({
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
      state.entries = state.entries.filter((v) => v.id !== saved.id);
      if (method === "POST") state.entries = [saved, ...state.entries];
      if (method === "POST" && saved.type === "region" && data.shipId) {
        const shipEntry = state.entries.find((v) => v.id === data.shipId);
        if (shipEntry) {
          try {
            const sRes = await api({
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                finishOrder(
                  shipEntry,
                  data.landingTroops - (data.battle?.attLoss || 0),
                  data.warId
                    ? "Campaign landing: -" +
                        data.battle.attLoss +
                        " in " +
                        worldClock().label
                    : "Occupied: yes (" + worldClock().label + ")",
                ),
              ),
            });
            if (!sRes.ok) throw Error("Ship changed");
            const updatedShip = await sRes.json();
            state.entries = [
              updatedShip,
              ...state.entries.filter((v) => v.id !== updatedShip.id),
            ];
          } catch {
            alert(
              "Land saved, but the crew update failed. Check Fleet before another attack.",
            );
          }
        }
      }
      if (method === "POST" && saved.type === "region" && data.warId) {
        const opponent =
          data.warId &&
          parseWars(state.entries).find((w) => w.id === data.warId);
        const enemyId =
          opponent?.attacker === saved.realm
            ? opponent.defender
            : opponent?.attacker;
        const captured = findCapturedStructures(saved, state.entries).filter(
          (e) => e.realm === enemyId,
        );
        const namesCaptured = [];
        for (const target of captured) {
          try {
            const capRes = await api({
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...target,
                realm: saved.realm,
                lore:
                  (target.lore ? target.lore + "\n\n" : "") +
                  "Captured by " +
                  realmName(saved.realm, state.entries) +
                  " in " +
                  worldClock().label +
                  ".",
              }),
            });
            if (capRes.ok) {
              const updated = await capRes.json();
              state.entries = state.entries.filter((v) => v.id !== updated.id);
              state.entries.unshift(updated);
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
        const myWars = parseWars(state.entries).filter(
          (w) =>
            w.id === data.warId &&
            w.active &&
            (w.attacker === saved.realm || w.defender === saved.realm),
        );
        if (myWars.length && saved.points?.length) {
          const war = myWars[0];
          const enemyRealm =
            war.attacker === saved.realm ? war.defender : war.attacker;
          if (enemyRealm !== null) {
            const myStats = realmStats(saved.realm, state.entries);
            const enemyStats = realmStats(enemyRealm, state.entries);
            const { attLoss, defLoss, points } =
              data.battle ??
              computeBattle(
                data.landingTroops ?? myStats.army,
                enemyStats.army,
                Math.min(saved.points.length, 20),
                captured,
              );
            try {
              const warRes = await api({
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...war.entry,
                  lore:
                    war.entry.lore +
                    "\n\n⚔ Skirmish in " +
                    worldClock().label +
                    " (" +
                    realmName(saved.realm, state.entries) +
                    " advance)" +
                    (data.shipId
                      ? (data.landFront ? "\nLand front: " : "\nLanding: ") +
                        data.landingTroops +
                        " vs " +
                        data.defenders +
                        " defenders"
                      : "") +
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
                state.entries = state.entries.filter(
                  (v) => v.id !== updatedWar.id,
                );
                state.entries.unshift(updatedWar);
                if (!automatic && !namesCaptured.length) {
                  alert(
                    "Battle fought! " +
                      realmName(saved.realm, state.entries) +
                      " -" +
                      attLoss +
                      " army · " +
                      realmName(enemyRealm, state.entries) +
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
      state.draft = null;
      state.busy = false;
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
      state.busy = false;
    }
  }
  return { edit, publishRecord };
}
