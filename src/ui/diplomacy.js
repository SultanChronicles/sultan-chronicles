import { realmName } from "../game/realms.js";
import { parseWars, parseTreaties } from "../game/era.js";
import { state } from "../state.js";
import { $, esc } from "./dom.js";
export function createDiplomacy({ getSession, go }) {
  const SEEN_DIPLOMACY_KEY = "sultan-chronicles-seen-diplomacy";
  function getSeenDiplomacy() {
    try {
      return new Set(
        JSON.parse(
          globalThis.localStorage?.getItem(SEEN_DIPLOMACY_KEY) || "[]",
        ),
      );
    } catch {
      return new Set();
    }
  }
  function markSeenDiplomacy(token) {
    try {
      const seen = getSeenDiplomacy();
      seen.add(token);
      globalThis.localStorage?.setItem(
        SEEN_DIPLOMACY_KEY,
        JSON.stringify([...seen].slice(-100)),
      );
    } catch {}
  }
  function checkDiplomacyAlerts() {
    const box = $("diplomacy-popup");
    if (!box) return;
    const s = getSession();
    if (!s || !Number.isInteger(s.realm)) return;
    const myRealm = s.realm;
    const seen = getSeenDiplomacy();
    const candidates = [];
    for (const w of parseWars(state.entries)) {
      if (w.pendingTruce) {
        const target = w.proposedBy === w.attacker ? w.defender : w.attacker;
        if (target === myRealm) {
          candidates.push({
            token: "truce:" + w.id + ":" + (w.entry.version || 0),
            title: "🕊 Peace offer received",
            body:
              realmName(w.proposedBy, state.entries) +
              ' proposed a ceasefire & peace treaty for "' +
              w.title +
              '". Respond in the War room to accept or reject.',
          });
        }
      } else if (w.active && w.defender === myRealm) {
        candidates.push({
          token: "war:" + w.id + ":" + (w.entry.version || 0),
          title: "⚔ War declared!",
          body:
            realmName(w.attacker, state.entries) +
            ' declared "' +
            w.title +
            '" against your Sultanate.',
        });
      }
    }
    for (const tr of parseTreaties(state.entries)) {
      if (tr.realmB === myRealm) {
        candidates.push({
          token: "treaty:" + tr.id + ":" + (tr.entry.version || 0),
          title: tr.pending
            ? "⏳ " + tr.label + " offer"
            : "📜 " + tr.label + " accepted",
          body:
            realmName(tr.realmA, state.entries) +
            (tr.pending ? ' offered "' : ' signed "') +
            tr.title +
            '" (' +
            tr.buff +
            " / " +
            tr.debuff +
            (tr.pending ? "). Open the War room to accept or reject." : ")."),
        });
      }
    }
    for (const tr of parseTreaties(state.entries)) {
      if (
        tr.kind === "alliance" &&
        !tr.pending &&
        (tr.realmA === myRealm || tr.realmB === myRealm)
      ) {
        const allyId = tr.realmA === myRealm ? tr.realmB : tr.realmA;
        if (allyId === null) continue;
        for (const w of parseWars(state.entries)) {
          if (!w.active || (w.attacker !== allyId && w.defender !== allyId))
            continue;
          const enemyId = w.attacker === allyId ? w.defender : w.attacker;
          if (
            enemyId === null ||
            enemyId === myRealm ||
            parseWars(state.entries).some(
              (other) =>
                !other.concluded &&
                ((other.attacker === myRealm && other.defender === enemyId) ||
                  (other.attacker === enemyId && other.defender === myRealm)),
            )
          )
            continue;
          const manualTag = new RegExp(
            "CallToArms:\\s*#" + myRealm + "\\b",
          ).test(w.entry.lore || "")
            ? ":manual:" + (w.entry.version || 0)
            : "";
          candidates.push({
            token: "cta:" + w.id + ":" + allyId + ":" + enemyId + manualTag,
            title: "📣 Call to Arms!",
            body:
              "Your ally " +
              realmName(allyId, state.entries) +
              " is at war with " +
              realmName(enemyId, state.entries) +
              ' ("' +
              w.title +
              '"). Open the War room to join or decline.',
          });
        }
      }
    }
    const next = candidates.find((c) => !seen.has(c.token));
    if (!next) return;
    box.innerHTML =
      "<strong>" +
      esc(next.title) +
      "</strong><p>" +
      esc(next.body) +
      '</p><div class="actions" style="margin:0"><button type=button class=primary id="dip-open">Open War room</button><button type=button id="dip-dismiss">Dismiss</button></div>';
    box.hidden = false;
    $("dip-dismiss").onclick = () => {
      markSeenDiplomacy(next.token);
      box.hidden = true;
    };
    $("dip-open").onclick = () => {
      markSeenDiplomacy(next.token);
      box.hidden = true;
      go("war");
    };
  }
  return { checkDiplomacyAlerts };
}
