import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { terrainCache } from "../src/map/terrain-cache.js";
import { geography } from "../src/map/geography.js";

const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

test("terrainCache bakes SVG once, skips redundant bakes, updates labels independently, and falls back on error", async () => {
  const dom = new JSDOM('<div id="host"></div>');
  const prev = {
    document: globalThis.document,
    Image: globalThis.Image,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    devicePixelRatio: globalThis.devicePixelRatio,
  };

  let rafId = 0;
  const rafs = new Map();
  const draws = [];
  let decodes = 0;
  let shouldFail = false;

  globalThis.document = dom.window.document;
  globalThis.devicePixelRatio = 2;
  globalThis.requestAnimationFrame = (fn) => {
    const id = ++rafId;
    rafs.set(id, fn);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => rafs.delete(id);
  dom.window.HTMLCanvasElement.prototype.getContext = function () {
    return {
      globalCompositeOperation: "source-over",
      drawImage(img, x, y) {
        draws.push({ img, x, y, w: this.width ?? 0, h: this.height ?? 0 });
      },
    };
  };
  globalThis.Image = class {
    constructor() {
      this.src = "";
      this.naturalWidth = 3580;
      this.naturalHeight = 2684;
    }
    async decode() {
      decodes++;
      if (shouldFail) throw new Error("decode failed");
    }
  };

  const flush = async () => {
    const jobs = [...rafs.values()];
    rafs.clear();
    for (const job of jobs) job();
    await new Promise((r) => setTimeout(r, 0));
  };

  try {
    const host = dom.window.document.getElementById("host");
    const render = terrainCache(host, esc);
    const entry = {
      id: "forest-1",
      type: "oak",
      realm: 0,
      name: "Oldwood",
      points: [[200, 200, 24, 0]],
      style: [0, 100, 40, 100, 0, 0, 22],
    };
    const surface = geography([entry]);

    // First render queues one bake and mounts vector target overlay.
    render([entry], surface, null);
    assert.ok(host.querySelector(".terrain-targets"));
    await flush();
    assert.equal(decodes, 1);
    assert.equal(draws.length, 1);
    assert.ok(host.querySelector("canvas.baked-terrain"));
    assert.equal(host.querySelector(".baked-terrain").width, 3580);
    assert.equal(host.querySelector(".baked-terrain").height, 2684);

    // Identical render does nothing.
    render([entry], surface, null);
    await flush();
    assert.equal(decodes, 1);
    assert.equal(draws.length, 1);

    // Label rename updates overlay without re-baking the canvas.
    const renamed = {
      ...entry,
      name: "Newood",
      style: [0, 100, 40, 100, 0, 0, 32],
    };
    render([renamed], surface, null);
    await flush();
    assert.equal(decodes, 1);
    assert.equal(draws.length, 1);
    assert.match(host.querySelector(".terrain-targets").textContent, /Newood/);

    // Switching viewMode to "territory" triggers a new bake.
    render([renamed], surface, null, "territory");
    await flush();
    assert.equal(decodes, 2);
    assert.equal(draws.length, 2);

    // Clearing layers removes canvas and overlay.
    render([], surface, null);
    assert.equal(host.children.length, 0);

    // Decode failure falls back to inline SVG.
    shouldFail = true;
    render([entry], surface, null);
    await flush();
    assert.ok(host.querySelector("svg.landscape"));
    assert.equal(host.querySelector("canvas.baked-terrain"), null);
  } finally {
    globalThis.document = prev.document;
    globalThis.Image = prev.Image;
    globalThis.requestAnimationFrame = prev.requestAnimationFrame;
    globalThis.cancelAnimationFrame = prev.cancelAnimationFrame;
    globalThis.devicePixelRatio = prev.devicePixelRatio;
  }
});
