import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

test("V1 replay opens all archived records without player attribution", async (t) => {
  const records = JSON.parse(readFileSync("public/archive-v1-data.json"));
  assert.equal(Object.keys(records).length, 294);
  for (const entry of Object.values(records)) {
    assert.equal(entry.author, "");
    assert.doesNotThrow(() => JSON.parse(entry.path));
  }
  const { window } = new JSDOM(readFileSync("public/replay.html", "utf8"));
  globalThis.document = window.document;
  t.after(() => {
    window.close();
    delete globalThis.document;
  });
  t.mock.method(globalThis, "fetch", async (path) => {
    assert.equal(path, "./archive-v1-data.json");
    return Response.json(records);
  });
  await import("../src/replay.js");
  assert.equal(document.getElementById("counter").textContent, "294 / 294");
  assert.ok(document.querySelector("#pins circle"));
  assert.ok(document.querySelector("#routes path"));
});
