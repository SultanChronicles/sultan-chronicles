import { build, transform } from "esbuild";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export async function optimize(output) {
  const dir = join(output, "assets");
  mkdirSync(dir, { recursive: true });
  function asset(name, bytes, ext) {
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
    const file = name + "-" + hash + "." + ext;
    writeFileSync(join(dir, file), bytes);
    return "./assets/" + file;
  }
  const [preview, full, js] = await Promise.all([
    sharp("public/terrain.png").resize(512).webp({ quality: 76 }).toBuffer(),
    sharp("public/terrain.png").webp({ lossless: true, effort: 6 }).toBuffer(),
    build({
      entryPoints: [join(output, "app.js")],
      bundle: true,
      format: "esm",
      minify: true,
      write: false,
      target: "es2021",
    }),
  ]);
  const pixels = (input) => sharp(input).raw().toBuffer();
  const [before, after] = await Promise.all([
    pixels("public/terrain.png"),
    pixels(full),
  ]);
  if (!before.equals(after)) throw Error("Map encoding lost pixels");
  const image = asset("terrain", full, "webp");
  const entry = asset("atlas", js.outputFiles[0].contents, "js");
  const css = await transform(readFileSync("public/style.css", "utf8"), {
    loader: "css",
    minify: true,
  });
  const inline = css.code.replace(
    "/preview.jpg",
    "data:image/webp;base64," + preview.toString("base64"),
  );
  const html = readFileSync("public/index.html", "utf8")
    .replace("Early 1500s Atlas", "Demo · Saved only in this browser")
    .replace(
      '<link rel="stylesheet" href="/style.css" />',
      '<link rel="modulepreload" href="' +
        entry +
        '"><link rel="preload" as="image" href="' +
        image +
        '"><style>' +
        inline +
        "</style>",
    )
    .replace('src="/terrain.png"', 'src="' + image + '" decoding="async"')
    .replace('src="/app.js"', 'src="' + entry + '"');
  if (
    !html.includes("data:image/webp;base64,") ||
    html.includes('src="/terrain.png"') ||
    !html.includes('src="' + entry + '"')
  )
    throw Error("Missing startup assets");
  writeFileSync(join(output, "index.html"), html);
  console.log(
    "First response",
    Buffer.byteLength(html),
    "bytes. Preview",
    preview.length,
    "bytes. Lossless map",
    full.length,
    "bytes. All pixels match.",
  );
}
