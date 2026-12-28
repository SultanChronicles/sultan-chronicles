import { startWithTerritory } from "./territory.mjs";
import { JSDOM } from "jsdom";
import { createAtlasServer } from "../server.mjs";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
test("publish a shipping lane through editor and read from another client", async (t) => {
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
  await startWithTerritory(0, 767, 1100);
  assert.equal(document.querySelectorAll(".row").length, 8);
  document.querySelector(".row").click();
  const click = (selector) => document.querySelector(selector).click();
  click('nav [data-go="lorebook"]');
  click('[data-go="hero"]');
  click('[data-new="hero"]');
  assert.equal($("undo"), null);
  assert.equal($("key"), null);
  $("cancel").click();
  click('nav [data-go="build"]');
  click('[data-go="port"]');
  click('[data-new="port"]');
  function tap(clientX, clientY) {
    const event = { clientX, clientY, target: v };
    v.onpointerdown(event);
    v.onpointerup(event);
  }
  tap(650, 1100);
  assert.match($("error").textContent, /shoreline/);
  tap(1200, 1100);
  assert.match($("error").textContent, /shoreline/);
  tap(960, 1100);
  assert.match($("error").textContent, /Expand your territory/);
  tap(767, 1100);
  assert.equal($("error").textContent, "");
  assert.equal(document.querySelectorAll(".pin").length, 1);
  for (let i = 0; i < 20; i++) $("plus").click();
  assert.ok(parseFloat($("marks").style.getPropertyValue("--marker")) <= 38);
  for (let i = 0; i < 20; i++) $("minus").click();
  assert.equal($("fit").textContent, "20%");
  $("overview").click();
  assert.equal($("fit").textContent, "42%");
  $("fit").click();
  assert.equal($("fit").textContent, "100%");
  $("cancel").click();
  click('[data-go="shipping"]');
  click('[data-new="shipping"]');
  $("pathStyle").value = "curve";
  $("pathStyle").onchange();
  for (let clientX of [800, 850, 910]) {
    let event = { clientX, clientY: clientX === 850 ? 1050 : 1100, target: v };
    v.onpointerdown(event);
    v.onpointerup(event);
  }
  $("title").value = "Sea lane";
  $("author").value = "Tester";
  $("lore").value = "<b>Ships</b>";

  $("editor").requestSubmit();
  for (let i = 0; i < 100 && $("editor"); i++) await delay(20);
  assert.ok($("share"), $("error")?.textContent);
  assert.equal($("panel").querySelector("p").textContent, "<b>Ships</b>");
  const [entry] = await (await request(url + "/api")).json();
  assert.equal(entry.curved, true);
  assert.ok(
    document.querySelector("polyline").getAttribute("points").split(" ")
      .length > 3,
  );
  $("edit").click();
  assert.equal($("pathStyle").value, "curve");
  assert.deepEqual(entry.points, [
    [800, 1100],
    [850, 1050],
    [910, 1100],
  ]);
  assert.equal(location.hash, "#" + entry.id);
});
