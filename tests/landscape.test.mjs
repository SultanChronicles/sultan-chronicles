import { startWithTerritory } from "./territory.mjs";
import { JSDOM } from "jsdom";
import { createAtlasServer } from "../server.mjs";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
test("paint terrain, undo, redo, stamp, publish, and protect dependent settlements", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/atlas-");
  const server = createAtlasServer({ dataFile: dir + "/test.json" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.close();
    rmSync(dir, { recursive: true });
  });
  const url = "http://127.0.0.1:" + server.address().port;
  const { window } = new JSDOM(readFileSync("public/index.html", "utf8"), {
    url,
  });
  const request = fetch;
  Object.assign(globalThis, {
    document: window.document,
    location: window.location,
    localStorage: window.localStorage,
    history: window.history,
    onpopstate: null,
    ResizeObserver: class {
      observe() {}
    },
    setInterval: () => {},
    fetch: (path, opts) => request(url + path, opts),
  });
  const $ = (id) => document.getElementById(id),
    v = $("viewport");
  Object.defineProperties(v, {
    clientWidth: { value: 1790 },
    clientHeight: { value: 1342 },
  });
  v.setPointerCapture = () => {};
  window.localStorage.setItem(
    "sultan-chronicles-session",
    JSON.stringify({ realm: 0 }),
  );
  await startWithTerritory(2, 350, 800);
  assert.equal(document.querySelectorAll(".row").length, 8);
  const click = (s) => document.querySelector(s).click();
  const pointer = (action, x, y) =>
    v["onpointer" + action]({
      target: v,
      clientX: x,
      clientY: y,
      pointerId: 1,
    });
  const tap = (x, y) => {
    pointer("down", x, y);
    pointer("up", x, y);
  };
  const publish = async (name) => {
    $("title").value = name;
    $("editor").requestSubmit();
    for (let i = 0; i < 100 && $("editor"); i++) await delay(20);
    assert.ok($("share"), $("error")?.textContent);
    $("fit").click();
  };
  click("nav [data-go=terrain]");
  // Unlock as admin (realm 2) via localStorage hash to test the land brush workflow.
  const { REALM_KEY_HASHES } = await import("../src/keys.js");
  window.localStorage.setItem(
    "sultan-chronicles-session",
    JSON.stringify({ realm: 2 }),
  );
  window.localStorage.setItem(
    "sultan-chronicles-unlocks",
    JSON.stringify({ 2: REALM_KEY_HASHES[2] }),
  );
  click("nav [data-go=atlas]");
  click("nav [data-go=terrain]");
  assert.equal(document.querySelectorAll(".palette button").length, 11);
  click("[data-new=land]");
  const landscape = () => document.querySelector(".landscape")?.innerHTML;
  const before = landscape();
  pointer("down", 300, 800);
  pointer("move", 350, 800);
  pointer("up", 400, 800);
  const painted = landscape();
  assert.notEqual(painted, before);
  assert.ok(painted.includes("Q"));
  $("undo").click();
  assert.equal(landscape(), before);
  $("redo").click();
  assert.equal(landscape(), painted);
  $("mode").value = "erase";
  tap(300, 800);
  $("undo").click();
  assert.equal(document.querySelectorAll("#samples button").length, 22);
  click('#samples button[title="Heath"]');
  assert.equal($("title").required, false);
  await publish("");
  assert.match($("panel").textContent, /Unnamed/);
  assert.equal(document.querySelector(".landscape text"), null);
  $("edit").click();
  $("title").value = "Test island";
  $("title").oninput();
  $("fontSize").value = "36";
  $("fontSize").oninput();
  assert.equal(
    document.querySelector(".landscape text").getAttribute("font-size"),
    "36",
  );
  await publish("Test island");
  assert.equal(
    document.querySelector(".landscape text").getAttribute("font-size"),
    "36",
  );
  const [land] = await (await request(url + "/api")).json();
  assert.equal(land.type, "land");
  // Switching to Heath after painting preserves the earlier Green grass stroke (index 2).
  assert.deepEqual(land.style, [2, 100, 65, 100, 0, 0, 36]);
  click("nav [data-go=terrain]");
  click("[data-new=pine]");
  $("mode").value = "stamp";
  tap(350, 800);
  assert.equal(
    document.querySelectorAll('.landscape use[href^="#art-pine"]').length,
    1,
  );
  await publish("Pines");
  click("nav [data-go=build]");
  click("[data-new=city]");
  tap(350, 800);
  await publish("Forest city");
  const res = await request(url + "/api", {
    method: "DELETE",
    body: JSON.stringify(land),
  });
  assert.equal(res.status, 409);
  assert.equal((await (await request(url + "/api")).json()).length, 4);
});
