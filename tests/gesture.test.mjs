import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

test("pinching and dragging never place or open a map item", async () => {
  const { window } = new JSDOM(readFileSync("public/index.html", "utf8"));
  Object.assign(globalThis, {
    document: window.document,
    location: window.location,
    ResizeObserver: class {
      observe() {}
    },
  });
  const $ = (id) => document.getElementById(id);
  const view = $("viewport"),
    world = $("world");
  Object.defineProperties(view, {
    clientWidth: { value: 358 },
    clientHeight: { value: 270 },
  });
  view.getBoundingClientRect = () => ({ left: 10, top: 100 });
  view.setPointerCapture = () => {};
  const { createMap } = await import("../src/map/map.js");
  const visits = [],
    changes = [];
  const map = createMap(
    Array(8).fill("Realm"),
    (id) => visits.push(id),
    (error) => changes.push(error),
  );
  map.update([], null);
  function pointer(action, pointerId, clientX, clientY = 230) {
    view["onpointer" + action]({
      pointerId,
      clientX,
      clientY,
      target: document.querySelector(".target"),
    });
  }
  pointer("down", 1, 140);
  pointer("down", 2, 240);
  pointer("move", 1, 90);
  pointer("move", 2, 290);
  assert.equal($("fit").textContent, "200%");
  assert.equal(Math.round(parseFloat(world.style.transform.slice(10))), -180);
  pointer("move", 1, 110);
  pointer("move", 2, 310);
  assert.equal(Math.round(parseFloat(world.style.transform.slice(10))), -160);
  pointer("up", 2, 310);
  pointer("move", 1, 140);
  pointer("up", 1, 140);
  assert.deepEqual(visits, []);
  pointer("down", 1, 140);
  pointer("move", 1, 150);
  pointer("move", 1, 140);
  pointer("up", 1, 140);
  assert.deepEqual(visits, []);
  pointer("down", 1, 140);
  pointer("up", 1, 140);
  assert.deepEqual(visits, ["r0"]);
  const draft = { type: "city", points: [] };
  map.update([], draft);
  pointer("down", 1, 120);
  pointer("down", 2, 200);
  pointer("cancel", 1, 120);
  pointer("up", 2, 200);
  assert.deepEqual(changes, []);
  assert.deepEqual(draft.points, []);
  pointer("down", 3, 120);
  pointer("up", 3, 120);
  assert.equal(changes.length, 1);
});
