#!/usr/bin/env node
// The browser tests, on any system:
//   node scripts/e2e.mjs                 every browser test
//   node scripts/e2e.mjs reef [--update] the reef (reef/README.md) and the token scoreboard; --update accepts new costs

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const reef = args[0] === "reef";
const tmp = mkdtempSync(join(tmpdir(), "pilotfish-reef-"));
const costs = join(tmp, "costs.json");
const run = (file, a, env = {}) => spawnSync(process.execPath, [file, ...a], { cwd: root, stdio: "inherit", env: { ...process.env, ...env } }).status ?? 1;
const env = { PILOTFISH_E2E: "1", ...(reef ? { PILOTFISH_ADBLOCK_OFFLINE: "1", PILOTFISH_SCOREBOARD: costs } : {}) };
let code = run(join(root, "node_modules/vitest/vitest.mjs"), ["run", ...(reef ? ["packages/mcp/src/reef"] : args), "--testTimeout", "120000"], env);
if (reef && code === 0) code = run(join(root, "scripts/scoreboard.mjs"), [costs, ...args.slice(1)]);
rmSync(tmp, { recursive: true, force: true });
process.exit(code);
