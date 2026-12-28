import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAtlasServer } from "../server.mjs";
import {
  BASE_REALMS,
  allRealmIds,
  nextRealmId,
  realmName,
  validRealmMeta,
} from "../src/game/realms.js";
import { landscape } from "../src/map/landscape.js";
import { geography } from "../src/map/geography.js";

test("custom kingdoms: create, validate, assign entries, color regions, and protect deletion", async () => {
  const dir = mkdtempSync(join(tmpdir(), "atlas-realms-"));
  const server = createAtlasServer({ dataFile: join(dir, "data.json") });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + server.address().port + "/api";
  const post = (body) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const del = (body) =>
    fetch(url, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  try {
    // Out-of-range realm rejected.
    const tooHigh = await post({
      realm: 100,
      type: "realm",
      name: "",
      author: "",
      lore: "",
      culture: "",
      points: [],
      meta: { title: "Bad", color: 0, emblem: 0, size: 24, angle: 0 },
    });
    assert.equal(tooHigh.status, 400);

    // Custom kingdom without valid meta rejected.
    assert.equal(
      validRealmMeta({ title: " ", color: 0, emblem: 0, size: 24, angle: 0 }),
      false,
    );
    const badMeta = await post({
      realm: 8,
      type: "realm",
      name: "",
      author: "",
      lore: "",
      culture: "",
      points: [],
    });
    assert.equal(badMeta.status, 400);

    // Create custom kingdom with a placed label.
    const createdRes = await post({
      realm: 8,
      type: "realm",
      name: "Ember Empress",
      author: "Tester",
      lore: "Forged on the western isle.",
      culture: "Fire lanterns",
      points: [[200, 500]],
      meta: {
        title: "Sultan of Ember",
        color: 11,
        emblem: 8,
        size: 28,
        angle: -12,
      },
    });
    assert.equal(createdRes.status, 200);
    const kingdom = await createdRes.json();
    assert.equal(kingdom.realm, 8);
    assert.equal(kingdom.meta.title, "Sultan of Ember");
    assert.deepEqual(kingdom.points, [[200, 500]]);

    // Helpers reflect the new kingdom.
    assert.deepEqual(allRealmIds([kingdom]), [
      ...BASE_REALMS.map((_, i) => i),
      8,
    ]);
    assert.equal(nextRealmId([kingdom]), 9);
    assert.equal(realmName(8, [kingdom]), "Sultan of Ember");

    // Region belonging to custom kingdom renders with its chosen color (#b8432e).
    const region = {
      id: "reg-1",
      type: "region",
      realm: 8,
      name: "Ember Reach",
      points: [[500, 500, 40, 0]],
    };
    const svg = landscape([kingdom, region], geography([region]), (s) => s);
    assert.match(svg, /#b8432e/);

    // Assigning a lore entry to realm 8 succeeds and blocks deleting the kingdom.
    const loreRes = await post({
      realm: 8,
      type: "lore",
      name: "Ash Hymn",
      author: "",
      lore: "Sung at dusk.",
      culture: "",
      points: [],
    });
    assert.equal(loreRes.status, 200);
    const loreEntry = await loreRes.json();

    const blocked = await del({ id: kingdom.id, version: kingdom.version });
    assert.equal(blocked.status, 409);

    // Original realm deletion is forbidden.
    const origRes = await post({
      realm: 0,
      type: "realm",
      name: "King Ronk",
      author: "",
      lore: "History",
      culture: "",
      points: [],
    });
    const orig = await origRes.json();
    const blockOrig = await del({ id: orig.id, version: orig.version });
    assert.equal(blockOrig.status, 400);

    // Once dependent entry is deleted, custom kingdom can be deleted.
    assert.equal(
      (await del({ id: loreEntry.id, version: loreEntry.version })).status,
      200,
    );
    assert.equal(
      (await del({ id: kingdom.id, version: kingdom.version })).status,
      200,
    );
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
