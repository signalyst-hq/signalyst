import { describe, expect, it } from "vitest";
import { parsePage, parseRobots, robotsBlocksRoot } from "./scan";

describe("site scan", () => {
  it("reads robots.txt groups for AI bots", () => {
    const { groups, sitemaps } = parseRobots(
      "User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /\nSitemap: https://x.com/sitemap.xml",
    );
    expect(robotsBlocksRoot(groups, "GPTBot")).toBe(true);
    expect(robotsBlocksRoot(groups, "ClaudeBot")).toBe(false);
    expect(sitemaps).toEqual(["https://x.com/sitemap.xml"]);
  });

  it("parses the parts of a page that matter", () => {
    const p = parsePage(
      "https://x.com/",
      200,
      120,
      `<html lang="en"><head><title>X &amp; Y</title><meta name="description" content="Hi">
      <link rel="canonical" href="https://x.com/"><script type="application/ld+json">{"@type":"Organization"}</script>
      </head><body><h1>One</h1><img src="a.png"><p>${"word ".repeat(250)}</p></body></html>`,
    );
    expect(p.title).toBe("X & Y");
    expect(p.description).toBe("Hi");
    expect(p.h1).toBe(1);
    expect(p.schema).toEqual(["Organization"]);
    expect(p.imagesNoAlt).toBe(1);
    expect(p.words).toBeGreaterThan(250);
  });
});
