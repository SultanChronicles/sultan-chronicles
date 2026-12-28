# Sultan Chronicles

A collaborative strategy atlas for eight starting realms. Paint borders, build cities and ports, sail fleets, negotiate treaties and publish stories on a shared map.

## Run a local world

Use Node.js 22 and run these commands from the project root.

```sh
npm ci
npm start
```

Open http://localhost:4173. Choose a realm, then open the War room to expand. The first expansion establishes a foothold on land. Use Infrastructure to place settlements and connect them with routes. The replay page contains a small example.

The Node server stores the world in `atlas-data.json`. Set `ATLAS_DATA_FILE` to change that path. Back up the save before changing maps. The server binds to localhost by default. Anyone with access to the API can change records. Realm selection and browser locks are UI controls. Use the server only with trusted players on a private network.

## Browser demo

[Play Sultan Chronicles on GitHub Pages](https://sultanchronicles.github.io/sultan-chronicles/).

On GitHub, pushes to `main` run the tests and publish `dist/` to Pages. The GitLab mirror has a separate CI configuration. Run `npm run build` to build the same static site locally. Serve that directory over HTTP to preview it.

The demo stores a separate world in each browser. Clearing site data erases that world. Sharing the link opens the game without sharing saves. For a shared world, use the Node server.

## Development

- Run `npm test` for the complete suite or `node --test tests/war-room.test.mjs` for one feature.
- `src/app.js` handles navigation and updates. `src/state.js` holds shared client state.
- `src/game/` contains game rules, bot decisions, combat and voyages.
- `src/ui/` contains the editor, account controls, war room, diplomacy, fleets and results.
- `src/map/` handles map rendering, input, terrain and placement.
- `src/runtime.js` calls the local API. The Pages build uses `src/pages-runtime.js` for browser storage.
- `scripts/assets.mjs` lists files served by the local server and copied by the static build. Register new browser modules there.

To replace the map, update `public/map.png` at 1790 × 1342, install Pillow, run `python3 scripts/generate-terrain.py` and `npm run map`, then check the coordinate fixtures with `npm test`.

## License

The source code is available under the MIT License. Map artwork, textures and other creative assets are excluded from the code license.
