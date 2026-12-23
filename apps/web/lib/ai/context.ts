import "server-only";
import { competitorFeed, listCompetitors } from "@signalyst/db";
import { addDays, METRICS, type MetricKey, todayIso } from "@signalyst/shared";
import { breakdown, connectedSources, kpis, period } from "@/lib/data";
import { platformLabel } from "@/lib/platform";
import { db } from "@/lib/server";
import { siteScan } from "@/lib/site-scan";

const ALL = Object.keys(METRICS) as MetricKey[];

const BREAKDOWNS: { title: string; source: string; metric: MetricKey; dim: string }[] = [
  {
    title: "Product events (Amplitude)",
    source: "amplitude",
    metric: "product.events",
    dim: "event",
  },
  {
    title: "Search queries by impressions",
    source: "gsc",
    metric: "search.impressions",
    dim: "query",
  },
  {
    title: "Search pages by impressions",
    source: "gsc",
    metric: "search.impressions",
    dim: "page",
  },
  { title: "Traffic channels", source: "ga4", metric: "traffic.visits", dim: "channel" },
  { title: "Landing pages", source: "ga4", metric: "traffic.visits", dim: "landing_page" },
  { title: "Countries", source: "ga4", metric: "traffic.visits", dim: "country" },
  {
    title: "Referrers (Cloudflare)",
    source: "cloudflare",
    metric: "traffic.visits",
    dim: "referrer",
  },
];

const fmt = (n: number) =>
  Math.abs(n) >= 100 ? Math.round(n).toLocaleString("en-US") : String(Math.round(n * 100) / 100);

/**
 * Everything Signalyst knows about a project, as compact text for the AI.
 * Totals and top lists only: never individual customers or raw events.
 */
export async function projectContext(p: {
  id: string;
  workspaceId: string;
  name: string;
  url: string | null;
  currency: string;
}): Promise<string> {
  const per = period("28d");
  const [sources, ks, scan, comps] = await Promise.all([
    connectedSources(p.id),
    kpis(p.id, ALL, per),
    siteScan(p.workspaceId, p.id),
    listCompetitors(db(), p.id),
  ]);
  const lines: string[] = [];
  lines.push(`# Project: ${p.name}${p.url ? ` (${p.url})` : ""}`);
  lines.push(`Today: ${todayIso()}. Currency: ${p.currency}.`);
  lines.push(`Connected sources: ${[...sources].join(", ") || "none"}.`);

  lines.push(`\n## Metrics, last 28 days (${per.from} to ${per.to}) vs the 28 days before`);
  const shown = ks.filter((k) => k.current !== 0 || k.previous !== 0);
  if (!shown.length) lines.push("No metric data yet.");
  for (const k of shown) {
    const ch =
      k.change == null ? "new" : `${k.change > 0 ? "+" : ""}${Math.round(k.change * 100)}%`;
    lines.push(
      `- ${k.label} [${k.source}]: ${fmt(k.current)} (before: ${fmt(k.previous)}, ${ch}; ${k.better === "up" ? "higher is better" : "lower is better"})`,
    );
  }
  // A short weekly shape for the main series, so trends are visible.
  for (const k of shown.slice(0, 8)) {
    const weeks: number[] = [];
    for (let i = 0; i < k.points.length; i += 7)
      weeks.push(k.points.slice(i, i + 7).reduce((s, x) => s + x.value, 0));
    if (weeks.length > 1) lines.push(`  ${k.label} by week: ${weeks.map(fmt).join(" → ")}`);
  }

  for (const b of BREAKDOWNS) {
    if (!sources.has(b.source)) continue;
    const rows = await breakdown(p.id, b.source, b.metric, b.dim, per, 15);
    if (!rows.length) continue;
    lines.push(`\n## ${b.title}, last 28 days`);
    for (const r of rows) lines.push(`- ${r.label}: ${fmt(r.value)}`);
  }

  // Amplitude numbers split by platform, this period vs the one before, so a
  // change can be traced to iOS, Android or Web.
  if (sources.has("amplitude")) {
    const prev = { ...per, from: per.prevFrom, to: per.prevTo };
    const sets = [
      ["Active users, summed per day", "product.active_users"],
      ["Signups", "product.signups"],
      ["Events", "product.events"],
    ] as const;
    const parts: string[] = [];
    for (const [title, metric] of sets) {
      const [now, before] = await Promise.all([
        breakdown(p.id, "amplitude", metric, "platform", per, 10),
        breakdown(p.id, "amplitude", metric, "platform", prev, 10),
      ]);
      if (!now.length && !before.length) continue;
      const names = [...new Set([...now, ...before].map((r) => r.label))];
      const v = (rows: { label: string; value: number }[], n: string) =>
        rows.find((r) => r.label === n)?.value ?? 0;
      parts.push(
        `- ${title}: ${names
          .map((n) => {
            const a = v(now, n);
            const b = v(before, n);
            const ch = b ? `${a >= b ? "+" : ""}${Math.round(((a - b) / b) * 100)}%` : "new";
            return `${platformLabel(n)} ${fmt(a)} (before ${fmt(b)}, ${ch})`;
          })
          .join("; ")}`,
      );
    }
    if (parts.length) {
      lines.push("\n## Amplitude by platform, last 28 days vs the 28 before");
      lines.push(...parts);
    }
  }

  if (scan?.scan) {
    const s = scan.scan;
    lines.push(
      `\n## Site scan of ${s.host} (${s.finishedAt.slice(0, 10)}, ${s.pages.length} pages)`,
    );
    lines.push(
      `Scores: overall ${s.score}, Google search ${s.groups.search}, AI answers ${s.groups.ai}, speed ${s.groups.speed}, trust ${s.groups.trust}.`,
    );
    lines.push(
      `Tools on the site: ${s.tools.map((t) => t.name + (t.detail ? ` ${t.detail}` : "")).join(", ") || "none"}.`,
    );
    for (const c of s.checks.filter((c) => c.status === "fail" || c.status === "warn"))
      lines.push(
        `- ${c.status.toUpperCase()} ${c.label}: ${c.detail}${c.pages?.length ? ` (e.g. ${c.pages.slice(0, 4).join(", ")})` : ""}`,
      );
    const ok = s.checks.filter((c) => c.status === "pass").map((c) => c.label);
    if (ok.length)
      lines.push(`Already in place, so never suggest adding or fixing these: ${ok.join(", ")}.`);
    const home = s.pages[0];
    if (home)
      lines.push(
        `Home page title: "${home.title ?? ""}". Description: "${home.description ?? ""}".`,
      );
  }

  // What is already done on the open web, checked (so plans don't repeat it).
  const { visibility } = await import("@/lib/ai/jobs");
  const { v } = await visibility(p);
  if (v) {
    lines.push(
      `\n## Where ${p.name} is already listed (checked ${v.checkedAt?.slice(0, 10) ?? "recently"})`,
    );
    const on = v.listings.filter((l) => l.listed);
    lines.push(
      on.length
        ? on.map((l) => `- ${l.site}${l.url ? ` (${l.url})` : ""}: ${l.note}`).join("\n")
        : "- Nowhere yet.",
    );
    for (const h of v.hn ?? [])
      lines.push(
        `- Hacker News post ${h.date}: "${h.title}", ${h.points} points, ${h.comments} comments`,
      );
    const off = v.listings.filter((l) => !l.listed).map((l) => l.site);
    if (off.length) lines.push(`Not found on: ${off.join(", ")}.`);
    if (v.keywords?.length)
      lines.push(
        `Google searches showing the site (Search Console, 28 days): ${v.keywords
          .slice(0, 12)
          .map((k) => `"${k.query}" #${k.position} (${k.impressions} seen)`)
          .join(", ")}`,
      );
  }

  if (comps.length) {
    lines.push(`\n## Competitors being tracked`);
    for (const c of comps) lines.push(`- ${c.name} (${c.domain})`);
    const feed = await competitorFeed(db(), p.id, addDays(todayIso(), -60), 15);
    if (feed.length) {
      lines.push("Recent competitor moves:");
      for (const e of feed) lines.push(`- ${e.title}${e.note ? `: ${e.note}` : ""}`);
    }
  }
  return lines.join("\n");
}
