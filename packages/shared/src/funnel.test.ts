import { describe, expect, it } from "vitest";
import { funnelDrops, funnelRows, overallConversion } from "./funnel";

const rows = funnelRows([
  { label: "Visit", count: 1000, previous: 800 },
  { label: "Signup", count: 50, previous: 80 },
  { label: "Paid", count: 10, previous: 8 },
]);

describe("funnel", () => {
  it("computes conversion, drop-off and change", () => {
    expect(rows[0]?.conversion).toBeNull();
    expect(rows[1]?.conversion).toBe(0.05);
    expect(rows[1]?.dropOff).toBeCloseTo(0.95);
    expect(rows[1]?.change).toBe(-5);
    expect(rows[2]?.conversion).toBe(0.2);
    expect(overallConversion(rows)).toEqual({ now: 0.01, before: 0.01 });
  });
  it("flags steps whose conversion fell", () => {
    expect(funnelDrops(rows).map((r) => r.label)).toEqual(["Signup"]);
  });
  it("handles empty steps", () => {
    const r = funnelRows([
      { label: "A", count: 0, previous: 0 },
      { label: "B", count: 0, previous: 0 },
    ]);
    expect(r[1]?.conversion).toBeNull();
    expect(funnelDrops(r)).toEqual([]);
  });
});
