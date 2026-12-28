// Static demo. Each browser stores its own world and never contacts a game server.
const storageKey =
  "sultan-chronicles-demo:" + new URL(".", location.href).pathname;
export const BUILD_VERSION = null;
export const shareUrl = () => new URL(".", location.href).href;

export async function api(options) {
  const records = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (!options) return Response.json(records);

  const data = JSON.parse(options.body);
  const id = data.id ?? data.landingKey ?? crypto.randomUUID();
  const previous = records.find((entry) => entry.id === id);
  if (
    previous?.version !== data.version ||
    (!previous && options.method === "DELETE")
  ) {
    return Response.json(
      { error: "Record changed. Refresh the demo." },
      { status: 409 },
    );
  }
  const remaining = records.filter((entry) => entry.id !== id);
  const {
    realm,
    type,
    name,
    author,
    culture,
    lore,
    points,
    style,
    meta,
    curved,
  } = data;
  const saved = {
    realm,
    type,
    name,
    author,
    culture,
    lore,
    points,
    style,
    meta,
    curved,
    id,
    version: (previous?.version ?? 0) + 1,
    updated: new Date().toISOString(),
  };
  const deleting = options.method === "DELETE";
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify(deleting ? remaining : [saved, ...remaining]),
    );
  } catch {
    return Response.json(
      { error: "Browser storage is full or unavailable." },
      { status: 507 },
    );
  }
  return Response.json(deleting ? previous : saved);
}
