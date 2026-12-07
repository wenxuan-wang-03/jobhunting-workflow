// Node wrapper: re-exports the browser-safe shared model and the
// Node-only CSV store, so existing Node imports keep working.
// The browser must import shared-model.js directly, never this file:
// this file (through csv-store.js) imports node:fs, which a browser
// cannot load.
export * from "./shared-model.js";
export * from "./csv-store.js";
