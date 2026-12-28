import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { landscape } from "../src/map/landscape.js";
import { geography } from "../src/map/geography.js";
import { loadTiles, tiles } from "../src/map/materials.js";
import { mountain } from "../src/map/summits.js";

test("merged shoreline replaces old surf with textured grass and keeps deep water clear", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(JSON.parse(readFileSync("public/textures.json"))),
  );
  await loadTiles();
  assert.equal(tiles.length, 22);
  const entries = [
    {
      type: "land",
      points: [
        [945, 1100, 48, 0],
        [990, 1100, 45, 1],
      ],
    },
  ];
  const surface = geography(entries);
  const svg = landscape(entries, surface, String);
  assert.doesNotMatch(svg, /<circle/);
  const raster = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  const pixel = (x, y) =>
    raster.subarray((y * 1790 + x) * 4, (y * 1790 + x) * 4 + 4);
  const green = [];
  for (let x = 920; x < 990; x++) {
    const [r, g, b, a] = pixel(x, 1100);
    assert.ok(a > 245 && g > b + 20);
    green.push(g);
  }
  assert.ok(Math.max(...green) - Math.min(...green) > 25);
  const edge = surface.landRows[1100][1];
  assert.ok(pixel(edge - 4, 1100)[1] < 120);
  assert.equal(pixel(edge + 5, 1100)[3], 0);
  assert.equal(pixel(edge + 28, 1100)[3], 0);
  assert.equal(pixel(850, 1100)[3], 0);
  assert.equal(
    new Set(Array.from({ length: 9 }, (_, i) => mountain(i + 1))).size,
    9,
  );
});
