// Import the user's three-row Core texture sheet, excluding all picker UI.
import sharp from "sharp";
import { writeFileSync } from "node:fs";
const tiles = [];
for (let i = 0; i < 22; i++) {
  const left = 56 + (i % 8) * 200,
    top = 141 + Math.floor(i / 8) * 146;
  const pixels = await sharp(process.argv[2])
    .extract({ left, top, width: 176, height: 112 })
    .removeAlpha()
    .raw()
    .toBuffer();
  // Blend opposite borders to make a seamless tile without mirrored seams.
  const tile = Buffer.alloc(144 * 88 * 3);
  for (let y = 0; y < 88; y++)
    for (let x = 0; x < 144; x++) {
      const a = Math.min(1, x / 32),
        b = Math.min(1, y / 24);
      for (let c = 0; c < 3; c++) {
        const sample = (u, v) => pixels[(v * 176 + u) * 3 + c];
        const line = (v) =>
          a === 1
            ? sample(x, v)
            : a * sample(x, v) + (1 - a) * sample(x + 144, v);
        tile[(y * 144 + x) * 3 + c] = Math.round(
          b === 1 ? line(y) : line(y) * b + line(y + 88) * (1 - b),
        );
      }
    }
  const png = await sharp(tile, {
    raw: { width: 144, height: 88, channels: 3 },
  })
    .png()
    .toBuffer();
  tiles.push("data:image/png;base64," + png.toString("base64"));
}
writeFileSync("public/textures.json", JSON.stringify(tiles));
