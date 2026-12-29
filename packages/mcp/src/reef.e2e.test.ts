// Break the fish: every page in reef/ is driven through the MCP server's own tools, as an agent would, in a real
// Chrome. A case passes when its steps leave the page showing the text it expects.
// PILOTFISH_SCOREBOARD=<file> also writes what each case cost, for scripts/scoreboard.mjs.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { writeFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readReef } from "./reef.js";
import { createMcpServer, type PilotfishMcp } from "./server.js";

const cases = readReef();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

describe.skipIf(process.env.PILOTFISH_E2E !== "1")("the reef", () => {
  let site: Server;
  let origin: string;
  let pf: PilotfishMcp;
  let client: Client;
  const costs: Record<string, { calls: number; chars: number }> = {};

  beforeAll(async () => {
    site = createServer((req, res) => {
      const c = cases.find((x) => req.url === `/${x.slug}`);
      res.writeHead(c ? 200 : 404, { "content-type": "text/html; charset=utf-8" });
      res.end(c?.html ?? "");
    });
    await new Promise<void>((r) => site.listen(0, "127.0.0.1", () => r()));
    origin = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
    pf = createMcpServer({ config: { headless: true, allowedHosts: ["127.0.0.1"], allowPrivateNetwork: true, secrets: {}, interventionTimeoutMs: 10_000, allowScreenshots: false } });
    client = new Client({ name: "reef", version: "1.0.0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([pf.server.connect(a), client.connect(b)]);
  }, 60_000);

  afterAll(async () => {
    await client?.close();
    await pf?.close();
    site?.close();
    if (process.env.PILOTFISH_SCOREBOARD) writeFileSync(process.env.PILOTFISH_SCOREBOARD, JSON.stringify(costs, null, 2));
  });

  it.each(cases.map((c) => [c.slug, c] as const))("%s", async (slug, c) => {
    const cost = (costs[slug] = { calls: 0, chars: 0 });
    const call = async (name: string, args: Record<string, unknown>) => {
      const r = (await client.callTool({ name, arguments: args })) as CallToolResult;
      const text = r.content.map((x) => (x.type === "text" ? x.text : "")).join("\n");
      cost.calls++;
      // The port differs on every run, and the count must not.
      cost.chars += text.replaceAll(origin, "http://reef").length;
      expect(r.isError, text).toBeFalsy();
      return text;
    };
    await call("browser_navigate", { url: `${origin}/${slug}` });
    for (const s of c.steps) {
      const name = "click" in s ? s.click : s.type;
      const found = await call("browser_find", { query: name });
      const line = found.split("\n").find((l) => /\[e\d+\]/.test(l) && new RegExp(`(^|[^\\w])${escape(name)}([^\\w]|$)`).test(l) && ("click" in s || /<(input|textarea)/.test(l)));
      const ref = line && /\[(e\d+)\]/.exec(line)?.[1];
      expect(ref, `no control named "${name}" in:\n${found}`).toBeTruthy();
      if ("click" in s) await call("browser_click", { ref });
      else await call("browser_type", { ref, text: s.text });
    }
    // The page itself is the judge, frames included; this read is the test's, so it is not part of the cost.
    const { calls, chars } = cost;
    await expect.poll(async () => call("browser_get_text", {}), { timeout: 5_000 }).toContain(c.expect);
    Object.assign(cost, { calls, chars });
  });
});
