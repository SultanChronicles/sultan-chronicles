export const BASE_REALMS = [
  "Ronk",
  "Gonk",
  "Hildegar",
  "Konk",
  "Bing Bonk",
  "Tonk",
  "Ponk",
  "anti slop",
].map((n) => "Sultan of " + n);

export const MAX_REALM = 99;

export const CREST_COLORS = [
  "933f36",
  "326e71",
  "654777",
  "a15c31",
  "47608b",
  "4c703a",
  "85435a",
  "42545e",
  "7d5a2b",
  "2f6f5e",
  "6e3a6e",
  "a84432",
  "365985",
  "5c6e2e",
  "8a3b48",
  "4b4f58",
];

export const REGION_COLORS = [
  "#962a23",
  "#176a76",
  "#724690",
  "#ad591c",
  "#3459a2",
  "#427136",
  "#93385e",
  "#435566",
  "#9c6b1f",
  "#1b7f66",
  "#7f3f7f",
  "#b8432e",
  "#2f63a8",
  "#5a7e24",
  "#a3374d",
  "#4f5966",
];

export const EMBLEMS = [
  ..."☾✦⚜♜☀♞✥♛⚔❖❂⚑⚓✺✧♚",
];

export function isCustomRealm(id) {
  return Number.isInteger(id) && id >= BASE_REALMS.length && id <= MAX_REALM;
}

export function validRealmMeta(meta) {
  return (
    !!meta &&
    typeof meta === "object" &&
    !Array.isArray(meta) &&
    typeof meta.title === "string" &&
    meta.title.trim().length > 0 &&
    meta.title.length <= 80 &&
    Number.isInteger(meta.color) &&
    meta.color >= 0 &&
    meta.color < CREST_COLORS.length &&
    Number.isInteger(meta.emblem) &&
    meta.emblem >= 0 &&
    meta.emblem < EMBLEMS.length &&
    Number.isInteger(meta.size) &&
    meta.size >= 10 &&
    meta.size <= 72 &&
    Number.isInteger(meta.angle) &&
    meta.angle >= -90 &&
    meta.angle <= 90
  );
}

export function findRealmEntry(id, entries = []) {
  return entries.find((e) => e.type === "realm" && e.realm === id);
}

export function realmName(id, entries = []) {
  if (id >= 0 && id < BASE_REALMS.length) return BASE_REALMS[id];
  const entry = findRealmEntry(id, entries);
  return entry?.meta?.title || entry?.name || "Kingdom " + id;
}

export function realmColorIndex(id, entries = []) {
  if (id >= 0 && id < BASE_REALMS.length) return id;
  const entry = findRealmEntry(id, entries);
  return entry?.meta?.color ?? id % CREST_COLORS.length;
}

export function realmEmblemIndex(id, entries = []) {
  if (id >= 0 && id < BASE_REALMS.length) return id;
  const entry = findRealmEntry(id, entries);
  return entry?.meta?.emblem ?? id % EMBLEMS.length;
}

export function allRealmIds(entries = []) {
  const custom = new Set();
  for (const e of entries) {
    if (e.type === "realm" && isCustomRealm(e.realm)) custom.add(e.realm);
  }
  return [
    ...BASE_REALMS.map((_, i) => i),
    ...[...custom].sort((a, b) => a - b),
  ];
}

export function nextRealmId(entries = []) {
  const used = new Set(
    entries.filter((e) => e.type === "realm").map((e) => e.realm),
  );
  for (let i = BASE_REALMS.length; i <= MAX_REALM; i++) {
    if (!used.has(i)) return i;
  }
  return null;
}
