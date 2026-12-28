import test from "node:test";
import assert from "node:assert/strict";
import {
  REALM_KEY_HASHES,
  hashRealmKey,
  hasRealmKey,
  isRealmUnlocked,
  lockStatus,
  verifyRealmKey,
  lockRealm,
} from "../src/keys.js";

test("realm locks reject wrong keys, persist successful unlocks and re-lock", async (t) => {
  const store = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const original = { ...REALM_KEY_HASHES };
  t.after(() => {
    for (const id of Object.keys(REALM_KEY_HASHES)) delete REALM_KEY_HASHES[id];
    Object.assign(REALM_KEY_HASHES, original);
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
    },
  });
  assert.equal(hasRealmKey(0), false);
  assert.equal(isRealmUnlocked(0), true);
  assert.equal(lockStatus(0), "open");

  for (const id of [1, 2, 6, 7]) {
    const key = crypto.randomUUID();
    REALM_KEY_HASHES[id] = await hashRealmKey(id, key);
    assert.equal(hasRealmKey(id), true);
    assert.equal(lockStatus(id), "locked");
    assert.equal(await verifyRealmKey(id, "wrong"), false);
    assert.equal(isRealmUnlocked(id), false);
    assert.equal(await verifyRealmKey(id, key), true);
    assert.equal(isRealmUnlocked(id), true);
    assert.equal(lockStatus(id), "unlocked");
    assert.ok(![...store.values()].some((v) => v.includes(key)));
    lockRealm(id);
    assert.equal(lockStatus(id), "locked");
  }
});
