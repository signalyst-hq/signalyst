import { describe, expect, it } from "vitest";
import { detect, goalPace, lostPages } from "./anomaly";

const days = (vals: number[]) =>
  vals.map((value, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, value }));

describe("detect", () => {
  it("flags a sudden drop with when it started", () => {
    const a = detect(days([...Array(27).fill(100), 40, 35, 30]));
    expect(a?.direction).toBe("drop");
    expect(a?.change).toBeLessThan(-50);
    expect(a?.since).toBe("2026-11-28");
  });
  it("flags a spike", () => {
    expect(detect(days([...Array(27).fill(10), 30, 32, 40]))?.direction).toBe("spike");
  });
  it("ignores normal noise and tiny volumes", () => {
    expect(detect(days([...Array(27).fill(100), 95, 105, 90]))).toBeNull();
    expect(detect(days([...Array(27).fill(1), 0, 0, 0]))).toBeNull();
    expect(detect(days([100, 0]))).toBeNull();
  });
  it("level metrics compare with a week ago", () => {
    const a = detect(days([...Array(20).fill(1000), 1000, 990, 900, 800, 700, 650, 600, 600]), {
      kind: "level",
    });
    expect(a?.direction).toBe("drop");
  });
});

describe("lostPages and goalPace", () => {
  it("finds pages that stopped getting clicks", () => {
    expect(
      lostPages(
        [
          { label: "/pricing", value: 12 },
          { label: "/blog/a", value: 2 },
          { label: "/", value: 40 },
        ],
        [{ label: "/", value: 9 }],
      ),
    ).toEqual([{ page: "/pricing", before: 12 }]);
  });
  it("projects a goal at the current pace", () => {
    expect(goalPace(30, 10, 30, 100)).toEqual({ projected: 90, onTrack: false, pct: 90 });
  });
});
