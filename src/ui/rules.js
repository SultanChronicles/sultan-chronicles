import { TREATY_TYPES, SETTLEMENT_TYPES } from "../game/era.js";
import { panel, esc } from "./dom.js";
export function renderRules() {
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
}
