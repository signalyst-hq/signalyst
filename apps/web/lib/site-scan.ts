import "server-only";
import { type SiteScan, scanSite } from "@signalyst/connectors";
import { getProject, getSetting, setSetting } from "@signalyst/db";
import { db } from "./server";

export interface ScanState {
  status: "running" | "done" | "error";
  startedAt: string;
  url: string;
  scan?: SiteScan;
  error?: string;
}

export interface ScanPoint {
  date: string;
  score: number;
  search: number;
  ai: number;
  speed: number;
  trust: number;
  pages: number;
}

export async function scanHistory(workspaceId: string, projectId: string): Promise<ScanPoint[]> {
  const hist =
    (await getSetting<ScanPoint[] | null>(db(), workspaceId, `site_scan_history:${projectId}`)) ??
    [];
  if (hist.length) return hist;
  // Scans from before the history existed: start it from the latest one.
  const s = (await getSetting<ScanState | null>(db(), workspaceId, `site_scan:${projectId}`))?.scan;
  return s
    ? [{ date: s.finishedAt.slice(0, 10), score: s.score, ...s.groups, pages: s.pages.length }]
    : [];
}

const key = (projectId: string) => `site_scan:${projectId}`;
const running = new Set<string>();

export async function siteScan(workspaceId: string, projectId: string): Promise<ScanState | null> {
  const s = await getSetting<ScanState | null>(db(), workspaceId, key(projectId));
  // A scan "running" for over 5 minutes died with the server; treat it as failed.
  if (
    s?.status === "running" &&
    Date.now() - Date.parse(s.startedAt) > 5 * 60_000 &&
    !running.has(projectId)
  )
    return { ...s, status: "error", error: "The scan stopped before finishing. Scan again." };
  return s;
}

/** Start a scan in the background; keeps the previous result visible until it finishes. */
export async function startSiteScan(p: { id: string; workspaceId: string; url: string | null }) {
  if (!p.url || running.has(p.id)) return;
  running.add(p.id);
  const prev = await getSetting<ScanState | null>(db(), p.workspaceId, key(p.id));
  const startedAt = new Date().toISOString();
  await setSetting(db(), p.workspaceId, key(p.id), {
    status: "running",
    startedAt,
    url: p.url,
    scan: prev?.url === p.url ? prev?.scan : undefined,
  } satisfies ScanState);
  void scanSite(p.url, { pageSpeedKey: process.env.SIGNALYST_PAGESPEED_KEY })
    .then(async (scan) => {
      await setSetting(db(), p.workspaceId, key(p.id), {
        status: "done",
        startedAt,
        url: p.url ?? scan.url,
        scan,
      } satisfies ScanState);
      // Keep a score history for the growth log.
      const hk = `site_scan_history:${p.id}`;
      const hist = (await getSetting<ScanPoint[] | null>(db(), p.workspaceId, hk)) ?? [];
      await setSetting(
        db(),
        p.workspaceId,
        hk,
        [
          ...hist.filter((h) => h.date !== scan.finishedAt.slice(0, 10)),
          {
            date: scan.finishedAt.slice(0, 10),
            score: scan.score,
            ...scan.groups,
            pages: scan.pages.length,
          },
        ].slice(-180),
      );
      // Tick off fixes the new scan confirms; flag ticked ones it still sees.
      await (await import("@/lib/verify")).verifyScan(
        p,
        prev?.url === p.url ? prev?.scan : undefined,
        scan,
      );
      // With an AI connected: competitors (first time), what the product is (first time),
      // insights (every scan), and a GTM plan once a profile exists.
      const full = await getProject(db(), p.id);
      if (!full) return;
      const jobs = await import("@/lib/ai/jobs");
      if (!(await jobs.jobState(full, "competitor_suggestions")))
        await jobs.startCompetitorDiscovery(full);
      if (!(await jobs.jobState(full, "product_profile"))) await jobs.startProductProfile(full);
      await jobs.startInsights(full);
    })
    .catch((err) =>
      setSetting(db(), p.workspaceId, key(p.id), {
        status: "error",
        startedAt,
        url: p.url ?? "",
        error: err instanceof Error ? err.message : String(err),
      } satisfies ScanState),
    )
    .finally(() => running.delete(p.id));
}
