import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as flush } from "node:timers/promises";
import {
  realmStats,
  WAR_PREFIX,
  TREATY_PREFIX,
  REAL_MS_PER_YEAR,
} from "../src/game/era.js";
import { parseShips, SHIP_PREFIX } from "../src/game/fleet.js";

test("allied combatant opens War from Stories, chooses a landing and scores the selected war", async () => {
  const { window } = new JSDOM(readFileSync("public/index.html", "utf8"), {
    url: "http://localhost/",
  });
  const errors = [],
    writes = [];
  window.addEventListener("error", (event) => errors.push(event.message));
  const updated = Date.now() - 2 * REAL_MS_PER_YEAR;
  const record = (id, realm, name, lore) => ({
    id,
    realm,
    name,
    lore,
    updated,
    type: "lore",
    points: [],
    version: 1,
  });
  const entries = [
    ...Array.from({ length: 8 }, (_, i) => ({
      id: "city" + i,
      type: "city",
      realm: 0,
      name: "Town",
      points: [[610, 980]],
      updated,
    })),
    {
      id: "home",
      realm: 0,
      type: "region",
      name: "West",
      points: [[845, 671, 28, 0]],
      updated,
    },
    record("other", 0, WAR_PREFIX + "North", "Target realm #4"),
    record("front", 3, WAR_PREFIX + "South", "Target realm #0"),
    record(
      "ally",
      1,
      TREATY_PREFIX + "Friends",
      "Treaty type: alliance\nPartner realm #0",
    ),
    record(
      "rival",
      3,
      SHIP_PREFIX + "Rival",
      "Route: 400,500 -> 250,300\nDurationMs: 50\nTroops: 12",
    ),
    record(
      "first",
      0,
      SHIP_PREFIX + "First",
      "Route: 400,500 -> 250,300\nDurationMs: 50",
    ),
    record(
      "reserve",
      0,
      SHIP_PREFIX + "Reserve",
      "Route: 400,500 -> 895,671\nDurationMs: 50",
    ),
    record(
      "second",
      0,
      SHIP_PREFIX + "Second",
      "Route: 400,500 -> 895,671\nDurationMs: 50\nTroops: 300",
    ),
    {
      id: "enemy",
      type: "region",
      name: "Front",
      realm: 3,
      points: [[895, 671, 28, 0]],
      updated,
    },
  ];
  let tick, step;
  let now = Date.now();
  Date.now = () => now;
  Object.assign(globalThis, {
    document: window.document,
    location: window.location,
    history: window.history,
    localStorage: window.localStorage,
    onpopstate: null,
    confirm: () => true,
    alert: () => {},
    ResizeObserver: class {
      observe() {}
    },
    setInterval: (fn, ms) => {
      if (ms === 5000) tick = fn;
      if (ms === 1000) step = fn;
    },
    fetch: async (path, opts) => {
      if (path !== "/api") return new Response("", { status: 404 });
      if (!opts) return Response.json(entries);
      const item = JSON.parse(opts.body);
      writes.push(item);
      const saved = {
        ...item,
        id: item.id || "push" + entries.length,
        version: (item.version || 0) + 1,
        updated: Date.now(),
      };
      const i = entries.findIndex((e) => e.id === saved.id);
      if (i >= 0) entries.splice(i, 1);
      entries.unshift(saved);
      return Response.json(saved);
    },
  });
  const $ = (id) => document.getElementById(id);
  const view = $("viewport");
  Object.defineProperties(view, {
    clientWidth: { value: 1790 },
    clientHeight: { value: 1342 },
  });
  view.setPointerCapture = () => {};
  localStorage.setItem(
    "sultan-chronicles-session",
    JSON.stringify({ realm: 0 }),
  );
  await import("../src/app.js");
  await flush();
  const click = (selector) => document.querySelector(selector).click();
  click('nav [data-go="lorebook"]');
  const marker = document.querySelector(".target");
  click('nav [data-go="war"]');
  assert.deepEqual(errors, []);
  assert.match($("panel").textContent, /Active wars · 2/);
  assert.match($("panel").textContent, /Friends/);
  assert.ok(document.querySelector("[data-call-ally]"));
  tick();
  assert.equal(document.querySelector(".target"), marker);
  assert.match($("live-army").textContent, /Available/);
  click('[data-conquer="front"]');
  await flush();
  const tap = (clientX, clientY) => {
    const e = { clientX, clientY, target: view, pointerId: 1 };
    view.onpointerdown(e);
    view.onpointerup(e);
  };
  tap(100, 100);
  assert.equal($("front-submit").disabled, true);
  tap(895, 671);
  assert.match($("front-preview").textContent, /local defenders/);
  $("front-men").value = "12";
  $("front-men").oninput();
  assert.match($("front-home").textContent, /available after/);
  const beforeAttack = realmStats(0, entries, now).army;
  $("front-form").requestSubmit();
  await flush();
  assert.equal(realmStats(0, entries, now).army, beforeAttack - 12);
  assert.ok(document.querySelector("[data-front-status]"));
  now += 31000;
  await step();
  assert.equal(realmStats(0, entries, now).deployed.land, 0);
  assert.ok(writes.some((w) => w.name.startsWith("⚑ Front report")));
  assert.ok(realmStats(0, entries, now).army > beforeAttack - 12);
  writes.length = 0;

  click("#declare-war");
  assert.equal($("war-attacker").value, "0");
  $("war-defender").value = "3";
  $("war-title").value = "Duplicate";
  $("war-notes").value = "Test";
  $("war-form").requestSubmit();
  await flush();
  assert.match($("error").textContent, /already/);
  assert.equal(writes.length, 0);
  click("#war-cancel");
  click('[data-go="fleet"]');
  assert.equal(document.querySelector("[data-confiscate-ship]"), null);
  click('[data-captor="first"][data-battle-ship="rival"]');
  await flush();
  assert.deepEqual(
    writes.map((e) => e.id),
    ["first"],
  );
  assert.equal(writes[0].realm, 0);
  assert.match(writes[0].name, /Naval battle/);
  assert.equal(document.querySelector('[data-locate-ship="first"]'), null);
  writes.length = 0;
  assert.equal(document.querySelector('[data-occupy-ship="reserve"]'), null);
  assert.match(
    document.querySelector('[data-front-status="reserve"]').textContent,
    /Reinforce/,
  );
  await flush();
  assert.equal(writes.length, 0);
  const home = realmStats(0, entries).army;
  const reinforce = async (amount) => {
    click('[data-reinforce="reserve"]');
    const form = $("reinforcements");
    form.querySelector("input[type=number]").value = amount;
    form.requestSubmit();
    await flush();
  };
  await reinforce(home + 1);
  await flush();
  assert.equal(writes.length, 0);
  await reinforce(30);
  await flush();
  assert.equal(realmStats(0, entries).army, home - 30);
  click('[data-occupy-ship="reserve"]');
  await flush();
  assert.equal($("editor"), null);
  assert.match(
    document.querySelector('[data-front-status="reserve"]').textContent,
    /30 vs/,
  );
  now += 5000;
  await step();
  await reinforce(120);
  await flush();
  assert.equal(realmStats(0, entries).army, home - 150);
  now += 26000;
  await step();
  assert.match(
    document.querySelector('[data-front-status="reserve"]').textContent,
    /Advancing/,
  );
  assert.ok(document.querySelector("svg.terrain-targets path"));
  writes.length = 0;
  now += 60000;
  await step();
  assert.deepEqual(errors, []);
  assert.deepEqual(
    writes.map((e) => e.id),
    [undefined, "reserve", "front"],
  );
  assert.equal(writes[0].type, "region");
  assert.doesNotMatch(writes[0].lore, /Claim: unclaimed/);
  const survivor = parseShips([writes[1]])[0];
  assert.ok(survivor.arrived && survivor.troops < 150 && survivor.campaign);
  assert.match(writes[2].lore, /WinScore: #0/);
  await step();
  assert.equal(writes.length, 3);
});
