import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { assets } from "./scripts/assets.mjs";
import { optimize } from "./scripts/fast-map.mjs";

const output = "dist";
for (const [url, { file }] of assets) {
  if (url === "/map.png" || url === "/runtime.js") continue;
  const target = join(output, url);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(file, target);
}
copyFileSync("src/pages-runtime.js", join(output, "runtime.js"));
await optimize(output);
