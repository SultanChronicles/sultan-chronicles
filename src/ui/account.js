import { realmName, allRealmIds } from "../game/realms.js";
import { hasRealmKey, isRealmUnlocked, verifyRealmKey } from "../keys.js";
import { state } from "../state.js";
import { $, esc } from "./dom.js";
export function createAccount({ render }) {
  const SESSION_KEY = "sultan-chronicles-session";
  function getSession() {
    try {
      const raw = globalThis.localStorage?.getItem(SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  function setSession(val) {
    try {
      if (val === null) globalThis.localStorage?.removeItem(SESSION_KEY);
      else globalThis.localStorage?.setItem(SESSION_KEY, JSON.stringify(val));
    } catch {}
  }
  function updateAccountButton() {
    const btn = $("account-btn");
    if (!btn) return;
    const s = getSession();
    if (s && Number.isInteger(s.realm)) {
      btn.textContent =
        "👑 " + realmName(s.realm, state.entries).replace(/^Sultan of /i, "");
    } else if (s && s.guest) {
      btn.textContent = "Sign in";
    } else {
      btn.textContent = "Sign in";
    }
  }
  function openLogin() {
    const screen = $("login-screen");
    const select = $("login-realm");
    const passWrap = $("login-pass-wrap");
    const pass = $("login-pass");
    const err = $("login-error");
    if (!screen || !select) return;
    const ids = allRealmIds(state.entries);
    select.innerHTML = ids
      .map(
        (i) =>
          '<option value="' +
          i +
          '">' +
          (hasRealmKey(i) ? "🔒 " : "") +
          esc(realmName(i, state.entries)) +
          "</option>",
      )
      .join("");
    const current = getSession();
    if (
      current &&
      Number.isInteger(current.realm) &&
      ids.includes(current.realm)
    )
      select.value = current.realm;
    const syncPass = () => {
      const locked =
        hasRealmKey(Number(select.value)) &&
        !isRealmUnlocked(Number(select.value));
      passWrap.hidden = !locked;
      pass.required = locked;
      err.textContent = "";
    };
    select.onchange = syncPass;
    syncPass();
    pass.value = "";
    screen.hidden = false;
    $("login-guest").onclick = () => {
      setSession({ guest: true });
      screen.hidden = true;
      updateAccountButton();
    };
    $("login-form").onsubmit = async (ev) => {
      ev.preventDefault();
      const id = Number(select.value);
      if (hasRealmKey(id) && !isRealmUnlocked(id)) {
        const ok = await verifyRealmKey(id, pass.value);
        if (!ok) {
          err.textContent =
            "Incorrect ruler password for " +
            realmName(id, state.entries) +
            ".";
          pass.focus();
          return;
        }
      }
      state.realm = id;
      setSession({ realm: id });
      screen.hidden = true;
      updateAccountButton();
      render();
    };
  }
  return { getSession, setSession, updateAccountButton, openLogin };
}
