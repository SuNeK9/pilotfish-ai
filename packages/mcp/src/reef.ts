// The reef: small pages that once beat a browser agent, or could (reef/README.md). Read here for the test that runs
// every case (reef.e2e.test.ts) and the scoreboard that counts what each page costs an agent (scripts/scoreboard.mjs).
// Development only: nothing in the published package imports it.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** One step, by the control's visible name. */
export type ReefStep = { click: string } | { type: string; text: string };

export interface ReefCase {
  slug: string;
  title: string;
  /** Who caught it: a GitHub login without the @. */
  by: string;
  /** What makes the page hard, in one sentence. */
  why: string;
  steps: ReefStep[];
  /** Text the page shows only once every step worked. */
  expect: string;
  html: string;
}

export const REEF_DIR = fileURLToPath(new URL("../../../reef/", import.meta.url));

/** The page without its scripts' text: what is on it before anything runs. Not a sanitizer. */
export function withoutScripts(html: string): string {
  const low = html.toLowerCase();
  let out = "", at = 0;
  for (;;) {
    const open = low.indexOf("<script", at);
    if (open < 0) return out + html.slice(at);
    out += html.slice(at, open);
    const close = low.indexOf("</script", open);
    const end = close < 0 ? -1 : low.indexOf(">", close);
    if (end < 0) return out;
    at = end + 1;
  }
}

/** A case's problems, in words a contributor can act on; empty when it is well formed. */
export function reefProblems(c: ReefCase): string[] {
  const out: string[] = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.slug)) out.push("the folder name must be lower-case words joined by hyphens");
  for (const k of ["title", "by", "why", "expect"] as const) if (typeof c[k] !== "string" || !c[k].trim()) out.push(`case.json needs "${k}"`);
  if (!Array.isArray(c.steps) || c.steps.length < 1 || c.steps.length > 8) out.push("steps must list 1 to 8 steps");
  else for (const s of c.steps) if (!("click" in s && typeof s.click === "string") && !("type" in s && typeof s.type === "string" && typeof s.text === "string")) out.push(`unknown step ${JSON.stringify(s)}`);
  // Self-contained: a case must give the same answer on every machine, with no network.
  if (/(?:src|href|action)\s*=\s*["']?\s*(?:https?:)?\/\/|\b(?:fetch|importScripts)\s*\(|\bimport\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/i.test(c.html)) out.push("page.html must not reach the network");
  if (c.html.length > 40_000) out.push("page.html must stay under 40,000 characters");
  if (typeof c.expect === "string" && c.expect && new RegExp(`>[^<]*${c.expect.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(withoutScripts(c.html))) out.push("the expected text must not be on the page before the steps run");
  return out;
}

export function readReef(dir = REEF_DIR): ReefCase[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => ({
      ...(JSON.parse(readFileSync(join(dir, d.name, "case.json"), "utf8")) as Omit<ReefCase, "slug" | "html">),
      slug: d.name,
      html: readFileSync(join(dir, d.name, "page.html"), "utf8"),
    }))
    .sort((a, b) => a.slug.localeCompare(b.slug));
}
