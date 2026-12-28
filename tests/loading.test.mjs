import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import sharp from "sharp";
test("map loads after a hidden start and can recover from a failed detailed image", async () => {
  const { window } = new JSDOM(readFileSync("public/index.html", "utf8"));
  let resize;
  Object.assign(globalThis, {
    document: window.document,
    location: window.location,
    ResizeObserver: class {
      constructor(fn) {
        resize = fn;
      }
      observe() {}
    },
  });
  const { createMap } = await import("../src/map/map.js");
  const $ = (id) => document.getElementById(id);
  createMap(
    [],
    () => {},
    () => {},
  );
  assert.equal($("world").style.transform, "");
  Object.defineProperties($("viewport"), {
    clientWidth: { value: 375 },
    clientHeight: { value: 250 },
  });
  resize();
  assert.match($("world").style.transform, /scale\(0\.1/);
  const image = $("source");
  Object.defineProperty(image, "complete", { value: true });
  image.dispatchEvent(new window.Event("error"));
  assert.equal($("map-retry").hidden, false);
  assert.equal(image.style.visibility, "hidden");
  $("map-retry").click();
  assert.match(image.src, /terrain.png\?retry=/);
  Object.defineProperty(image, "naturalWidth", { value: 1790 });
  image.dispatchEvent(new window.Event("load"));
  assert.equal(image.style.visibility, "visible");
  assert.equal($("map-retry").hidden, true);
  for (const [file, w] of [
    ["public/terrain.png", 1790],
    ["public/preview.jpg", 640],
  ]) {
    const { info } = await sharp(file)
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.equal(info.width, w);
  }
});

test("full map preserves every original RGB pixel outside interactive tower patches", async () => {
  const { sites } = await import("../src/map/sites.js");
  const decode = (file) => sharp(file).removeAlpha().raw().toBuffer();
  const [original, terrain] = await Promise.all(
    ["public/map.png", "public/terrain.png"].map(decode),
  );
  for (const [x, y] of sites) {
    for (let row = y - 20; row < y + 20; row++) {
      const start = (row * 1790 + x - 12) * 3;
      original.copy(terrain, start, start, start + 24 * 3);
    }
  }
  assert.ok(terrain.equals(original));
});
