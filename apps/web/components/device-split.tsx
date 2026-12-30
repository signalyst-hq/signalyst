import { breakdownTotals, listConnections } from "@signalyst/db";
import { ExternalLink } from "lucide-react";
import { NoData } from "@/components/no-data";
import { SOURCE_NAMES } from "@/components/ui";
import type { Period } from "@/lib/data";
import { deepLink } from "@/lib/deep-links";
import { db } from "@/lib/server";

type P = { id: string; workspaceId: string };
type Slice = { label: string; value: number };

const DEVICE: Record<string, string> = {
  desktop: "Desktop",
  mobile: "Mobile",
  tablet: "Tablet",
  smarttv: "TV",
  "smart tv": "TV",
};
/** Platform names that mean an app, not the website. */
const APP = /^(ios|android|ipados|macos app|windows app|app)$/i;

const COLORS = ["bg-brand", "bg-[#7c9cff]", "bg-[#f5a524]", "bg-[#9aa0a6]"];

function group(rows: Slice[], name: (v: string) => string): Slice[] {
  const m = new Map<string, number>();
  for (const r of rows) m.set(name(r.label), (m.get(name(r.label)) ?? 0) + r.value);
  return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

async function firstWith(projectId: string, p: Period, tries: [string, string, string][]) {
  for (const [source, metric, dimensionType] of tries) {
    const rows = await breakdownTotals(db(), {
      projectId,
      source,
      metric,
      dimensionType,
      from: p.from,
      to: p.to,
      limit: 20,
    });
    if (rows.some((r) => r.value > 0)) return { source, rows };
  }
  return null;
}

function Bar({
  title,
  source,
  slices,
  link,
}: {
  title: string;
  source: string;
  slices: Slice[];
  link: { url: string; label: string } | null;
}) {
  const total = slices.reduce((a, b) => a + b.value, 0);
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">
          {title}{" "}
          <span className="font-normal text-text-2">· {SOURCE_NAMES[source] ?? source}</span>
        </span>
        {link && (
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
          >
            {link.label} <ExternalLink size={11} />
          </a>
        )}
      </div>
      <div className="flex h-3 overflow-hidden rounded-full bg-muted">
        {slices.map((s, i) => (
          <div
            key={s.label}
            className={COLORS[i % COLORS.length]}
            style={{ width: `${(s.value / total) * 100}%` }}
            title={`${s.label}: ${Math.round(s.value)}`}
          />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {slices.map((s, i) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${COLORS[i % COLORS.length]}`} />
            {s.label}{" "}
            <span className="num font-medium">{Math.round((s.value / total) * 100)}%</span>
            <span className="text-text-2">({Math.round(s.value).toLocaleString()})</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Visitors by device (desktop, mobile, tablet) from Google Analytics or Cloudflare,
 * and app vs website from Amplitude or GA4 platforms.
 */
export async function DeviceSplit({ project, p }: { project: P; p: Period }) {
  const [device, platform, conns] = await Promise.all([
    firstWith(project.id, p, [
      ["ga4", "traffic.visits", "device"],
      ["cloudflare", "traffic.visits", "device"],
      ["posthog", "traffic.visits", "device"],
    ]),
    firstWith(project.id, p, [
      ["amplitude", "product.active_users", "platform"],
      ["ga4", "traffic.users", "platform"],
    ]),
    listConnections(db(), project.id),
  ]);
  const ref = (s: string) => conns.find((c) => c.source === s)?.accountRef;
  if (!device && !platform)
    return (
      <NoData
        project={project}
        sources={["ga4", "cloudflare"]}
        from={p.from}
        title="No device split yet"
        compact
      />
    );
  const devices = device ? group(device.rows, (v) => DEVICE[v.toLowerCase()] ?? "Other") : [];
  const apps = platform ? group(platform.rows, (v) => (APP.test(v) ? "App" : "Website")) : [];
  return (
    <section className="card flex flex-col gap-4 px-5 py-4">
      {device && (
        <Bar
          title="Devices"
          source={device.source}
          slices={devices}
          link={deepLink(device.source, ref(device.source), "devices")}
        />
      )}
      {platform && apps.length > 0 && (
        <Bar
          title="App vs website"
          source={platform.source}
          slices={apps}
          link={deepLink(platform.source, ref(platform.source), "devices")}
        />
      )}
    </section>
  );
}
