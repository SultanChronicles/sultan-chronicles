// Shared by asynchronous commands and the active editor. Revision invalidates stale refreshes.
export const state = {
  entries: [],
  realm: 0,
  draft: null,
  pendingLayers: [],
  busy: false,
  revision: 0,
};
