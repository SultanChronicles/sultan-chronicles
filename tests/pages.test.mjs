import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

test("Pages demo saves in the browser and preserves the project subdirectory", async (t) => {
  const { window } = new JSDOM("", { url: "https://example.org/project/#war" });
  for (const key of ["localStorage", "location"]) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {
      configurable: true,
      value: window[key],
    });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  t.mock.method(globalThis, "fetch", () =>
    assert.fail("Unexpected network request"),
  );
  const { api, shareUrl } = await import("../src/pages-runtime.js");
  const write = (record, method = "POST") =>
    api({ method, body: JSON.stringify(record) });
  assert.equal(shareUrl(), "https://example.org/project/");
  assert.deepEqual(await (await api()).json(), []);
  const first = await (
    await write({ type: "lore", name: "First", realm: 0, points: [] })
  ).json();
  const second = await (await write({ ...first, name: "Second" })).json();
  assert.equal(second.version, 2);
  assert.equal((await write(first)).status, 409);
  assert.deepEqual(await (await api()).json(), [second]);
  assert.ok((await write(second, "DELETE")).ok);
  assert.deepEqual(await (await api()).json(), []);
});
