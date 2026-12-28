# Sultan Chronicles · prefactor

This branch preserves the flat game source before the project was reorganized. The original app, map, rules, combat, fleet, bots, styles and replay renderer live at the repository root. See `main` for the maintained edition.

Use Node 22, run `npm ci` and `npm start`, then open http://localhost:4173. Use only on a trusted local network. Each installation starts with an empty save.

The public snapshot omits deployment code and credentials. Realm keys are empty and the key test uses temporary values. The local server also serves the previously omitted bot module and the archived replay files.

Run `npm test` to reproduce the historical test baseline. Five editor and terrain tests use outdated map coordinates or lack an ownership fixture. The maintained suite on `main` corrects those fixtures.

## Historical files

- `archive-v1/` contains the original V1 map, tower coordinates, terrain mask, fleet, military and era modules. Copies of the shared terrain helpers let those modules resolve their imports against the V1 mask.
- `v2/` preserves the second map and its mask generator.
- The replay contains 294 archived entries. Author names have been removed and record UUIDs replaced consistently. It shows the archived records in timestamp order. Earlier revisions of edited or deleted records are unavailable.
- `examples/terrain-save.json` is a standalone terrain fixture. Copy it to a new file and set `ATLAS_DATA_FILE` to that path to try it without replacing an existing save.
