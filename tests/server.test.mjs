import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createAtlasServer } from "../server.mjs";

test("atlas persists entries and enforces realm uniqueness, placement, and versions", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "sultan-atlas-"));
  const dataFile = join(directory, "atlas.json");
  let server;
  let base;
  async function start() {
    server = createAtlasServer({ dataFile }).listen(0, "127.0.0.1");
    await once(server, "listening");
    base = "http://127.0.0.1:" + server.address().port;
  }
  async function stop() {
    if (server?.listening)
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
  }
  t.after(async () => {
    await stop();
    await rm(directory, { recursive: true, force: true });
  });

  async function call(status, method = "GET", body) {
    const response = await fetch(base + "/api", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const value = await response.json();
    assert.equal(response.status, status, JSON.stringify(value));
    if (status >= 400) assert.equal(typeof value.error, "string");
    return value;
  }

  await start();
  assert.deepEqual(await call(200), []);
  const profile = {
    realm: 0,
    type: "realm",
    name: "Atlas",
    lore: "",
    author: "",
    culture: "",
    points: [],
  };
  const claim = await call(200, "POST", profile);
  assert.equal(typeof claim.id, "string");
  assert.equal(claim.version, 1);
  assert.ok(Number.isFinite(Date.parse(claim.updated)));
  for (const field of ["key", "salt", "hash"]) assert.ok(!(field in claim));
  await call(409, "POST", profile);
  await call(400, "POST", { ...profile, points: [[1790, 0]] });
  const city = { ...profile, type: "city", points: [[900, 600]] };
  await call(400, "POST", { ...city, points: [[600, 600]] });
  await call(400, "POST", { ...city, type: "road" });
  // Both ends are on land, but the road crosses open water.
  await call(400, "POST", {
    ...city,
    type: "road",
    points: [
      [900, 600],
      [1600, 600],
    ],
  });
  await call(400, "POST", { ...city, type: "port" });
  await call(400, "POST", {
    ...city,
    type: "shipping",
    points: [
      [900, 600],
      [910, 600],
    ],
  });
  for (const type of ["hero", "lore"]) {
    await call(400, "POST", { ...city, type });
    const record = await call(200, "POST", { ...profile, type });
    assert.deepEqual(record.points, []);
    await call(200, "DELETE", { id: record.id, version: record.version });
  }
  const created = await call(200, "POST", city);
  await call(400, "POST", { ...city, id: created.id });
  const updated = await call(200, "POST", {
    ...city,
    id: created.id,
    version: 1,
    name: "Harbor",
  });
  assert.equal(updated.version, 2);
  await call(409, "POST", { ...city, id: created.id, version: 1 });
  assert.deepEqual(await call(200), [updated, claim]);
  assert.doesNotMatch(await readFile(dataFile, "utf8"), /"(key|salt|hash)"/);
  await stop();
  await start();
  assert.deepEqual(await call(200), [updated, claim]);
  await call(400, "DELETE", { id: updated.id });
  await call(409, "DELETE", { id: updated.id, version: 1 });
  await call(200, "DELETE", { id: updated.id, version: 2 });
  assert.deepEqual(await call(200), [claim]);
  assert.equal((await fetch(base + "/server.mjs")).status, 404);
  await stop();
  const hero = { ...updated, type: "hero", points: [] };
  await writeFile(
    dataFile,
    JSON.stringify([
      { ...hero, points: city.points, salt: "old", hash: "secret" },
      { ...claim, key: "legacy" },
    ]),
  );
  await start();
  assert.deepEqual(await call(200), [hero, claim]);
  assert.deepEqual(JSON.parse(await readFile(dataFile, "utf8")), [hero, claim]);
  await call(200, "POST", { ...hero, author: "Another player" });

  for (const file of [
    "map.png",
    "map.js",
    "terrain.js",
    "terrain-mask.js",
    "sites.js",
  ]) {
    const response = await fetch(base + "/" + file, { method: "HEAD" });
    assert.equal(response.status, 200, file);
    assert.equal(
      response.headers.get("content-type"),
      file.endsWith(".png") ? "image/png" : "text/javascript",
    );
  }
});
