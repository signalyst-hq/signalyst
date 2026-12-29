/**
 * Sudden drops and spikes in a daily series, against its own recent baseline.
 * Flow metrics (visits, revenue) compare the last few days' average with the
 * median of the 4 weeks before; level metrics (MRR, position) compare the
 * latest value with a week earlier. Pure, so it's free and testable.
 */
export interface Point {
  date: string;
  value: number;
}

export interface Anomaly {
  direction: "drop" | "spike";
  baseline: number;
  recent: number;
  /** Signed percent change vs baseline. */
  change: number;
  /** First day of the run of days past the threshold. */
  since: string;
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
};

export function detect(
  series: Point[],
  {
    kind = "flow",
    threshold = 0.3,
    minBaseline = 5,
    recentDays = 3,
  }: {
    kind?: "flow" | "level";
    threshold?: number;
    minBaseline?: number;
    recentDays?: number;
  } = {},
): Anomaly | null {
  const s = [...series].sort((a, b) => a.date.localeCompare(b.date));
  if (s.length < (kind === "flow" ? 14 : 8)) return null;
  let baseline: number;
  let recent: number;
  let window: Point[];
  if (kind === "flow") {
    window = s.slice(-recentDays);
    const base = s.slice(-(recentDays + 28), -recentDays).map((p) => p.value);
    baseline = median(base);
    recent = window.reduce((a, p) => a + p.value, 0) / window.length;
  } else {
    window = s.slice(-1);
    recent = (s.at(-1) as Point).value;
    baseline = (s.at(-8) as Point).value;
  }
  if (Math.abs(baseline) < minBaseline && Math.abs(recent) < minBaseline) return null;
  const change = baseline === 0 ? (recent > 0 ? 1 : 0) : (recent - baseline) / Math.abs(baseline);
  if (Math.abs(change) < threshold) return null;
  const direction = change < 0 ? "drop" : "spike";
  // Walk back while each day stays past the threshold in the same direction.
  let since = (window[0] as Point).date;
  for (let i = s.length - 1; i >= 0; i--) {
    const v = (s[i] as Point).value;
    const c = baseline === 0 ? 0 : (v - baseline) / Math.abs(baseline);
    if (
      (direction === "drop" ? c <= -threshold : c >= threshold) ||
      (kind === "level" && i >= s.length - 7)
    )
      since = (s[i] as Point).date;
    else break;
  }
  return { direction, baseline, recent, change: Math.round(change * 100), since };
}

/** Pages that had search clicks before but none in the last `days`: losing visibility. */
export function lostPages(
  before: { label: string; value: number }[],
  recent: { label: string; value: number }[],
  minClicks = 3,
): { page: string; before: number }[] {
  const now = new Set(recent.filter((r) => r.value > 0).map((r) => r.label));
  return before
    .filter((b) => b.value >= minClicks && !now.has(b.label))
    .map((b) => ({ page: b.label, before: b.value }))
    .sort((a, b) => b.before - a.before);
}

/** Where a goal ends up at the current pace. */
export function goalPace(
  soFar: number,
  daysGone: number,
  daysTotal: number,
  target: number,
  kind: "flow" | "level" = "flow",
) {
  const projected = kind === "flow" ? (daysGone ? (soFar / daysGone) * daysTotal : 0) : soFar;
  return {
    projected,
    onTrack: projected >= target,
    pct: target ? Math.round((projected / target) * 100) : 0,
  };
}
