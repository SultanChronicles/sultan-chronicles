import { hash } from "./relief.js";
// Separate ridgelines and broken hatch marks, lit from the northwest.
export function mountain(seed) {
  const rand = (i) => hash(seed + 79, i);
  const x = Math.round(rand(1) * 16 - 8),
    y = -15 - Math.round(rand(2) * 9);
  const line = (a, b, i) => {
    const points = [a];
    for (let j = 1; j < 7; j++) {
      const f = j / 7;
      points.push([
        Math.round(a[0] * (1 - f) + b[0] * f + (rand(i + j) - 0.5) * 3),
        Math.round(a[1] * (1 - f) + b[1] * f + (rand(i + j + 10) - 0.5) * 3),
      ]);
    }
    return [...points, b];
  };
  const top = [x, y],
    ridge = [
      [-27, 15],
      [-18, 5],
      [-12, 1 + Math.round(rand(6) * 6)],
      [x - 5, y + 11],
      top,
      [x + 5, y + 9],
      [14, 1],
      [21, 9],
      [27, 15],
    ];
  let art =
    '<ellipse cx="3" cy="13" rx="24" ry="4" fill="#493b24" opacity=".22" stroke="none"/>';
  const tones = [
    "#aa8e58",
    "#d4b879",
    "#967b4f",
    "#e6cc90",
    "#a58b60",
    "#604832",
    "#856443",
    "#513c2c",
    "#977448",
  ];
  const rays = tones.map((_, i) =>
    line(top, [-26 + i * 6.5, 13 + Math.round(rand(60 + i) * 5)], i * 27),
  );
  for (let i = 0; i < 8; i++) {
    const a = rays[i],
      b = rays[i + 1],
      base = a.at(-1);
    art +=
      '<path d="M' +
      a.join("L") +
      "L" +
      b.slice().reverse().join("L") +
      'Z" fill="' +
      tones[i] +
      '" stroke="' +
      tones[i] +
      '" stroke-width=".45"/>';
    for (let j = 1; j < 6; j++) {
      const f = j / 6;
      const pts = a.map(([u, v], k) => [
        +(u * (1 - f) + b[k][0] * f).toFixed(1),
        +(v * (1 - f) + b[k][1] * f).toFixed(1),
      ]);
      art +=
        '<path d="M' +
        pts.slice(1 + Math.floor(rand(94 + i * 6 + j) * 4), 7).join("L") +
        '" fill="none" stroke="' +
        (j % 3 ? "#392f23" : "#ffe5b0") +
        '" opacity=".48" stroke-width=".35"/>';
    }
    art +=
      '<path d="M' +
      a.slice(1).join("L") +
      '" fill="none" stroke="#33291d" opacity=".65" stroke-width=".5"/>';
  }
  art +=
    '<path d="M' +
    ridge.join("L") +
    '" stroke="#38291b" stroke-width=".8" fill="none"/>';
  art +=
    '<path d="M' +
    [x - 7, y + 13] +
    "L" +
    top +
    'l6 11 -5 -4 -2 4 -1 -3Z" fill="#f1dfbd" opacity=".9" stroke="#625038" stroke-width=".45"/>';
  return art;
}

// Draw interlocking foliage in three values, with sparse sunlit tips.
export function tree(type, seed) {
  const random = (i) => hash(100 + seed, i);
  const colors = {
    pine: ["#202d20", "#405334", "#89904f"],
    oak: ["#303722", "#62682c", "#a2a155"],
    jungle: ["#173b2c", "#346444", "#829643"],
    autumn: ["#512f1a", "#904423", "#dfa645"],
  }[type];
  let art =
    '<ellipse cx="4" cy="16" rx="14" ry="3" fill="#312718" opacity=".31" stroke="none"/><path d="M-3 17L0-9L2 15L5 18L0 16Z" fill="#514128" stroke="#35291b" stroke-width=".7"/>';
  if (type === "pine") {
    for (let i = 6; i >= 0; i--) {
      const w = 2 + i * 1.65 + random(i) * 2,
        top = i * 4 - 21;
      const pts = [];
      for (let j = -6; j <= 6; j++)
        pts.push([
          +((j * w) / 6).toFixed(1),
          +(top + 8 + random(i * 16 + j) * 4 - Math.abs(j) * 0.4).toFixed(1),
        ]);
      art +=
        '<path d="M0 ' +
        top +
        " L" +
        pts.join("L") +
        'Z" stroke="#212919" stroke-width=".6" fill="' +
        colors[0] +
        '"/><path d="M0 ' +
        top +
        " L" +
        pts.slice(0, 7).join("L") +
        'Z" stroke="none" fill="' +
        colors[1] +
        '"/><path d="M0 ' +
        top +
        " L" +
        pts[1] +
        "L" +
        pts[4] +
        'Z" fill="' +
        colors[2] +
        '" opacity=".65" stroke="none"/>';
    }
  } else {
    for (let i = 0; i < 24; i++) {
      const angle = i * 2.4,
        r = Math.sqrt(i / 24) * 12;
      const x = Math.round(Math.cos(angle) * r),
        y =
          Math.round(Math.sin(angle) * r * (type === "jungle" ? 0.76 : 1)) - 4;
      const size = 4 + Math.floor(random(i) * 4);
      art +=
        '<g transform="translate(' +
        x +
        " " +
        y +
        ") scale(" +
        size / 6 +
        ')" stroke-width=".5"><path d="M-6 1Q-8-3-4-4Q-2-9 2-5Q8-5 6 0Q8 4 3 5Q0 8-3 5Q-7 6-6 1" stroke="' +
        colors[0] +
        '" fill="' +
        colors[x + y > 2 ? 0 : 1] +
        '"/><path d="M-6 1Q-5-7 2-5L-1-3L-1-1L-4-2Z" stroke="none" fill="' +
        colors[2] +
        '" opacity="' +
        (0.35 + random(i + 44) * 0.55) +
        '"/></g>';
    }
  }
  return art;
}
