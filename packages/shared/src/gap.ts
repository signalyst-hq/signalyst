/**
 * Head-to-head gap logic: who is ahead on one dimension, by how much, and
 * whether the gap is widening or closing. Pure, so it's easy to test.
 */
export type Verdict = "ahead" | "behind" | "even" | "unknown";
export type Trend = "widening" | "closing" | "steady" | null;

export interface GapRow {
  id: string;
  label: string;
  you: string;
  them: string;
  verdict: Verdict;
  /** "12 points", "$4/mo cheaper", "3× more posts". */
  gap: string;
  trend: Trend;
  note?: string;
}

/**
 * `higherIsBetter` false for things like price. `tolerance` is the share of the
 * larger value under which two numbers count as even (default 10%).
 */
export function compare(
  you: number | null | undefined,
  them: number | null | undefined,
  { higherIsBetter = true, tolerance = 0.1 }: { higherIsBetter?: boolean; tolerance?: number } = {},
): { verdict: Verdict; ratio: number | null; diff: number | null } {
  if (you == null || them == null || !Number.isFinite(you) || !Number.isFinite(them))
    return { verdict: "unknown", ratio: null, diff: null };
  const diff = you - them;
  const big = Math.max(Math.abs(you), Math.abs(them));
  if (big === 0 || Math.abs(diff) <= big * tolerance) return { verdict: "even", ratio: 1, diff };
  const better = higherIsBetter ? diff > 0 : diff < 0;
  const lo = Math.min(Math.abs(you), Math.abs(them));
  return { verdict: better ? "ahead" : "behind", ratio: lo ? big / lo : null, diff };
}

/** Gap trend from the you-minus-them difference now and some days ago. */
export function trendOf(
  gapNow: number | null,
  gapBefore: number | null,
  higherIsBetter = true,
): Trend {
  if (gapNow == null || gapBefore == null) return null;
  const now = higherIsBetter ? gapNow : -gapNow;
  const before = higherIsBetter ? gapBefore : -gapBefore;
  if (Math.abs(now - before) < Math.max(1, Math.abs(before) * 0.05)) return "steady";
  // Behind and falling further behind, or ahead and pulling away: widening.
  return Math.abs(now) > Math.abs(before) ? "widening" : "closing";
}

/** "3× more", "+12", "40% fewer" style gap text. */
export function gapText(
  c: { ratio: number | null; diff: number | null },
  unit = "",
  { ratios = true }: { ratios?: boolean } = {},
): string {
  if (c.diff == null) return "no data";
  if (c.diff === 0) return "same";
  if (ratios && c.ratio && c.ratio >= 2) return `${c.ratio.toFixed(c.ratio >= 10 ? 0 : 1)}×`;
  const n = Math.abs(c.diff);
  return `${c.diff > 0 ? "+" : "−"}${Number.isInteger(n) ? n : n.toFixed(1)}${unit}`;
}
