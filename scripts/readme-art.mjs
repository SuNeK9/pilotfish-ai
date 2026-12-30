#!/usr/bin/env node
// Draws the README's pictures into assets/readme/: node scripts/readme-art.mjs (or npm run readme:art).
// The reef's board is drawn from reef/*/case.json and reef/scoreboard.json, so `npm run reef:update` redraws it.
// Every picture is one SVG with no script, no outside font and no outside image: GitHub shows it as it is, and its
// movement stops for a person who asked their computer for less of it. Light, dark and phone versions come from one drawing.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TEXT = JSON.parse(readFileSync(join(root, "scripts/readme-art-text.json"), "utf8"));

const LIGHT = { bg: "#ffffff", card: "#f6f9fd", line: "#d9e2ec", ink: "#101820", muted: "#55616f", faint: "#66717f", accent: "#0071e3", soft: "#e3f0fd", ok: "#0f7a45", okSoft: "#def5e8", gold: "#8a5a00", goldFish: "#d99a1c", grey: "#8a93a0", dot: "#c9d6e4" };
const DARK = { bg: "#0d1117", card: "#0f1620", line: "#263241", ink: "#eaf1f9", muted: "#a5b2c1", faint: "#8996a6", accent: "#4da3ff", soft: "#10294a", ok: "#4fd391", okSoft: "#0d3024", gold: "#f0c25c", goldFish: "#f0c25c", grey: "#6d7787", dot: "#223042" };

const SANS = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,'Liberation Mono',monospace";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (n) => n.toLocaleString("en-US");

/** One line of text. */
const t = (x, y, s, { size = 15, w = 400, fill, mono = false, a = "start", ls = 0, cls = "" } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${w}" fill="${fill}" font-family="${mono ? MONO : SANS}"${a === "start" ? "" : ` text-anchor="${a}"`}${ls ? ` letter-spacing="${ls}"` : ""}${cls ? ` class="${cls}"` : ""}>${esc(s)}</text>`;
const lines = (x, y, list, o) => list.map((s, i) => t(x, y + i * (o.lh ?? (o.size ?? 15) * 1.42), s, o)).join("");
const box = (x, y, w, h, { r = 14, fill = "none", stroke = "none", sw = 1, dash = "", cls = "" } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ""}${cls ? ` class="${cls}"` : ""}/>`;

const BODY = "M7.5 16C7.5 12.9 12.1 11 17.7 11 22.3 11 25.9 12.9 27 16 25.9 19.1 22.3 21 17.7 21 12.1 21 7.5 19.1 7.5 16Z";
const TAIL = "M9.5 14.6 3 10.5C4.2 12.6 5.5 14.4 5.5 16 5.5 17.6 4.2 19.4 3 21.5L9.5 17.4Z";
/** The logo's fish, nose to the right, `w` wide, its middle at x, y. */
const fish = (x, y, w, fill, bands, cls = "") => {
  const k = w / 25;
  return `<g transform="translate(${x} ${y}) scale(${k}) translate(-15 -16)"><g class="${cls}"><g fill="${fill}"><path class="tail" d="${TAIL}"/><path d="${BODY}"/></g><g fill="${bands}"><rect x="12.2" y="11.7" width="1.6" height="8.6"/><rect x="16.2" y="11.05" width="1.6" height="9.9"/><rect x="20.2" y="11.3" width="1.6" height="9.4"/><circle cx="24" cy="15" r=".8"/></g></g></g>`;
};
/** Text drawn as outlines (scripts/readme-art-text.json, from Inter), `size` px tall. */
const words = (key, x, y, size, fill) => `<path fill="${fill}" transform="translate(${x} ${y}) scale(${size / 1000})" d="${TEXT[key].d}"/>`;

const MOVE = `@media (prefers-reduced-motion:no-preference){.swim{animation:swim 3.2s ease-in-out infinite}.tail{animation:tail .5s ease-in-out infinite alternate;transform-origin:9.5px 16px}.flow{animation:flow 1s linear infinite}.rise{animation:rise 7s linear infinite}.blink{animation:blink 1.6s steps(1) infinite}.pulse{animation:pulse 2.2s ease-in-out infinite}EXTRA}@keyframes swim{50%{transform:translateY(-1.1px)}}@keyframes tail{from{transform:scaleX(1)}to{transform:scaleX(.72)}}@keyframes flow{to{stroke-dashoffset:-16}}@keyframes rise{0%{transform:translateY(0);opacity:0}12%{opacity:.55}100%{transform:translateY(-420px);opacity:0}}@keyframes blink{50%{opacity:0}}@keyframes pulse{50%{opacity:.35}}`;
const svg = (w, h, title, desc, body, { extra = "", frames = "" } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-labelledby="t d"><title id="t">${esc(title)}</title><desc id="d">${esc(desc)}</desc><style>${MOVE.replace("EXTRA", extra)}${frames}</style>${body}</svg>\n`;

/* ---------- the banner: one deep-sea picture for light and dark pages ---------- */

function hero(phone) {
  const W = phone ? 480 : 1280, H = phone ? 520 : 470;
  const sea = `<defs><linearGradient id="sea" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#0b3a6e"/><stop offset=".55" stop-color="#072444"/><stop offset="1" stop-color="#041526"/></linearGradient><radialGradient id="sun" cx=".72" cy="-.1" r=".9"><stop offset="0" stop-color="#58b4ff" stop-opacity=".6"/><stop offset="1" stop-color="#58b4ff" stop-opacity="0"/></radialGradient><linearGradient id="ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe2ff" stop-opacity=".16"/><stop offset="1" stop-color="#bfe2ff" stop-opacity="0"/></linearGradient><clipPath id="c"><rect width="${W}" height="${H}" rx="22"/></clipPath></defs>`;
  const rays = [[.52, .1], [.68, .15], [.86, .09]].map(([x, w]) => `<path fill="url(#ray)" class="pulse" d="M${W * x} 0h${W * w}l${-W * .16} ${H}h${-W * w * 1.5}z"/>`).join("");
  const bubbles = Array.from({ length: phone ? 9 : 20 }, (_, i) => { const x = (i * 197 + 61) % W, r = 2 + (i * 7) % 5; return `<circle class="rise" style="animation-delay:-${((i * 1.37) % 7).toFixed(2)}s" cx="${x}" cy="${H + 10}" r="${r}" fill="none" stroke="#bfe2ff" stroke-width="1.2" opacity="0"/>`; }).join("");
  const mark = (x, y) => `<rect x="${x}" y="${y}" width="40" height="40" rx="10" fill="#fff"/>${fish(x + 20, y + 20, 29, "#0a2240", "#fff")}${words("name", x + 53, y + 30, 29, "#fff")}`;
  const stats = [["72%", "fewer tokens"], ["55%", "fewer tool calls"], ["$0", "no key, no account"]];
  let body = `${sea}<g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="url(#sea)"/><rect width="${W}" height="${H}" fill="url(#sun)"/>${rays}${bubbles}`;
  if (phone) {
    body += mark(28, 28) + words("line1", 27, 142, 56, "#fff") + words("line2", 27, 202, 56, "#fff") + words("line3", 27, 262, 56, "#6fc0ff");
    body += t(28, 308, "Open-source browser MCP and SDKs", { size: 19, fill: "#d3e6fa" });
    body += fish(350, 372, 120, "#6fc0ff", "#072444", "swim");
    stats.forEach(([b, s], i) => { body += t(28 + i * 146, 458, b, { size: 32, w: 750, fill: "#fff" }) + t(28 + i * 146, 484, s, { size: 14.5, fill: "#b4cfea" }); });
  } else {
    body += mark(56, 46) + words("line1", 54, 184, 74, "#fff") + words("line2", 54, 260, 74, "#fff") + words("line3", 54, 336, 74, "#6fc0ff");
    // the page the fish works on: refs, and what changed after a click
    const X = 716, Y = 62, PW = 508, row = (i) => Y + 86 + i * 50;
    body += box(X, Y, PW, 296, { r: 16, fill: "#04121f", stroke: "#8cc8ff55" }) + [0, 1, 2].map((i) => `<circle cx="${X + 22 + i * 17}" cy="${Y + 22}" r="5" fill="#33506f"/>`).join("") + t(X + 84, Y + 27, "shop.example/lamps", { size: 14, mono: true, fill: "#a9c4e0" }) + `<path stroke="#8cc8ff2e" d="M${X} ${Y + 44}h${PW}"/>`;
    [["[e3]", "Arc desk lamp", "$48"], ["[e4]", "Add to cart", "button"], ["[e5]", "Fold lamp", "$36"], ["[e7]", "Cart (0)", "link"]].forEach(([r, n, k], i) => {
      body += t(X + 92, row(i), r, { size: 17, w: 600, mono: true, fill: "#6fc0ff" }) + (i === 3 ? `<g class="was">${t(X + 148, row(i), n, { size: 17, mono: true, fill: "#eaf4ff" })}</g><g class="now">${t(X + 148, row(i), "Cart (1)", { size: 17, w: 700, mono: true, fill: "#57e39b" })}</g>` : t(X + 148, row(i), n, { size: 17, mono: true, fill: "#eaf4ff" })) + t(X + PW - 26, row(i), k, { size: 14, mono: true, a: "end", fill: "#7f9dbd" });
    });
    body += `<rect class="hit" x="${X + 84}" y="${row(1) - 24}" width="${PW - 104}" height="36" rx="9" fill="none" stroke="#6fc0ff" stroke-width="2"/>`;
    body += `<g class="now">${t(X + 26, Y + 276, "~ only what changed: Cart (0) → Cart (1)", { size: 15, mono: true, fill: "#57e39b" })}</g>`;
    body += `<g class="dart">${fish(X + 46, row(0) - 6, 62, "#6fc0ff", "#04121f", "swim")}</g>`;
    body += `<path stroke="#8cc8ff2e" d="M56 384h1168"/>`;
    stats.forEach(([b, s], i) => { const x = 56 + i * 262; body += t(x, 432, b, { size: 34, w: 750, fill: "#fff" }) + t(x + (b.length > 2 ? 78 : 52), 431, s, { size: 17, fill: "#b4cfea" }); });
    body += t(1224, 431, "against Playwright MCP, 100 web tasks", { size: 15, a: "end", fill: "#8fb0d0" });
  }
  return svg(W, H, "pilotfish: a browser for your agent, in half the steps", "A pilot fish swims to a button on a page, presses it, and reports only what changed. 72% fewer tokens and 55% fewer tool calls than Playwright MCP on 100 web tasks. No key and no account.", `${body}</g>`, {
    extra: ".dart{animation:dart 6s ease-in-out infinite}.hit{animation:hit 6s linear infinite}.was{animation:was 6s linear infinite}.now{animation:now 6s linear infinite}",
    frames: ".was{opacity:0}@keyframes dart{0%,14%{transform:translate(0,0)}30%,66%{transform:translate(0,50px)}84%,94%{transform:translate(0,150px)}100%{transform:translate(0,0)}}@keyframes hit{0%,29%{opacity:0}33%{opacity:1}52%,100%{opacity:0}}@keyframes was{0%,37%{opacity:1}40%,97%{opacity:0}100%{opacity:1}}@keyframes now{0%,37%{opacity:0}40%,97%{opacity:1}100%{opacity:0}}",
  });
}

/* ---------- which one do I need ---------- */

const PATHS = [
  { q: ["Your agent's model,", "step by step"], name: "Open MCP", how: "claude mcp add pilotfish", home: true },
  { q: ["Your own code,", "step by step"], name: "Open SDKs", how: "LocalBrowser.start()", home: true },
  { q: ["pilotfish,", "the whole task"], name: "Managed MCP or API", how: "“Get last month's invoices”", home: false },
  { q: ["Your own", "browser agent"], name: "Cloud browsers", how: "connectOverCDP(connectUrl)", home: false },
];
function paths(c, phone) {
  const W = phone ? 480 : 1000, H = phone ? 760 : 430;
  let b = box(.5, .5, W - 1, H - 1, { r: 18, fill: c.card, stroke: c.line });
  if (phone) {
    b += t(W / 2, 46, "Who drives the browser?", { size: 23, w: 700, a: "middle", fill: c.ink });
    PATHS.forEach((p, i) => {
      const y = 78 + i * 166 + (i > 1 ? 6 : 0), col = p.home ? c.accent : c.gold;
      b += box(24, y, W - 48, 150, { fill: c.bg, stroke: c.line }) + `<rect x="24" y="${y + 18}" width="4" height="114" rx="2" fill="${col}"/>`;
      b += t(46, y + 36, p.q.join(" "), { size: 17.5, fill: c.muted }) + t(46, y + 72, p.name, { size: 24, w: 700, fill: c.ink }) + t(46, y + 101, p.how, { size: 15.5, mono: true, fill: c.muted }) + t(46, y + 130, p.home ? "On your computer · free" : "In pilotfish's cloud · pay as you go", { size: 15.5, w: 600, fill: col });
    });
  } else {
    const cw = 218, gap = 16, x0 = 40, mid = (i) => x0 + i * (cw + gap) + cw / 2;
    b += box(W / 2 - 170, 26, 340, 52, { r: 26, fill: c.soft }) + fish(W / 2 - 138, 52, 34, c.accent, c.soft, "swim") + t(W / 2 + 16, 59, "Who drives the browser?", { size: 20, w: 700, a: "middle", fill: c.ink });
    PATHS.forEach((p, i) => {
      const x = x0 + i * (cw + gap), m = mid(i), col = p.home ? c.accent : c.gold;
      b += `<path class="flow" d="M${W / 2} 78V94Q${W / 2} 104 ${W / 2 + (m > W / 2 ? 10 : -10)} 104H${m + (m > W / 2 ? -10 : 10)}Q${m} 104 ${m} 114V130" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="5 11" stroke-linecap="round"/>`;
      b += lines(m, 154, p.q, { size: 16.5, w: 500, a: "middle", fill: c.muted, lh: 22 });
      b += box(x, 196, cw, 132, { fill: c.bg, stroke: c.line }) + `<rect x="${x + 22}" y="196" width="${cw - 44}" height="4" rx="2" fill="${col}"/>`;
      b += t(m, 246, p.name, { size: i === 2 ? 19.5 : 22, w: 700, a: "middle", fill: c.ink });
      b += box(x + 10, 272, cw - 20, 32, { r: 8, fill: c.card }) + t(m, 292.5, p.how, { size: 11.6, mono: true, a: "middle", fill: c.muted });
    });
    [[0, "On your computer · free, MIT", c.accent], [2, "In pilotfish's cloud · pay as you go", c.gold]].forEach(([i, s, col]) => {
      const x = x0 + i * (cw + gap), w = cw * 2 + gap;
      b += `<path d="M${x} 352v12h${w}v-12" fill="none" stroke="${col}" stroke-width="2"/>` + t(x + w / 2, 396, s, { size: 18, w: 650, a: "middle", fill: col });
    });
  }
  return svg(W, H, "Which pilotfish do I need?", "Who drives the browser? Your agent's model, step by step: the open MCP. Your own code: the open SDKs. Both run on your computer, free. pilotfish does the whole task: the managed MCP or the API. Your own browser agent: cloud browsers. Both run in pilotfish's cloud, pay as you go.", b);
}

/* ---------- one step ---------- */

const LOOP = [
  { k: "LOOK", s: ["The screen in view,", "as a short outline"], code: ["[e4]<button>Add to cart", "[e7]<a>Cart (0)"] },
  { k: "ACT", s: ["Click e4. Refused if", "it is covered or gone"], code: ["browser_click", '{ "ref": "e4" }'] },
  { k: "PROVE", s: ["Only what changed", "comes back"], code: ["~ [e7]<a>Cart (1)", "+ Added to cart"] },
];
function loop(c, phone) {
  const W = phone ? 480 : 1000, H = phone ? 690 : 330;
  let b = box(.5, .5, W - 1, H - 1, { r: 18, fill: c.card, stroke: c.line });
  LOOP.forEach((s, i) => {
    const w = phone ? W - 48 : 276, x = phone ? 24 : 36 + i * 326, y = phone ? 24 + i * 194 : 30, h = phone ? 166 : 208;
    const good = i === 2;
    b += box(x, y, w, h, { fill: c.bg, stroke: c.line }) + `<circle cx="${x + 32}" cy="${y + 34}" r="15" fill="${good ? c.okSoft : c.soft}"/>` + t(x + 32, y + 40, i + 1, { size: 16, w: 750, a: "middle", fill: good ? c.ok : c.accent }) + t(x + 58, y + 41, s.k, { size: 20, w: 750, ls: 1.4, fill: c.ink });
    b += phone ? t(x + 22, y + 76, s.s.join(" "), { size: 16.5, fill: c.muted }) : lines(x + 22, y + 78, s.s, { size: 16.5, fill: c.muted, lh: 23 });
    const cy = phone ? y + 92 : y + 120;
    b += box(x + 14, cy, w - 28, phone ? 60 : 72, { r: 9, fill: c.card, stroke: c.line });
    s.code.forEach((l, j) => { b += t(x + 27, cy + (phone ? 25 : 29) + j * 24, l, { size: 14.5, mono: true, w: good ? 600 : 400, fill: good ? c.ok : c.ink }); });
    if (i < 2) b += phone ? `<path class="flow" d="M${W / 2} ${y + h + 4}v20" stroke="${c.accent}" stroke-width="2.5" stroke-dasharray="4 12" stroke-linecap="round"/>` : `<path class="flow" d="M${x + w + 6} ${y + h / 2}h38" stroke="${c.accent}" stroke-width="2.5" stroke-dasharray="4 12" stroke-linecap="round"/><path d="M${x + w + 40} ${y + h / 2 - 5}l6 5-6 5" fill="none" stroke="${c.accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  });
  if (phone) b += lines(W / 2, 632, ["Next step: the page is not sent again.", "Sign-ins, codes and payments come to you."], { size: 16, w: 550, a: "middle", fill: c.muted, lh: 27 });
  else b += `<path class="flow" d="M826 244V262Q826 274 814 274H186Q174 274 174 262V250" fill="none" stroke="${c.accent}" stroke-width="2.5" stroke-dasharray="4 12" stroke-linecap="round"/><path d="M169 254l5-6 5 6" fill="none" stroke="${c.accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` + t(W / 2, 306, "Next step. The page is not sent again; sign-ins, codes and payments come to you.", { size: 16, w: 550, a: "middle", fill: c.muted });
  return svg(W, H, "How one step works", "Look: the screen in view as a short outline with refs. Act: click a ref, refused if the element is covered or gone. Prove: only what changed comes back. Then the next step, without sending the page again. Sign-ins, codes and payments come to the person.", b);
}

/* ---------- the race: measured medians, benchmarks/webvoyager-100 ---------- */

const RACE = [
  { k: "Tokens read", us: 24.1, them: 85.5, f: (n) => `${n}k`, win: "72% fewer" },
  { k: "Tool calls", us: 4.5, them: 10, f: String, win: "55% fewer" },
  { k: "Seconds", us: 95, them: 107, f: (n) => `${n} s`, win: "11% faster" },
  { k: "Right answers", us: 66, them: 63, f: (n) => `${n} of 100`, win: "3 more", max: 100 },
];
function race(c, phone) {
  const W = phone ? 480 : 1000, rh = phone ? 112 : 76, top = phone ? 96 : 84, H = top + RACE.length * rh + (phone ? 12 : 10);
  const x0 = phone ? 28 : 184, full = phone ? 300 : 560;
  let b = box(.5, .5, W - 1, H - 1, { r: 18, fill: c.card, stroke: c.line });
  const key = (x, y, col, s) => box(x, y - 11, 13, 13, { r: 3.5, fill: col }) + t(x + 21, y, s, { size: 16, w: 600, fill: c.ink });
  b += key(28, 44, c.accent, "pilotfish") + key(134, 44, c.grey, "Playwright MCP") + (phone ? t(28, 74, "Median of 100 web tasks, same model", { size: 14.5, fill: c.muted }) : t(W - 28, 44, "Median a task, 100 web tasks, same model, same pages", { size: 15, a: "end", fill: c.muted }));
  RACE.forEach((r, i) => {
    const y = top + i * rh, max = r.max ?? Math.max(r.us, r.them), by = phone ? y + 34 : y + 12, wu = (r.us / max) * full, wt = (r.them / max) * full;
    b += `<path d="M28 ${y - 4}H${W - 28}" stroke="${c.line}"/>`;
    b += phone ? t(28, y + 21, r.k, { size: 17, w: 650, fill: c.ink }) + t(W - 28, y + 21, r.win, { size: 17, w: 700, a: "end", fill: c.accent }) : t(28, y + 38, r.k, { size: 17, w: 650, fill: c.ink }) + t(W - 28, y + 38, r.win, { size: 20, w: 750, a: "end", fill: c.accent });
    b += `<path class="bar" style="transform-origin:${x0}px 0" d="M${x0} ${by}h${wu - 4}q4 0 4 4v12q0 4-4 4h${-(wu - 4)}z" fill="${c.accent}"/><path class="bar" style="transform-origin:${x0}px 0" d="M${x0} ${by + 24}h${wt - 4}q4 0 4 4v12q0 4-4 4h${-(wt - 4)}z" fill="${c.grey}"/>`;
    b += t(x0 + wu + 10, by + 15.5, r.f(r.us), { size: 15.5, w: 700, fill: c.ink }) + t(x0 + wt + 10, by + 39.5, r.f(r.them), { size: 15.5, w: 500, fill: c.muted });
  });
  return svg(W, H, "pilotfish against Playwright MCP", `Medians on 100 web tasks with the same model. ${RACE.map((r) => `${r.k}: ${r.f(r.us)} against ${r.f(r.them)}`).join(". ")}.`, b, { extra: ".bar{animation:grow 1.1s cubic-bezier(.2,.8,.2,1) both}", frames: "@keyframes grow{from{transform:scaleX(0)}}" });
}

/* ---------- the reef: one tile a page, and the empty one ---------- */

export function levels() {
  const costs = JSON.parse(readFileSync(join(root, "reef/scoreboard.json"), "utf8"));
  return readdirSync(join(root, "reef")).filter((d) => existsSync(join(root, "reef", d, "case.json")) && costs[d]).sort()
    .map((slug) => ({ slug, ...JSON.parse(readFileSync(join(root, "reef", slug, "case.json"), "utf8")), ...costs[slug] }));
}
/** `s` on lines of at most `n` letters, `max` of them. */
export function wrap(s, n, max = 2) {
  const out = [""];
  for (const w of s.split(" ")) { const l = out[out.length - 1]; if (l && `${l} ${w}`.length > n) out.push(w); else out[out.length - 1] = l ? `${l} ${w}` : w; }
  return out.length <= max ? out : [...out.slice(0, max - 1), `${out[max - 1].slice(0, n - 1)}…`];
}
function reef(c, phone) {
  const all = levels(), cols = phone ? 2 : 4, W = phone ? 480 : 1000, pad = phone ? 18 : 28, gap = phone ? 12 : 16;
  const tw = (W - pad * 2 - gap * (cols - 1)) / cols, th = phone ? 162 : 152, top = phone ? 92 : 76;
  const tiles = [...all, null], rows = Math.ceil(tiles.length / cols), H = top + rows * (th + gap) + pad - gap;
  const tokens = Math.round(all.reduce((n, l) => n + l.chars, 0) / 4);
  let b = box(.5, .5, W - 1, H - 1, { r: 18, fill: c.card, stroke: c.line });
  b += t(pad, 46, "THE REEF", { size: 21, w: 800, ls: 2, fill: c.ink });
  b += phone ? t(pad, 73, `${all.length} levels cleared, about ${num(tokens)} tokens in all`, { size: 15.5, fill: c.muted }) : t(W - pad, 46, `${all.length} of ${all.length} levels cleared · about ${num(tokens)} tokens for all of them · no model`, { size: 16, a: "end", fill: c.muted });
  tiles.forEach((l, i) => {
    const x = pad + (i % cols) * (tw + gap), y = top + Math.floor(i / cols) * (th + gap), n = String(i + 1).padStart(2, "0");
    if (!l) {
      const wide = W - pad - x; // the empty level takes the rest of its row
      b += box(x, y, wide, th, { stroke: c.accent, sw: 2, dash: "7 7", cls: "pulse" }) + (wide > tw + 1 ? fish(x + wide - (phone ? 96 : 124), y + th / 2, phone ? 104 : 150, c.accent, c.card, "swim") : "") + t(x + 18, y + 32, `LEVEL ${n}`, { size: 14, w: 700, mono: true, fill: c.accent }) + t(x + 18, y + 68, "Yours?", { size: 23, w: 750, fill: c.ink }) + lines(x + 18, y + 94, ["Send a page that", "beats pilotfish."], { size: 15, fill: c.muted, lh: 21 });
      return;
    }
    b += box(x, y, tw, th, { fill: c.bg, stroke: c.line }) + t(x + 18, y + 32, `LEVEL ${n}`, { size: 14, w: 700, mono: true, fill: c.faint });
    b += `<circle cx="${x + tw - 26}" cy="${y + 27}" r="11" fill="${c.okSoft}"/><path d="M${x + tw - 31} ${y + 27}l3.6 3.8 6.6-7.4" fill="none" stroke="${c.ok}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`;
    b += lines(x + 18, y + 62, wrap(l.title, phone ? 21 : 23, 3), { size: 16.5, w: 650, fill: c.ink, lh: 22 });
    b += t(x + 18, y + th - 20, `${l.calls} calls · ${num(Math.round(l.chars / 4))} tokens`, { size: 14, mono: true, fill: c.muted });
  });
  return svg(W, H, "The reef", `${all.length} test pages, all cleared: ${all.map((l) => l.title).join("; ")}. The next level is yours.`, b);
}

/* ---------- ranks ---------- */

const RANKS = [
  { n: "Remora", s: ["Your first merged", "pull request"], f: 40 },
  { n: "Reef scout", s: ["A page of yours", "in the reef"], f: 54 },
  { n: "Navigator", s: ["You fixed what a", "reef page caught"], f: 70 },
  { n: "Pilot", s: ["Three catches or fixes,", "or a cheaper page"], f: 90 },
];
function ranks(c, phone) {
  const W = phone ? 480 : 1000, cols = phone ? 2 : 4, H = phone ? 404 : 212, cw = (W - 40) / cols, ch = phone ? 186 : 186;
  let b = box(.5, .5, W - 1, H - 1, { r: 18, fill: c.card, stroke: c.line });
  RANKS.forEach((r, i) => {
    const x = 20 + (i % cols) * cw + cw / 2, y = 20 + Math.floor(i / cols) * ch, top = i === 3;
    b += fish(x, y + 48, r.f, top ? c.goldFish : c.accent, c.card, "swim") + t(x, y + 116, r.n, { size: 20, w: 750, a: "middle", fill: top ? c.gold : c.ink }) + lines(x, y + 142, r.s, { size: 15, a: "middle", fill: c.muted, lh: 20 });
    if (!phone && i < 3) b += `<path class="flow" d="M${x + cw / 2 - 18} ${y + 48}h36" stroke="${c.dot}" stroke-width="3" stroke-dasharray="1 15" stroke-linecap="round"/>`;
  });
  return svg(W, H, "Ranks for contributors", RANKS.map((r) => `${r.n}: ${r.s.join(" ")}`).join(". "), b);
}

/** Every picture, by file name. */
export function pictures() {
  const out = { "hero.svg": hero(false), "hero-phone.svg": hero(true) };
  for (const [name, draw] of Object.entries({ paths, loop, race, reef, ranks }))
    for (const [mode, c] of [["light", LIGHT], ["dark", DARK]]) for (const phone of [false, true]) out[`${name}-${mode}${phone ? "-phone" : ""}.svg`] = draw(c, phone);
  return out;
}

/** The pictures on disk that are not what this script draws now (line ends aside: git may change those). */
export function stale() {
  return Object.entries(pictures()).filter(([name, body]) => {
    const file = join(root, "assets/readme", name);
    return !existsSync(file) || readFileSync(file, "utf8").replace(/\r\n/g, "\n") !== body;
  }).map(([name]) => name);
}

export function draw() {
  const dir = join(root, "assets/readme");
  mkdirSync(dir, { recursive: true });
  const all = pictures();
  for (const [name, body] of Object.entries(all)) writeFileSync(join(dir, name), body);
  return Object.keys(all).length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) console.log(`Drew ${draw()} pictures in assets/readme/`);
