import { describe, expect, it } from "vitest";
import { readReef, reefProblems, withoutScripts, type ReefCase } from "./reef.js";

const good: ReefCase = { slug: "a-page", title: "t", by: "someone", why: "w", steps: [{ click: "Go" }], expect: "Done", html: "<button>Go</button>" };

describe("the reef's cases", () => {
  it.each(readReef().map((c) => [c.slug, c] as const))("%s is well formed", (_slug, c) => {
    expect(reefProblems(c)).toEqual([]);
  });

  it("sets scripts aside before it looks for the expected text", () => {
    expect(withoutScripts("<p>a</p><SCRIPT type=x>Done</script ><p>b</p><script>never closed")).toBe("<p>a</p><p>b</p>");
    expect(reefProblems({ ...good, html: "<script>out.textContent = '>Done'</script\t><button>Go</button>" })).toEqual([]);
  });

  it("says what is wrong with a case", () => {
    expect(reefProblems(good)).toEqual([]);
    expect(reefProblems({ ...good, slug: "A Page" })).toHaveLength(1);
    expect(reefProblems({ ...good, by: "" })).toEqual(['case.json needs "by"']);
    expect(reefProblems({ ...good, steps: [] })).toHaveLength(1);
    expect(reefProblems({ ...good, html: '<img src="https://example.com/x.png">' })).toEqual(["page.html must not reach the network"]);
    expect(reefProblems({ ...good, html: "<script>fetch('/x')</script>" })).toEqual(["page.html must not reach the network"]);
    expect(reefProblems({ ...good, html: "<p>Done</p><button>Go</button>" })).toEqual(["the expected text must not be on the page before the steps run"]);
  });
});
