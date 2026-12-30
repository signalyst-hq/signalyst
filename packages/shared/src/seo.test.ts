import { describe, expect, it } from "vitest";
import { expectedCtr, seoOpportunities } from "./seo";

const row = (key: string, clicks: number, impressions: number, position: number) => ({
  key,
  clicks,
  impressions,
  ctr: impressions ? clicks / impressions : 0,
  position,
});

describe("seo opportunities", () => {
  it("finds low click-through, almost page 1 and losing clicks", () => {
    const out = seoOpportunities(
      {
        query: [
          row("meeting notes app", 2, 800, 4),
          row("ai notes", 3, 200, 12),
          row("old one", 2, 90, 5),
        ],
        page: [],
      },
      { query: [row("old one", 20, 300, 5), row("gone", 8, 100, 6)], page: [] },
    );
    const kinds = out.map((o) => `${o.kind}:${o.key}`);
    expect(kinds).toContain("ctr:meeting notes app");
    expect(kinds).toContain("striking:ai notes");
    expect(kinds).toContain("declining:old one");
    expect(kinds).toContain("declining:gone");
    expect(out.every((o) => o.action.length > 20)).toBe(true);
  });

  it("ignores small numbers and healthy rows", () => {
    expect(
      seoOpportunities(
        { query: [row("tiny", 0, 10, 3), row("fine", 60, 300, 2)], page: [] },
        { query: [], page: [] },
      ),
    ).toEqual([]);
    expect(expectedCtr(1)).toBeGreaterThan(expectedCtr(10));
  });
});
