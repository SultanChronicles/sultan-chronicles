import test from "node:test";
import assert from "node:assert/strict";
import { terrainAt, placementError } from "../src/map/terrain.js";

const land = [600, 1100],
  shore = [767, 1100],
  sea = [820, 1100];

test("settlements, ports and unmapped entries", () => {
  assert.deepEqual(
    [land, shore, sea].map((p) => terrainAt(...p)),
    ["land", "coast", "water"],
  );
  for (const type of ["city", "stronghold", "port"]) {
    for (const p of [land, shore, sea])
      assert.equal(
        placementError(type, [p]) === "",
        p === (type === "port" ? shore : land),
      );
    for (const p of [[NaN, 0], [1790, 100], [0, -1], [0, 1342], null])
      assert.ok(placementError(type, [p]));
  }
  for (const type of ["hero", "lore"]) {
    assert.equal(placementError(type, []), "");
    assert.ok(placementError(type, [land]));
  }
  assert.equal(placementError("realm", []), "");
  assert.equal(placementError("realm", [land]), "");
  assert.ok(placementError("realm", [land, shore]));
  assert.ok(placementError("realm", [[1790, 100]]));
});

test("check every route segment and allow shoreline endpoints", () => {
  for (const [type, start, via, end, wrong] of [
    ["road", land, [700, 1100], [1750, 1100], sea],
    ["shipping", sea, [900, 1100], [100, 1100], land],
  ]) {
    assert.equal(placementError(type, [start], true), "");
    assert.ok(placementError(type, [wrong], true));
    assert.ok(placementError(type, [start]));
    assert.ok(placementError(type, [start, start]));
    assert.equal(placementError(type, [shore, start, via]), "");
    assert.equal(placementError(type, [via, start, shore]), "");
    assert.ok(placementError(type, [start, via, end], true));
    assert.ok(placementError(type, [start, via, end]));
  }
});

import { geography, brushes } from "../src/map/geography.js";
test("new land merges shorelines, permits ports and changes entire route validation", () => {
  const surface = geography([
    {
      type: "land",
      points: [
        [300, 800, 60, 0],
        [360, 800, 60, 0],
      ],
    },
  ]);
  for (const t of Object.keys(brushes)) {
    assert.equal(placementError(t, [[300, 800, 30, 0]], false, surface), "");
    assert.ok(placementError(t, [[300, 800, 9999, 0]], false, surface));
  }
  assert.equal(placementError("port", [[240, 800]], false, surface), "");
  assert.equal(
    placementError(
      "road",
      [
        [280, 800],
        [380, 800],
      ],
      false,
      surface,
    ),
    "",
  );
  assert.ok(
    placementError(
      "shipping",
      [
        [200, 800],
        [450, 800],
      ],
      false,
      surface,
    ),
  );
  assert.ok(placementError("pine", [[100, 800, 32, 0]], false, surface));
});

import { joinStroke, brushRows, outline } from "../src/map/relief.js";
test("incremental brush and undo produce the same outlines as a fresh rasterization", () => {
  const points = [];
  const first = [
    [0, 0, 22, 0],
    [16, 14, 22, 0],
    [32, 22, 23, 0],
  ];
  const second = [
    [1789, 1341, 32, 1],
    [1782, 1330, 22, 1],
    [25, 15, 8, 1],
  ];
  for (const p of first.concat(second)) {
    points.push(p);
    assert.equal(
      outline(brushRows(points)),
      outline(brushRows(points.slice())),
    );
  }
  const joined = joinStroke(first, second);
  assert.deepEqual(brushRows(joined), brushRows(points));
  const original = geography([{ type: "land", points: first }]);
  const edited = geography([{ type: "land", points: joined }]);
  assert.deepEqual(
    edited,
    geography([{ type: "land", points: points.slice() }]),
  );
  assert.deepEqual(
    original,
    geography([{ type: "land", points: first.slice() }]),
  );
});

test("curved routes check bends between valid waypoints", () => {
  const pts = [
    [100, 100],
    [200, 100],
    [200, 200],
  ];
  const coastRows = Array.from({ length: 1342 }, () => []);
  for (const type of ["road", "shipping"]) {
    const landRows = coastRows.map((_, y) =>
      y >= 98 === (type === "road") ? [0] : [],
    );
    const surface = { landRows, coastRows };
    assert.equal(placementError(type, pts, false, surface), "");
    assert.match(placementError(type, pts, false, surface, true), /must stay/);
  }
});
