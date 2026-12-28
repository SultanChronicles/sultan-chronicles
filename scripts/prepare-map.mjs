import sharp from "sharp";
import { sites } from "../src/map/sites.js";
// Bake the original canvas terrain pass once, keeping the map coordinates unchanged.
const {
  data,
  info: { width, height },
} = await sharp("public/map.png")
  .removeAlpha()
  .toColourspace("srgb")
  .raw()
  .toBuffer({ resolveWithObject: true });
if (width !== 1790 || height !== 1342)
  throw Error("Map dimensions do not match the atlas");
for (const [x, y] of sites) {
  for (let j = y - 20; j < y + 20; j++)
    for (let i = x - 12; i < x + 12; i++) {
      const index = (j * width + i) * 3;
      const r = data[index],
        g = data[index + 1],
        b = data[index + 2];
      if ((r > 188 && g > 180 && b > 155) || (g > b * 1.55 && g > r * 0.82))
        continue;
      const nearby = index + 3 * (x < 60 ? 28 : -27);
      data.copy(data, index, nearby, nearby + 3);
    }
}
const image = sharp(data, { raw: { width, height, channels: 3 } });
await Promise.all([
  image.clone().png({ compressionLevel: 9 }).toFile("public/terrain.png"),
  image.clone().resize(640).jpeg({ quality: 75 }).toFile("public/preview.jpg"),
]);
