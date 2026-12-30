import type { LucideIcon } from "lucide-react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bug,
  Cloud,
  CreditCard,
  Minus,
  MousePointerClick,
  Newspaper,
  Plug,
  Search,
} from "lucide-react";
import Link from "next/link";
import { Sparkline } from "@/components/charts";
import type { Kpi } from "@/lib/data";
import { formatMetric } from "@/lib/format";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-[15px] text-text-2">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

const SOURCE_ICONS: Record<string, LucideIcon> = {
  stripe: CreditCard,
  ga4: BarChart3,
  gsc: Search,
  amplitude: Activity,
  posthog: MousePointerClick,
  cloudflare: Cloud,
  sentry: Bug,
  hn: Newspaper,
};

export const SOURCE_NAMES: Record<string, string> = {
  stripe: "Stripe",
  ga4: "Google Analytics",
  gsc: "Search Console",
  amplitude: "Amplitude",
  posthog: "PostHog",
  cloudflare: "Cloudflare",
  sentry: "Sentry",
  hn: "Hacker News",
};

export function SourceIcon({ source, size = 16 }: { source: string; size?: number }) {
  const Icon = SOURCE_ICONS[source] ?? Plug;
  return (
    <span className="icon-tile">
      <Icon size={size} strokeWidth={1.75} />
    </span>
  );
}

export function Stepper({ step, total }: { step: number; total: number }) {
  return (
    <div className="mb-6 flex items-center gap-3 text-xs text-text-2">
      <div className="flex gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed list
            key={i}
            className={`h-1 w-8 rounded-full ${i < step ? "bg-brand" : "bg-muted"}`}
          />
        ))}
      </div>
      Step {step} of {total}
    </div>
  );
}

export function isGood(k: Pick<Kpi, "change" | "better">): boolean | null {
  if (k.change == null || Math.abs(k.change) < 0.5) return null;
  return k.better === "up" ? k.change > 0 : k.change < 0;
}

export function Change({ kpi }: { kpi: Pick<Kpi, "change" | "better"> }) {
  if (kpi.change == null) return <span className="badge">New</span>;
  const good = isGood(kpi);
  if (good == null)
    return (
      <span className="badge num">
        <Minus size={12} /> 0%
      </span>
    );
  const Icon = kpi.change > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`badge num ${good ? "badge-good" : "badge-bad"}`}>
      <Icon size={12} />
      {Math.abs(kpi.change) >= 100
        ? `${Math.round(Math.abs(kpi.change))}%`
        : `${Math.abs(kpi.change).toFixed(1)}%`}
    </span>
  );
}

export function KpiTile({
  kpi,
  currency,
  href,
  selected,
  compareLabel,
  spark = false,
  source = false,
}: {
  kpi: Kpi;
  currency: string;
  href?: string;
  selected?: boolean;
  compareLabel: string;
  spark?: boolean;
  /** Name the tool the number comes from. */
  source?: boolean;
}) {
  const body = (
    <>
      <div className="flex items-center gap-1.5 truncate text-sm font-medium text-text-2">
        {kpi.label}
        {kpi.scopeNote && (
          <span className="rounded bg-muted px-1.5 text-[10px] font-medium">{kpi.scopeNote}</span>
        )}
        {source && kpi.source && (
          <span className="ml-auto shrink-0 rounded bg-muted px-1.5 text-[10px] font-medium text-text-2">
            {SOURCE_NAMES[kpi.source] ?? kpi.source}
          </span>
        )}
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="num text-[28px] leading-tight font-semibold">
          {kpi.scopeNote === "Web only" ? "—" : formatMetric(kpi.current, kpi.unit, currency, true)}
        </span>
        {kpi.scopeNote !== "Web only" && <Change kpi={kpi} />}
      </div>
      <div className="mt-1 truncate text-xs text-text-2">
        vs {formatMetric(kpi.previous, kpi.unit, currency, true)} {compareLabel}
      </div>
      {spark && (
        <div className="-mx-1 mt-2">
          <Sparkline id={kpi.metric} data={kpi.points} good={isGood(kpi)} />
        </div>
      )}
    </>
  );
  const cls = `relative block bg-surface px-5 py-4 ${
    selected ? "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-brand" : ""
  }`;
  return href ? (
    <Link
      href={href}
      scroll={false}
      className={`${cls} ${selected ? "" : "hover:bg-muted/50"}`}
      aria-current={selected ? "true" : undefined}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Tiles in one card, divided by hairlines. */
export function KpiGrid({ children, cols = 4 }: { children: React.ReactNode; cols?: 3 | 4 | 6 }) {
  const lg =
    cols === 6 ? "xl:grid-cols-6 lg:grid-cols-3" : cols === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4";
  return (
    <section className="card overflow-hidden">
      <div className={`grid grid-cols-2 gap-px bg-border ${lg}`}>{children}</div>
    </section>
  );
}

export function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
  bodyClass = "px-4 py-4",
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={`card flex flex-col ${className}`}>
      <div className="card-header">
        <div className="min-w-0">
          <h2 className="card-title truncate">{title}</h2>
          {subtitle && <div className="mt-0.5 truncate text-xs text-text-2">{subtitle}</div>}
        </div>
        {action}
      </div>
      <div className={`flex-1 ${bodyClass}`}>{children}</div>
    </section>
  );
}

export function ShareBars({
  rows,
  unit = "count",
  currency = "USD",
  empty = "No data for this range.",
}: {
  rows: { label: string; value: number }[];
  unit?: Kpi["unit"];
  currency?: string;
  empty?: string;
}) {
  if (rows.length === 0)
    return <p className="px-2 py-6 text-center text-sm text-text-2">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((a, r) => a + r.value, 0) || 1;
  return (
    <ul className="flex flex-col gap-0.5">
      {rows.map((r) => (
        <li
          key={r.label}
          className="relative flex items-center justify-between gap-3 rounded px-2.5 py-1.5 text-sm"
        >
          <span
            className="absolute inset-y-0 left-0 rounded bg-brand-soft"
            style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
          />
          <span className="relative truncate">{r.label}</span>
          <span className="num relative flex shrink-0 items-baseline gap-3">
            <span className="font-medium">{formatMetric(r.value, unit, currency, true)}</span>
            <span className="w-9 text-right text-xs text-text-2">
              {Math.round((r.value / total) * 100)}%
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ConnectEmpty({
  title,
  body,
  sources,
  projectId,
}: {
  title: string;
  body: string;
  sources: string[];
  projectId: string;
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-16 text-center">
      <div className="mb-4 flex gap-1.5">
        {sources.map((s) => (
          <SourceIcon key={s} source={s} />
        ))}
      </div>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 mb-6 max-w-md text-sm text-text-2">{body}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {sources.map((s) => (
          <Link key={s} href={`/p/${projectId}/connect/${s}`} className="btn btn-secondary">
            Connect {SOURCE_NAMES[s] ?? s}
          </Link>
        ))}
      </div>
      <p className="mt-4 text-xs text-text-2">
        None of these is connected to this project yet, so there's nothing to sync.{" "}
        <Link href={`/p/${projectId}/sources`} className="font-medium text-brand hover:underline">
          Open Sources
        </Link>
      </p>
    </div>
  );
}

export function ConfidenceBadge({ label }: { label: string | null }) {
  if (!label) return null;
  const cls = label === "confirmed" ? "badge-good" : label === "likely" ? "badge-brand" : "";
  return <span className={`badge capitalize ${cls}`}>{label}</span>;
}
