// @pilotfish/browser/internal — INTERNAL: what packages built on the core reach into, beyond its index.
// Not a public API: no stability promise, any release may change or drop a name. Use the package's index.
export { LAUNCH_FLAGS, acceptLanguage, launchLanguages, switchOf, wireText } from "./launcher.js";
export { seedProfile } from "./profile-prefs.js";
