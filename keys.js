// Per-Sultanate private key system using salted SHA-256 hashes.
// Viewing stays open for everyone; editing a locked realm requires its ruler key.
// Keys are remembered locally in the viewer's browser once unlocked.

const SALT = "sultan-chronicles-v1:";
const STORAGE_KEY = "sultan-chronicles-unlocks";

// Map of realmId -> SHA-256(SALT + realmId + ":" + password)
// Realms not listed here remain open until a key hash is added.
export const REALM_KEY_HASHES = {};

function readStore() {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function writeStore(data) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions).
  }
}

export async function hashRealmKey(realmId, password) {
  const bytes = new TextEncoder().encode(SALT + realmId + ":" + password);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function hasRealmKey(realmId) {
  return Object.hasOwn(REALM_KEY_HASHES, realmId);
}

export function isRealmUnlocked(realmId) {
  if (!hasRealmKey(realmId)) return true;
  const saved = readStore();
  return saved[realmId] === REALM_KEY_HASHES[realmId];
}

export function lockStatus(realmId) {
  if (!hasRealmKey(realmId)) return "open";
  return isRealmUnlocked(realmId) ? "unlocked" : "locked";
}

export async function verifyRealmKey(realmId, password) {
  if (!hasRealmKey(realmId)) return true;
  if (typeof password !== "string" || !password) return false;
  const computed = await hashRealmKey(realmId, password);
  if (computed !== REALM_KEY_HASHES[realmId]) return false;
  const saved = readStore();
  saved[realmId] = computed;
  writeStore(saved);
  return true;
}

export function lockRealm(realmId) {
  const saved = readStore();
  delete saved[realmId];
  writeStore(saved);
}
