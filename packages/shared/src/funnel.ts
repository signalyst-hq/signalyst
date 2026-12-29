/**
 * Funnel math on step counts. Steps from different tools can't be joined per
 * person, so this is an aggregate funnel: each step's count for the period and
 * the share of the step before it.
 */
export interface FunnelStepCount {
  label: string;
  count: number;
  previous: number;
}

export interface FunnelRow extends FunnelStepCount {
  /** Share of the step before (null for the first step). */
  conversion: number | null;
  previousConversion: number | null;
  /** Share lost from the step before. */
  dropOff: number | null;
  /** Change in conversion vs the previous period, in percentage points. */
  change: number | null;
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

export function funnelRows(steps: FunnelStepCount[]): FunnelRow[] {
  return steps.map((s, i) => {
    const prev = steps[i - 1];
    const conversion = prev ? ratio(s.count, prev.count) : null;
    const previousConversion = prev ? ratio(s.previous, prev.previous) : null;
    return {
      ...s,
      conversion,
      previousConversion,
      dropOff: conversion == null ? null : Math.max(0, 1 - conversion),
      change:
        conversion != null && previousConversion != null
          ? Math.round((conversion - previousConversion) * 1000) / 10
          : null,
    };
  });
}

/** First to last step, now and before. */
export function overallConversion(rows: FunnelRow[]) {
  const first = rows[0];
  const last = rows.at(-1);
  if (!first || !last || rows.length < 2) return { now: null, before: null };
  return { now: ratio(last.count, first.count), before: ratio(last.previous, first.previous) };
}

/** Steps whose conversion fell by at least `minRelative` (30%) vs before, with volume. */
export function funnelDrops(rows: FunnelRow[], minRelative = 0.3, minCount = 5) {
  return rows.filter(
    (r) =>
      r.conversion != null &&
      r.previousConversion != null &&
      r.previousConversion > 0 &&
      r.previous >= minCount &&
      (r.previousConversion - r.conversion) / r.previousConversion >= minRelative,
  );
}
