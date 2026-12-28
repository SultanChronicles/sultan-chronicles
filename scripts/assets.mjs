import { extname } from "node:path";

// Only these files may be served. Never publish the project root or archive folders.
const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".png": "image/png",
};
export const assets = new Map();
function add(directory, names) {
  for (const name of names) {
    assets.set("/" + name, {
      file: directory + "/" + name,
      type: types[extname(name)],
    });
  }
}
add("public", [
  "index.html",
  "style.css",
  "map.png",
  "terrain.png",
  "preview.jpg",
  "textures.json",
  "replay.html",
  "sample-replay.json",
  "archive-v1-data.json",
  "archive-v1-map.jpg",
]);
add("src", [
  "app.js",
  "keys.js",
  "state.js",
  "runtime.js",
  "replay.js",
  "game/bots.js",
  "game/era.js",
  "game/fleet.js",
  "game/fronts.js",
  "game/military.js",
  "game/realms.js",
  "map/geography.js",
  "map/icons.js",
  "map/landscape.js",
  "map/map.js",
  "map/materials.js",
  "map/relief.js",
  "map/sites.js",
  "map/summits.js",
  "map/terrain.js",
  "map/terrain-cache.js",
  "map/terrain-mask.js",
  "ui/account.js",
  "ui/army.js",
  "ui/fronts.js",
  "ui/diplomacy.js",
  "ui/dom.js",
  "ui/editor.js",
  "ui/fleet-panel.js",
  "ui/rules.js",
  "ui/war.js",
  "ui/match.js",
  "ui/treaties.js",
  "ui/campaigns.js",
  "ui/peace.js",
]);
