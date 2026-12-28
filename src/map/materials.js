export const names = [
  "Limestone",
  "Frost",
  "Green grass",
  "Heath",
  "Spring grass",
  "Peat",
  "Dry grass",
  "Loam",
  "Ochre",
  "Clay",
  "Stone",
  "Sand",
  "Rust",
  "Red earth",
  "Slate",
  "Silt",
  "Basalt",
  "Wetland",
  "Deep sea",
  "Coastal blue",
  "Snow",
  "Ice",
];
export const originals = {
  land: 2,
  meadow: 4,
  snow: 20,
  desert: 11,
  marsh: 17,
  pine: 5,
  oak: 3,
  autumn: 12,
  jungle: 17,
  hill: 3,
  mountain: 10,
  region: 2,
};
export const defaults = (t) => [originals[t], 100, 65, 100, 0, 0];
export function validStyle(v) {
  return (
    Array.isArray(v) &&
    (v.length === 6 || v.length === 7 || v.length === 9) &&
    v.every(
      (n, i) =>
        Number.isInteger(n) &&
        n >= [0, 5, 0, 25, -180, 0, 10, 0, 0][i] &&
        n <= [21, 100, 100, 300, 180, 9, 72, 1789, 1341][i],
    )
  );
}
export let tiles = [];
let pending;
export function loadTiles() {
  return (pending ??= fetch("./textures.json")
    .then((r) => {
      if (!r.ok) throw Error("Texture sheet unavailable");
      return r.json();
    })
    .then((data) => {
      tiles = data;
    })
    .catch(() => {
      pending = null;
    }));
}
export function controls(t, style, swatch) {
  const slider = (i, title, min, max, unit = "%") =>
    '<label class="parameter">' +
    title +
    '<output id="read' +
    i +
    '">' +
    style[i] +
    unit +
    '</output><input type="range" data-param="' +
    i +
    '" min="' +
    min +
    '" max="' +
    max +
    '" value="' +
    style[i] +
    '"></label>';
  return (
    '<div class="brushbox"><div class="brush-head">' +
    swatch(t) +
    "<label>Tool<select id=mode><option value=paint>Brush</option><option value=stamp>Stamp</option><option value=erase>Erase</option><option value=label>Move label</option><option value=pan>Pan</option></select></label></div>" +
    (t === "region"
      ? '<input type=hidden id=radius value=28><div class="parameter" style="grid-column:1/-1">Fixed conquest radius <output id=size>28 px</output></div>'
      : "<label class=parameter>Brush radius <output id=size>32</output><input type=range min=8 max=100 id=radius value=32></label>") +
    "<button type=button id=undo>Undo stroke</button><button type=button id=redo>Redo</button>" +
    (t === "mountain" ? "<section id=summits></section>" : "") +
    (t === "region"
      ? ""
      : '<details class="materials"><summary id="material-name"></summary><div id="samples"></div></details>') +
    slider(1, "Opacity", 5, 100) +
    slider(2, "Softness", 0, 100) +
    slider(3, "Scale / stamp size", 25, 300) +
    slider(4, "Rotation", -180, 180, "°") +
    "</div>"
  );
}
export function bindMaterials(draft, refresh, mountain, onSplit) {
  const form = document.getElementById("editor"),
    style = draft.style;
  function palette() {
    const grid = form.querySelector("#samples");
    if (!grid) return;
    const title = form.querySelector("#material-name");
    title.textContent = names[style[0]] + " · 22 textures";
    if (tiles.length)
      title.style.backgroundImage =
        "linear-gradient(90deg,#080c0fd9,transparent),url(" +
        tiles[style[0]] +
        ")";
    grid.innerHTML = names
      .map(
        (n, i) =>
          '<button type=button aria-label="' +
          n +
          '" title="' +
          n +
          '" aria-pressed="' +
          (style[0] === i) +
          '" style="background-image:url(' +
          (tiles[i] || "") +
          ')"></button>',
      )
      .join("");
    grid.querySelectorAll("button").forEach(
      (b, i) =>
        (b.onclick = () => {
          if (style[0] === i) return;
          if (onSplit && onSplit({ 0: i })) return;
          style[0] = i;
          palette();
          refresh();
        }),
    );
  }
  palette();
  if (!tiles.length)
    loadTiles().then(() => {
      if (form.isConnected) palette();
    });
  const peaks = form.querySelector("#summits");
  if (peaks) {
    peaks.innerHTML =
      Array.from(
        { length: 9 },
        (_, i) =>
          '<button type=button aria-label="Peak ' +
          (i + 1) +
          '"><svg viewBox="-29 -25 58 46">' +
          mountain(i + 1) +
          "</svg></button>",
      ).join("") + "<button type=button>Mix peaks</button>";
    const select = (i) => {
      style[5] = i;
      peaks.querySelectorAll("button").forEach((b, j) => {
        b.setAttribute("aria-pressed", (j + 1) % 10 === i);
        b.onclick = () => {
          select((j + 1) % 10);
          refresh();
        };
      });
    };
    select(style[5]);
  }
  let frame;
  form.querySelectorAll("[data-param]").forEach(
    (b) =>
      (b.oninput = () => {
        const i = Number(b.dataset.param);
        style[i] = Number(b.value);
        form.querySelector("#read" + i).textContent =
          b.value + (i === 4 ? "°" : "%");
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          if (form.isConnected) refresh();
        });
      }),
  );
}
