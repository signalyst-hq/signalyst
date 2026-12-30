import { SOURCE_PREFERENCE } from "@signalyst/connectors";
import { listConnections, sourceDataStatus } from "@signalyst/db";
import { CircleAlert, RefreshCw } from "lucide-react";
import Link from "next/link";
import { syncNowAction } from "@/app/actions";
import { SOURCE_NAMES } from "@/components/ui";
import { effectiveRefresh } from "@/lib/auto-refresh";
import { ago, shortDate } from "@/lib/format";
import { db } from "@/lib/server";

type Project = { id: string; workspaceId: string };

const BY_PREFIX: Record<string, string[]> = {
  traffic: ["ga4", "cloudflare", "posthog"],
  product: ["amplitude", "posthog"],
  search: ["gsc"],
  revenue: ["stripe"],
  quality: ["sentry"],
};

/** The tools that can supply a metric, most likely first; `fallback` when unknown. */
export function sourcesForMetric(metric: string, fallback: string[]): string[] {
  return SOURCE_PREFERENCE[metric] ?? BY_PREFIX[metric.split(".")[0] ?? ""] ?? fallback;
}

/** What the property/account behind a source is called, for the "wrong one?" hint. */
const ACCOUNT_WORD: Record<string, string> = {
  ga4: "GA4 property",
  gsc: "Search Console site",
  amplitude: "Amplitude project",
  posthog: "PostHog project",
  cloudflare: "Cloudflare zone",
  stripe: "Stripe account",
};

interface Diagnosis {
  source: string;
  name: string;
  connectionId?: string;
  lastSyncAt?: string | null;
  reason: string;
}

async function diagnose(project: Project, sources: string[], from?: string): Promise<Diagnosis[]> {
  const conns = await listConnections(db(), project.id);
  return Promise.all(
    sources.map(async (source): Promise<Diagnosis> => {
      const name = SOURCE_NAMES[source] ?? source;
      const c = conns.find((x) => x.source === source);
      if (!c) return { source, name, reason: `${name} isn't connected to this project.` };
      const base = { source, name, connectionId: c.id, lastSyncAt: c.lastSyncAt };
      if (c.lastError || c.status === "error")
        return {
          ...base,
          reason: `The last sync failed: ${(c.lastError ?? "unknown error").slice(0, 160)}`,
        };
      if (!c.lastSyncAt) return { ...base, reason: "Connected, but it hasn't synced yet." };
      const { rows, newest } = await sourceDataStatus(db(), project.id, c.id, source);
      const account = c.accountRef ? ` (${c.accountRef})` : "";
      if (!newest && rows === 0)
        return {
          ...base,
          reason: `Synced, but ${name} sent no numbers${
            c.backfilledFrom ? ` for ${shortDate(c.backfilledFrom)} to now` : ""
          }. Usually the tracking tag is new or missing on your site, or this connection points at the wrong ${
            ACCOUNT_WORD[source] ?? "account"
          }${account}.`,
        };
      if (newest && from && newest < from)
        return {
          ...base,
          reason: `${name}'s newest number is from ${shortDate(newest)}, before this period.`,
        };
      return {
        ...base,
        reason: `${name} has numbers, but none for this view in this period. It may not track this metric, or activity hasn't happened yet.`,
      };
    }),
  );
}

/**
 * Why a tile, tab or chart has nothing to show: per source, the reason, its last
 * sync, Sync now and a link to fix it in Sources. Every empty view uses this, so
 * nothing looks dead.
 */
export async function NoData({
  project,
  sources,
  from,
  title = "No numbers here yet",
  compact = false,
}: {
  project: Project;
  /** The sources that could fill this view, most likely first. */
  sources: string[];
  /** Start of the period on screen (YYYY-MM-DD), to spot data that's only older. */
  from?: string;
  title?: string;
  compact?: boolean;
}) {
  const [rows, every] = await Promise.all([
    diagnose(project, [...new Set(sources)], from),
    effectiveRefresh(project),
  ]);
  const connected = rows.filter((r) => r.connectionId);
  // Show connected sources first; list unconnected ones only when nothing is connected.
  const shown = connected.length ? connected : rows;
  return (
    <div className={`card ${compact ? "px-4 py-3" : "px-6 py-5"} text-sm`}>
      <div className="mb-2 flex items-center gap-2 font-medium">
        <CircleAlert size={16} className="text-text-2" />
        {title}
      </div>
      <ul className="flex flex-col gap-2.5">
        {shown.map((r) => (
          <li key={r.source} className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
            <div className="min-w-0 flex-1">
              <span className="font-medium">{r.name}: </span>
              <span className="text-text-2">{r.reason}</span>
              {r.connectionId && (
                <span className="block text-xs text-text-2">
                  Last sync{" "}
                  {r.lastSyncAt
                    ? `${ago(r.lastSyncAt)} (${r.lastSyncAt.slice(0, 16).replace("T", " ")} UTC)`
                    : "never"}
                </span>
              )}
            </div>
            {r.connectionId ? (
              <form action={syncNowAction}>
                <input type="hidden" name="connectionId" value={r.connectionId} />
                <button type="submit" className="btn btn-secondary btn-sm">
                  <RefreshCw size={13} /> Sync now
                </button>
              </form>
            ) : (
              <Link
                href={`/p/${project.id}/connect/${r.source}`}
                className="btn btn-secondary btn-sm"
              >
                Connect {r.name}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-xs text-text-2">
        <span>
          {every === "off"
            ? "Automatic refresh is off, so numbers update only when you click Sync now."
            : `Automatic refresh runs every ${every.replace("h", " hours")}.`}{" "}
          <Link href="/settings?tab=project" className="text-brand hover:underline">
            Change
          </Link>
        </span>
        <Link href={`/p/${project.id}/sources`} className="font-medium text-brand hover:underline">
          Fix in Sources →
        </Link>
      </div>
    </div>
  );
}
