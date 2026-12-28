import { landOrders, readFront, progress } from "../game/fronts.js";
import { realmName } from "../game/realms.js";
import { formatDuration, realmStats, buildCaps } from "../game/era.js";
import { parseShips, tradeStats } from "../game/fleet.js";
import { state } from "../state.js";
import { esc } from "./dom.js";
export function createArmyViews({ row }) {
  function armyRankings(ranking) {
    return ranking
      .map((s) =>
        row(
          "r" + s.realm,
          s.realm,
          realmName(s.realm, state.entries),
          "Army " +
            s.army +
            " · " +
            s.battleLosses +
            " recovering · " +
            s.supplyBonusPct +
            "% supply (" +
            s.cities +
            "c " +
            s.strongholds +
            "s " +
            s.ports +
            "p " +
            s.roads +
            "r " +
            s.shipping +
            "sh)",
        ),
      )
      .join("");
  }
  function armyPanel(id) {
    if (!Number.isInteger(id)) return "";
    const s = realmStats(id, state.entries);
    const { land, guard, fighting, attrition } = s.deployed;
    const cells = [
      [s.army, "Available"],
      [s.capacity, "Capacity"],
      [s.shipArmyCost, "Fleet"],
      [land, "Land fronts"],
      [guard, "Defending"],
      [s.battleLosses, "Recovering"],
    ];
    return (
      '<div class="strength-card"><div class="war-clock-head"><strong>Your army</strong><span>' +
      esc(realmName(id, state.entries)) +
      '</span></div><div class="strength-grid">' +
      cells
        .map(
          ([n, label]) =>
            "<div><b>" + n + "</b><small>" + label + "</small></div>",
        )
        .join("") +
      '</div><div class="war-meta">In combat · ' +
      fighting +
      " still fighting · " +
      attrition +
      " lost so far<br>" +
      (s.battleLosses
        ? "Recovering automatically over 5 min"
        : "Reserves ready") +
      "</div></div>"
    );
  }
  function commandPanel(id) {
    if (!Number.isInteger(id)) return "";
    const orders = [
      ...landOrders(state.entries),
      ...parseShips(state.entries),
    ].filter((order) => {
      const f = readFront(order);
      return f && (order.realm === id || f.enemy === id);
    });
    return (
      '<div id="live-army">' +
      armyPanel(id) +
      "</div>" +
      orders
        .map((order) => {
          const f = readFront(order);
          const isDef = f.enemy === id;
          const isAtt = order.realm === id;
          return (
            '<div class="ship-card"><strong>' +
            (order.land ? "Land front" : "Landing") +
            " · " +
            esc(realmName(order.realm, state.entries)) +
            " → " +
            (f.enemy === null
              ? "Unclaimed"
              : esc(realmName(f.enemy, state.entries))) +
            '</strong><small data-front-status="' +
            order.id +
            '">' +
            esc(frontStatus(order)) +
            '</small><div class="actions" style="margin:6px 0 0">' +
            (isDef
              ? '<button type=button class=primary data-defend-front="' +
                order.id +
                '">🛡 Reinforce defense</button>'
              : isAtt
                ? '<button type=button class=primary data-boost-front="' +
                  order.id +
                  '">⚔ Reinforce</button>'
                : "") +
            '<button type=button data-focus-front="' +
            order.id +
            '">Locate</button></div></div>'
          );
        })
        .join("")
    );
  }
  function frontStatus(ship) {
    const f = readFront(ship);
    if (!f)
      return ship.campaign
        ? "Campaign complete · Survivors ready"
        : ship.entry.lore.includes("Landing repelled")
          ? "Landing repelled · Reinforce to retry"
          : "";
    const p = progress(f, ship.troops);
    const label = f.warId
      ? realmName(f.enemy, state.entries) + " · "
      : "Unclaimed land · ";
    return (
      label +
      (p.done
        ? p.wins
          ? "Securing territory"
          : "Attack repelled"
        : p.remaining
          ? ship.troops -
            p.losses +
            " vs " +
            (f.defenders - p.defLoss) +
            " defenders · " +
            p.remaining +
            "s"
          : "Advancing · " +
            Math.round((100 * p.count) / f.points.length) +
            "%")
    );
  }

  function strengthCard(id) {
    const s = realmStats(id, state.entries);
    const t = tradeStats(id, state.entries);
    const caps = buildCaps(id, state.entries);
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
          (s.attritionSupplyPct < 0
            ? ", " + s.attritionSupplyPct + "% supply"
            : "") +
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
        ? "<br><span>Post-war terms: " +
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
  return { armyRankings, armyPanel, frontStatus, commandPanel, strengthCard };
}
