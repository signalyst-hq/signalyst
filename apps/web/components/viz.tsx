/**
 * Building blocks for the section pages: an answer first, then pictures.
 * Server components only: plain HTML, CSS and SVG, no chart library.
 */
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Check, Sparkles } from "lucide-react";
import Link from "next/link";

export type Tone = "good" | "warn" | "bad" | "neutral" | "brand";

export const TONE_COLOR: Record<Tone, string> = {
  good: "var(--good)",
  warn: "var(--warn)",
  bad: "var(--bad)",
  neutral: "var(--text-2)",
  brand: "var(--brand)",
};

/** Fixed colours for companies, so the same company looks the same everywhere. */
export const COMPANY_COLOR: Record<string, string> = {
  you: "var(--brand)",
  Metricly: "#7C8798",
  Growthboard: "#C2410C",
  Statsy: "#0F766E",
};

export function tint(color: string, pct: number) {
  return `color-mix(in srgb, ${color} ${pct}%, transparent)`;
}

export function Chip({ children, tone = "neutral" }: { children: React.ReactNode; tone?: Tone }) {
  const c = TONE_COLOR[tone];
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold"
      style={{ color: c, background: tone === "neutral" ? "var(--muted)" : tint(c, 12) }}
    >
      {children}
    </span>
  );
}

export function Delta({ pct, better = "up" }: { pct: number; better?: "up" | "down" }) {
  const good = pct > 0 === (better === "up");
  const Icon = pct > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <Chip tone={good ? "good" : "bad"}>
      <Icon size={12} />
      <span className="num">
        {Math.abs(pct) >= 10 ? Math.abs(pct).toFixed(0) : Math.abs(pct).toFixed(1)}%
      </span>
    </Chip>
  );
}

/** How sure a number is: Exact (from your tools), Estimate, or Sampled. */
export function Sure({ kind }: { kind: "Exact" | "Estimate" | "Sampled" }) {
  if (kind === "Exact")
    return (
      <Chip>
        <Check size={11} /> Exact
      </Chip>
    );
  return (
    <Chip tone={kind === "Estimate" ? "warn" : "brand"}>
      {kind === "Estimate" ? "~ Estimate" : "Sampled"}
    </Chip>
  );
}

export function Dot({ tone, size = 8 }: { tone: Tone; size?: number }) {
  return (
    <span
      className="inline-block shrink-0 rounded-full"
      style={{ width: size, height: size, background: TONE_COLOR[tone] }}
    />
  );
}

/** The one-sentence answer at the top of every page. */
export function Answer({ tone, title, sub }: { tone: Tone; title: string; sub?: string }) {
  const c = TONE_COLOR[tone];
  const Icon = tone === "good" ? Check : AlertTriangle;
  return (
    <section
      className="flex items-start gap-3.5 rounded-[var(--radius)] border px-5 py-4"
      style={{ background: tint(c, 8), borderColor: tint(c, 22) }}
    >
      <Icon size={20} className="mt-0.5 shrink-0" style={{ color: c }} />
      <div>
        <div className="text-lg font-semibold tracking-tight">{title}</div>
        {sub && <div className="mt-1 text-sm text-text-2">{sub}</div>}
      </div>
    </section>
  );
}

export function Lead({ children }: { children: React.ReactNode }) {
  return <p className="-mt-3 mb-5 max-w-3xl text-[15px] text-text-2">{children}</p>;
}

export function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2.5 text-base font-semibold">{children}</h2>;
}

/** A card with a title row; `right` holds a label chip or a total. */
export function Panel({
  title,
  sub,
  right,
  children,
  className = "",
}: {
  title: string;
  sub?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`card min-w-0 px-5 py-4 ${className}`}>
      <div className="mb-3.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {sub && <div className="mt-0.5 text-[13px] text-text-2">{sub}</div>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Callout({ tone = "brand", children }: { tone?: Tone; children: React.ReactNode }) {
  const c = TONE_COLOR[tone];
  return (
    <div
      className="mt-3 rounded-r-lg border-l-[3px] px-3 py-2 text-sm"
      style={{ borderColor: c, background: tint(c, 8) }}
    >
      {children}
    </div>
  );
}

export function Evidence({ items }: { items: string[] }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-text-2">
      Evidence:
      {items.map((e) => (
        <span key={e} className="rounded-md border border-border bg-surface px-1.5 py-0.5">
          {e}
        </span>
      ))}
    </div>
  );
}

export function Bar({
  value,
  max,
  color = "var(--brand)",
  height = 10,
}: {
  value: number;
  max: number;
  color?: string;
  height?: number;
}) {
  return (
    <div className="w-full overflow-hidden rounded-full bg-muted" style={{ height }}>
      <div
        className="h-full rounded-full"
        style={{
          width: `${Math.max(1.5, Math.min(100, (value / max) * 100))}%`,
          background: color,
        }}
      />
    </div>
  );
}

export function Company({ name, bold }: { name: string; bold?: boolean }) {
  const you = name.endsWith("(you)");
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ background: COMPANY_COLOR[you ? "you" : name] ?? "var(--text-2)" }}
      />
      <span className={you || bold ? "font-semibold" : "font-medium"}>{name}</span>
    </span>
  );
}

/** A plain table: first column left, the rest right-aligned numbers. */
export function Table({
  head,
  rows,
  widths,
}: {
  head: string[];
  rows: React.ReactNode[][];
  widths?: number[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th
                key={h}
                scope="col"
                style={widths ? { width: `${widths[i]}%` } : undefined}
                className={`border-b border-border bg-muted/50 px-3 py-2.5 text-xs font-medium text-text-2 ${i === 0 ? "text-left" : "text-right"}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static rows
            <tr key={ri}>
              {r.map((c, i) =>
                i === 0 ? (
                  <th
                    // biome-ignore lint/suspicious/noArrayIndexKey: static cells
                    key={i}
                    scope="row"
                    className="border-b border-border px-3 py-2.5 text-left font-normal"
                  >
                    {c}
                  </th>
                ) : (
                  <td
                    // biome-ignore lint/suspicious/noArrayIndexKey: static cells
                    key={i}
                    className="num border-b border-border px-3 py-2.5 text-right"
                  >
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Numbered suggestions; "Ask how" opens Ask AI with the question filled in. */
export function Actions({
  projectId,
  rows,
}: {
  projectId: string;
  rows: { text: string; effect: string }[];
}) {
  return (
    <section className="mt-6">
      <Heading>What to do</Heading>
      <ul className="card px-5 py-1">
        {rows.map((r, i) => (
          <li
            key={r.text}
            className={`flex items-center gap-3 py-3 ${i ? "border-t border-border" : ""}`}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-on-brand">
              {i + 1}
            </span>
            <span className="min-w-0 flex-1 text-sm">
              {r.text}
              <span className="block text-xs text-text-2">{r.effect}</span>
            </span>
            <Link
              href={`/p/${projectId}/ask?q=${encodeURIComponent(`How do I: ${r.text}?`)}`}
              className="flex items-center gap-1 whitespace-nowrap text-[13px] text-brand hover:underline"
            >
              <Sparkles size={13} /> Ask how
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${30 - ((v - min) / span) * 26 - 2}`)
    .join(" ");
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      className="block h-8 w-full"
    >
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export interface LineSeries {
  values: number[];
  color: string;
  width?: number;
  area?: boolean;
}

/**
 * A line chart on a shared scale from `min` to the highest value.
 * Markers are vertical dashed lines with a label at `pos` (0..1).
 */
export function LineChart({
  series,
  height = 180,
  min = 0,
  yLabels,
  xLabels,
  markers = [],
  label,
}: {
  series: LineSeries[];
  height?: number;
  min?: number;
  yLabels: string[];
  xLabels: string[];
  markers?: { pos: number; text: string }[];
  label: string;
}) {
  const W = 600;
  const H = 200;
  const max = Math.max(...series.flatMap((s) => s.values)) * 1.1;
  const y = (v: number) => H - ((v - min) / (max - min)) * H;
  return (
    <div className="flex gap-2">
      <div
        className="flex w-12 flex-col justify-between text-right text-[11px] text-text-2"
        style={{ height }}
      >
        {yLabels.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height }}>
          {markers.map((m) => (
            <span
              key={m.text}
              className="absolute -top-0.5 z-10 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-surface px-1.5 text-[11px]"
              style={{ left: `${m.pos * 100}%` }}
            >
              {m.text}
            </span>
          ))}
          <svg
            role="img"
            aria-label={label}
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="block h-full w-full"
          >
            {[0, 1, 2, 3].map((g) => (
              <line
                key={g}
                x1="0"
                x2={W}
                y1={(g * H) / 3}
                y2={(g * H) / 3}
                stroke="var(--border)"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {series.map((s) => {
              const pts = s.values
                .map((v, i) => `${(i / (s.values.length - 1)) * W},${y(v)}`)
                .join(" ");
              return (
                <g key={s.color + s.values.length}>
                  {s.area && (
                    <polygon points={`0,${H} ${pts} ${W},${H}`} fill={s.color} fillOpacity="0.08" />
                  )}
                  <polyline
                    points={pts}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={s.width ?? 2}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
            {markers.map((m) => (
              <line
                key={m.text}
                x1={m.pos * W}
                x2={m.pos * W}
                y1="0"
                y2={H}
                stroke="var(--text-2)"
                strokeDasharray="3 4"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-text-2">
          {xLabels.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; round?: boolean }[] }) {
  return (
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-2">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span
            className={`inline-block h-2.5 w-2.5 ${i.round ? "rounded-full" : "rounded-sm"}`}
            style={{ background: i.color }}
          />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/** Two equal columns on wide screens. */
export function Two({
  children,
  cols = "lg:grid-cols-2",
}: {
  children: React.ReactNode;
  cols?: string;
}) {
  return <div className={`mt-4 grid grid-cols-1 gap-4 ${cols}`}>{children}</div>;
}

/** A small line with event markers, for grids of trend cards. */
export function MiniLine({
  values,
  color,
  markers = [],
  height = 72,
}: {
  values: number[];
  color: string;
  markers?: { pos: number; text: string }[];
  height?: number;
}) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${92 - ((v - min) / span) * 84}`)
    .join(" ");
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="block w-full"
      style={{ height }}
    >
      {markers.map((m) => (
        <line
          key={m.text}
          x1={m.pos * 100}
          x2={m.pos * 100}
          y1="0"
          y2="100"
          stroke="var(--text-2)"
          strokeOpacity="0.45"
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <polygon points={`0,100 ${pts} 100,100`} fill={color} fillOpacity="0.08" />
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Stacked areas of absolute values, e.g. visits per channel per day. */
export function StackedArea({
  series,
  height = 200,
  xLabels,
  label,
}: {
  series: { name: string; color: string; values: number[] }[];
  height?: number;
  xLabels: string[];
  label: string;
}) {
  const W = 600;
  const H = 200;
  const n = series[0]?.values.length ?? 0;
  const totals = Array.from({ length: n }, (_, i) =>
    series.reduce((a, s) => a + (s.values[i] ?? 0), 0),
  );
  const max = Math.max(...totals) * 1.08;
  let acc = Array.from({ length: n }, () => 0);
  const layers = series.map((s) => {
    const top = acc.map((a, i) => a + (s.values[i] ?? 0));
    const x = (i: number) => (i * W) / (n - 1);
    const up = top.map((t, i) => `${x(i)},${H - (t / max) * H}`).join(" ");
    const down = acc
      .map((a, i) => `${x(i)},${H - (a / max) * H}`)
      .reverse()
      .join(" ");
    acc = top;
    return { name: s.name, color: s.color, points: `${up} ${down}` };
  });
  const fmt = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)));
  return (
    <div className="flex gap-2">
      <div
        className="flex w-10 flex-col justify-between text-right text-[11px] text-text-2"
        style={{ height }}
      >
        <span>{fmt(max)}</span>
        <span>{fmt(max / 2)}</span>
        <span>0</span>
      </div>
      <div className="min-w-0 flex-1">
        <svg
          role="img"
          aria-label={label}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="block w-full"
          style={{ height }}
        >
          {layers.map((l) => (
            <polygon key={l.name} points={l.points} fill={l.color} fillOpacity="0.75" />
          ))}
        </svg>
        <div className="mt-1.5 flex justify-between text-[11px] text-text-2">
          {xLabels.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Bars growing left (bad) or right (good) from a centre line. */
export function Diverging({
  rows,
  cap = 60,
}: {
  rows: {
    id: string;
    label: React.ReactNode;
    sub?: string;
    pct: number;
    good: boolean;
    href?: string;
  }[];
  cap?: number;
}) {
  return (
    <div>
      {rows.map((r) => {
        const w = Math.min(Math.abs(r.pct), cap) / cap;
        const color = r.good ? "var(--good)" : "var(--bad)";
        const shown = `${r.pct > 0 ? "+" : "−"}${Math.abs(r.pct) >= 10 ? Math.abs(r.pct).toFixed(0) : Math.abs(r.pct).toFixed(1)}%`;
        const bar = (
          <div
            key="bar"
            className="h-4 rounded"
            style={{ width: `${Math.max(2, w * 100)}%`, background: color, opacity: 0.8 }}
          />
        );
        const body = (
          <>
            <span className="text-sm">
              {r.label}
              {r.sub && <span className="block text-xs text-text-2">{r.sub}</span>}
            </span>
            <div className="flex justify-end border-r border-text-2/60 pr-0">
              {r.pct < 0 && bar}
            </div>
            <div className="flex items-center">{r.pct > 0 && bar}</div>
            <b className="num text-right text-sm" style={{ color }}>
              {shown}
              {Math.abs(r.pct) > cap && (
                <span className="ml-1 text-[11px] font-normal text-text-2">(off scale)</span>
              )}
            </b>
          </>
        );
        const cls =
          "grid grid-cols-[minmax(0,220px)_1fr_1fr_110px] items-center gap-0 border-t border-border py-2";
        return r.href ? (
          <Link key={r.id} href={r.href} className={`${cls} hover:bg-muted/40`}>
            {body}
          </Link>
        ) : (
          <div key={r.id} className={cls}>
            {body}
          </div>
        );
      })}
    </div>
  );
}
