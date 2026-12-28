import { validStyle } from "./materials.js";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { geography, brushes } from "./geography.js";
import { placementError } from "./terrain.js";
import { MAX_REALM, isCustomRealm, validRealmMeta } from "./realms.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const assets = new Map([
  ["/index.html", "text/html"],
  ["/style.css", "text/css"],
  ["/app.js", "text/javascript"],
  ["/bots.js", "text/javascript"],
  ["/replay.js", "text/javascript"],
  ["/replay.html", "text/html"],
  ["/archive-v1-data.json", "application/json"],
  ["/archive-v1-map.jpg", "image/jpeg"],
  ["/icons.js", "text/javascript"],
  ["/map.png", "image/png"],
  ["/terrain.png", "image/png"],
  ["/preview.jpg", "image/jpeg"],
  ["/geography.js", "text/javascript"],
  ["/landscape.js", "text/javascript"],
  ["/materials.js", "text/javascript"],
  ["/relief.js", "text/javascript"],
  ["/summits.js", "text/javascript"],
  ["/textures.json", "application/json"],
  ["/terrain.js", "text/javascript"],
  ["/sites.js", "text/javascript"],
  ["/terrain-mask.js", "text/javascript"],
  ["/realms.js", "text/javascript"],
  ["/era.js", "text/javascript"],
  ["/fleet.js", "text/javascript"],
  ["/fronts.js", "text/javascript"],
  ["/military.js", "text/javascript"],
  ["/keys.js", "text/javascript"],
  ["/terrain-cache.js","text/javascript"],["/map.js", "text/javascript"],
]);
const types = new Set([
  ...Object.keys(brushes),
  "realm",
  "city",
  "stronghold",
  "port",
  "hero",
  "lore",
  "road",
  "shipping",
]);

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 256 * 1024) {
      req.resume();
      fail(413, "Request too large");
    }
    chunks.push(chunk);
  }
  let value;
  try {
    value = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    fail(400, "Invalid JSON");
  }
  if (!value || Array.isArray(value) || typeof value !== "object")
    fail(400, "Expected an object");
  return value;
}

export function createAtlasServer({
  dataFile = process.env.ATLAS_DATA_FILE ?? join(root, "atlas-data.json"),
} = {}) {
  let entries = [];
  try {
    entries = JSON.parse(readFileSync(dataFile, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  function save(next) {
    const temporary = dataFile + "." + randomUUID() + ".tmp";
    try {
      writeFileSync(temporary, JSON.stringify(next), {
        mode: 0o600,
        flag: "wx",
        flush: true,
      });
      renameSync(temporary, dataFile);
    } finally {
      rmSync(temporary, { force: true });
    }
    entries = next;
  }

  // Migrate old saves atomically before serving any records.
  const migrated = entries.map(({ key, salt, hash, ...entry }) => {
    if (entry.type === "hero") entry.points = [];
    return entry;
  });
  if (JSON.stringify(migrated) !== JSON.stringify(entries)) save(migrated);

  return createServer(async (req, res) => {
    function json(status, value) {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(value));
    }

    try {
      const path = req.url.split("?")[0];
      if (path !== "/api") {
        const asset = path === "/" ? "/index.html" : path;
        if (!assets.has(asset)) fail(404, "Not found");
        if (req.method !== "GET" && req.method !== "HEAD")
          fail(405, "Method not allowed");
        let content;
        try {
          content = readFileSync(join(root, asset.slice(1)));
        } catch (error) {
          if (error.code === "ENOENT") fail(404, "Not found");
          throw error;
        }
        res.writeHead(200, {
          "Content-Type": assets.get(asset),
          "Content-Length": content.length,
        });
        return res.end(req.method === "HEAD" ? undefined : content);
      }
      if (req.method === "GET") return json(200, entries);
      if (req.method !== "POST" && req.method !== "DELETE")
        fail(405, "Method not allowed");

      const {
        id,
        version,
        realm,
        type,
        name,
        author,
        lore,
        culture,
        points,
        style,
        meta,
        curved,
        landingKey,
      } = await readBody(req);
      const deleting = req.method === "DELETE";
      if ((id !== undefined || deleting) && (typeof id !== "string" || !id))
        fail(400, "Invalid id");
      if (
        (version !== undefined || deleting) &&
        (!Number.isSafeInteger(version) || version < 1 || !id)
      ) {
        fail(400, "Invalid version");
      }
      const previous = id && entries.find((entry) => entry.id === id);
      if (id && !previous) fail(404, "Entry not found");
      if (previous && version === undefined) fail(400, "Version required");
      if (previous && previous.version !== version)
        fail(409, "Entry version changed");
      if (previous && !deleting && previous.type !== type)
        fail(400, "Entry type cannot change");
      function checkLand(next) {
        const surface = geography(next);
        for (const e of next) {
          const reason = placementError(
            e.type,
            e.points,
            false,
            surface,
            e.curved,
          );
          if (reason)
            fail(409, "Terrain conflicts with " + e.name + ". " + reason);
        }
      }
      if (deleting) {
        if (previous.type === "realm") {
          if (!isCustomRealm(previous.realm))
            fail(400, "Original realms cannot be deleted");
          const related = entries.filter(
            (e) => e.id !== id && e.realm === previous.realm,
          );
          if (related.length)
            fail(
              409,
              "Remove or reassign the " +
                related.length +
                " entries in this kingdom first.",
            );
        }
        if (previous.type === "land")
          checkLand(entries.filter((e) => e.id !== id));
        save(entries.filter((entry) => entry.id !== id));
        return json(200, previous);
      }

      if (
        !Number.isInteger(realm) ||
        realm < 0 ||
        realm > MAX_REALM ||
        !types.has(type)
      )
        fail(400, "Invalid realm or type");
      if (
        typeof name !== "string" ||
        (!name.trim() && !Object.hasOwn(brushes, type) && !(type === "realm" && isCustomRealm(realm))) ||
        ![author, lore, culture].every((value) => typeof value === "string")
      ) {
        fail(400, "Invalid entry text");
      }
      if (style !== undefined && !validStyle(style))
        fail(400, "Invalid brush settings");
      if (type === "realm" && isCustomRealm(realm) && !validRealmMeta(meta))
        fail(400, "Invalid kingdom settings");
      if (meta !== undefined && (type !== "realm" || !validRealmMeta(meta)))
        fail(400, "Invalid kingdom settings");
      const error = placementError(
        type,
        points,
        false,
        geography(entries),
        curved === true,
      );
      if (error) fail(400, error);
      if (
        type === "realm" &&
        entries.some(
          (entry) =>
            entry.id !== id && entry.type === "realm" && entry.realm === realm,
        )
      ) {
        fail(409, "Realm already claimed");
      }
      const landing = type === "region" && /^[a-f0-9-]{36}$/.test(landingKey) ? landingKey : null;
      if (!id && landing && entries.some(e => e.id === landing)) fail(409, "Landing already recorded");
      const entry = {
        id: id ?? landing ?? randomUUID(),
        version: (previous?.version ?? 0) + 1,
        updated: new Date().toISOString(),
        realm,
        type,
        name,
        author,
        lore,
        culture,
        points,
        style,
        ...(type === "realm" && meta ? { meta } : {}),
        ...(curved === true ? { curved: true } : {}),
      };
      const next = [entry, ...entries.filter((existing) => existing.id !== id)];
      if (type === "land") checkLand(next);
      save(next);
      return json(200, entry);
    } catch (error) {
      const status = error.status ?? 500;
      if (status === 500) console.error(error);
      json(status, {
        error: status === 500 ? "Internal server error" : error.message,
      });
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const host = process.env.HOST ?? "localhost";
  const port = Number(process.env.PORT ?? 4173);
  const server = createAtlasServer();
  server.listen(port, host, () =>
    console.log("Atlas listening on", server.address()),
  );
}
