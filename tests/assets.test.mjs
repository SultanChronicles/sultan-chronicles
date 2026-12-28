import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { build } from "esbuild";
import { createAtlasServer } from "../server.mjs";

test("local server exposes both module graphs without exposing project data", async (t) => {
  const server = createAtlasServer({ dataFile: join(tmpdir(), randomUUID()) });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  const pages = await Promise.all(
    ["/", "/replay.html"].map(async (path) => {
      const response = await fetch(origin + path);
      assert.equal(response.status, 200, path);
      const script = (await response.text()).match(
        /<script type="module" src="([^"]+)"/,
      );
      assert.ok(script, path);
      return new URL(script[1], origin + path).pathname;
    }),
  );
  await build({
    entryPoints: pages,
    bundle: true,
    format: "esm",
    write: false,
    outdir: "unused",
    plugins: [
      {
        name: "local-server",
        setup(builder) {
          builder.onResolve({ filter: /.*/ }, ({ path, importer }) => ({
            path: new URL(path, origin + importer).pathname,
            namespace: "atlas",
          }));
          builder.onLoad(
            { filter: /.*/, namespace: "atlas" },
            async ({ path }) => {
              const response = await fetch(origin + path);
              assert.equal(response.status, 200, path);
              assert.equal(
                response.headers.get("content-type"),
                "text/javascript",
                path,
              );
              return { contents: await response.text(), loader: "js" };
            },
          );
        },
      },
    ],
  });
  for (const path of [
    "/.env",
    "/atlas-data.json",
    "/.git/config",
    "/package.json",
    "/scripts/assets.mjs",
  ]) {
    assert.equal((await fetch(origin + path)).status, 404, path);
  }
});
