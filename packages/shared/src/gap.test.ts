import { describe, expect, it } from "vitest";
import { compare, gapText, trendOf } from "./gap";

describe("compare", () => {
  it("calls ahead, behind and even", () => {
    expect(compare(80, 60).verdict).toBe("ahead");
    expect(compare(60, 80).verdict).toBe("behind");
    expect(compare(100, 95).verdict).toBe("even");
    expect(compare(null, 5).verdict).toBe("unknown");
  });
  it("lower price is ahead", () => {
    expect(compare(29, 99, { higherIsBetter: false }).verdict).toBe("ahead");
    expect(compare(19, 9, { higherIsBetter: false }).verdict).toBe("behind");
  });
  it("writes the gap", () => {
    expect(gapText(compare(10, 40))).toBe("4.0×");
    expect(gapText(compare(62, 50), " pts")).toBe("+12 pts");
    expect(gapText(compare(null, 1))).toBe("no data");
    expect(gapText(compare(38, 84), " pts", { ratios: false })).toBe("−46 pts");
  });
});

describe("trendOf", () => {
  it("widening when the gap grows either way, closing when it shrinks", () => {
    expect(trendOf(-20, -10)).toBe("widening");
    expect(trendOf(-5, -15)).toBe("closing");
    expect(trendOf(15, 5)).toBe("widening");
    expect(trendOf(10, 10)).toBe("steady");
    expect(trendOf(null, 3)).toBeNull();
  });
});
