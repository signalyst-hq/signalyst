import type { ScanCheck, ScanGroup, ScanStatus } from "@signalyst/connectors";
import { Check, CircleAlert, Info, RefreshCw, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { rescanSiteAction } from "@/app/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { connectedSources } from "@/lib/data";
import { ago } from "@/lib/format";
import { siteScan } from "@/lib/site-scan";

const GROUPS: { id: ScanGroup; label: string; hint: string }[] = [
  { id: "search", label: "Google search", hint: "Can Google find, read and rank your pages" },
  {
    id: "ai",
    label: "AI answers",
    hint: "Can ChatGPT, Claude, Perplexity and Gemini read and cite you",
  },
  { id: "speed", label: "Speed", hint: "How fast pages load" },
  { id: "trust", label: "Trust", hint: "HTTPS, link previews, legal pages" },
];

const RANK: Record<ScanStatus, number> = { fail: 0, warn: 1, info: 2, pass: 3 };

function tone(n: number) {
  return n >= 85 ? "text-good" : n >= 60 ? "text-warn" : "text-bad";
}

function StatusIcon({ s }: { s: ScanStatus }) {
  if (s === "pass") return <Check size={14} className="mt-0.5 shrink-0 text-good" />;
  if (s === "fail") return <X size={14} className="mt-0.5 shrink-0 text-bad" />;
  if (s === "warn") return <CircleAlert size={14} className="mt-0.5 shrink-0 text-warn" />;
  return <Info size={14} className="mt-0.5 shrink-0 text-text-2" />;
}

function CheckRow({ c, projectId, host }: { c: ScanCheck; projectId: string; host: string }) {
  return (
    <li className="flex gap-2.5 py-2.5">
      <StatusIcon s={c.status} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-sm font-medium">{c.label}</span>
          {c.fix && (
            <Link
              href={`/p/${projectId}/ask?q=${encodeURIComponent(`How do I fix "${c.label}" on ${host}? ${c.detail}`)}`}
              className="text-xs text-brand hover:underline"
            >
              Ask how
            </Link>
          )}
        </div>
        <p className="text-sm text-text-2">{c.detail}</p>
        {c.fix && <p className="mt-0.5 text-xs text-text-2">Fix: {c.fix}</p>}
        {c.pages && c.pages.length > 0 && (
          <p className="mt-1 truncate font-mono text-[11px] text-text-2">{c.pages.join("  ·  ")}</p>
        )}
      </div>
    </li>
  );
}

/** "What your site looks like to Google and AI": the scan made from the project's URL. */
export async function SiteScanPanel({
  project,
}: {
  project: { id: string; workspaceId: string; url: string | null };
}) {
  if (!project.url)
    return (
      <section className="card px-5 py-5 text-sm text-text-2">
        Add your website in Settings → Project and Signalyst reads it the way Google and AI
        assistants do.
      </section>
    );

  const [state, sources] = await Promise.all([
    siteScan(project.workspaceId, project.id),
    connectedSources(project.id),
  ]);
  const scan = state?.scan;
  const runningNow = state?.status === "running";
  const rescan = (
    <form action={rescanSiteAction}>
      <input type="hidden" name="projectId" value={project.id} />
      <button type="submit" className="btn btn-secondary btn-sm" disabled={runningNow}>
        <RefreshCw size={13} className={runningNow ? "animate-spin" : undefined} />
        {runningNow ? "Scanning…" : scan ? "Scan again" : "Scan now"}
      </button>
    </form>
  );

  if (!scan)
    return (
      <section className="card flex items-center justify-between gap-4 px-5 py-5">
        {runningNow && <AutoRefresh />}
        <div>
          <h2 className="text-[15px] font-medium">
            {runningNow ? `Reading ${project.url}…` : "Site scan"}
          </h2>
          <p className="text-sm text-text-2">
            {runningNow
              ? "Pages, sitemap, robots.txt, AI crawler access, tags. Takes under a minute."
              : state?.error
                ? `Last scan failed: ${state.error}`
                : "See your site the way Google and AI assistants do."}
          </p>
        </div>
        {rescan}
      </section>
    );

  const checks = [...scan.checks].sort((a, b) => RANK[a.status] - RANK[b.status]);
  const todo = checks.filter((c) => c.status === "fail" || c.status === "warn");
  const connectable = scan.tools.filter((t) => t.source && !sources.has(t.source));
  const seen = new Set<string>();

  return (
    <section className="card">
      {runningNow && <AutoRefresh />}
      <div className="card-header">
        <div className="min-w-0">
          <h2 className="card-title">How {scan.host} looks to Google and AI</h2>
          <div className="mt-0.5 text-xs text-text-2">
            {scan.pages.length} pages read · scanned {ago(scan.finishedAt)}
            {runningNow ? " · scanning again…" : ""}
          </div>
        </div>
        {rescan}
      </div>

      <div className="grid gap-px border-b border-border bg-border sm:grid-cols-5">
        <div className="bg-surface px-5 py-4">
          <div className="text-xs text-text-2">Visibility score</div>
          <div className={`num text-3xl font-semibold ${tone(scan.score)}`}>{scan.score}</div>
          <div className="text-xs text-text-2">out of 100</div>
        </div>
        {GROUPS.map((g) => (
          <div key={g.id} className="bg-surface px-5 py-4" title={g.hint}>
            <div className="text-xs text-text-2">{g.label}</div>
            <div className={`num text-2xl font-semibold ${tone(scan.groups[g.id])}`}>
              {scan.groups[g.id]}
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-current"
                style={{ width: `${scan.groups[g.id]}%`, color: "var(--brand)" }}
              />
            </div>
          </div>
        ))}
      </div>

      {(scan.tools.length > 0 || scan.aiBots.length > 0) && (
        <div className="grid gap-5 border-b border-border px-5 py-4 md:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-medium text-text-2">Tools found on the site</div>
            <div className="flex flex-wrap gap-1.5">
              {scan.tools.length === 0 && (
                <span className="text-sm text-text-2">None detected.</span>
              )}
              {scan.tools.map((t) => (
                <span key={t.id} className="badge">
                  {t.name}
                  {t.detail ? ` · ${t.detail}` : ""}
                </span>
              ))}
            </div>
            {connectable.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Sparkles size={13} className="text-brand" />
                <span className="text-sm">Already on your site, not connected yet:</span>
                {connectable
                  .filter((t) => t.source && !seen.has(t.source) && seen.add(t.source))
                  .map((t) => (
                    <Link
                      key={t.id}
                      href={`/p/${project.id}/connect/${t.source}`}
                      className="btn btn-secondary btn-sm"
                    >
                      Connect {t.name.replace(" (CDN)", "")}
                    </Link>
                  ))}
              </div>
            )}
          </div>
          <div>
            <div className="mb-2 text-xs font-medium text-text-2">AI crawlers (robots.txt)</div>
            <div className="flex flex-wrap gap-1.5">
              {scan.aiBots.map((b) => (
                <span
                  key={b.name}
                  className={`badge ${b.allowed ? "badge-good" : "badge-bad"}`}
                  title={b.owner}
                >
                  <span className="dot" /> {b.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-x-8 px-5 py-3 lg:grid-cols-2">
        <div>
          <div className="pt-2 text-xs font-medium text-text-2">
            {todo.length ? `Fix first (${todo.length})` : "Nothing to fix"}
          </div>
          <ul className="divide-y divide-border">
            {todo.map((c) => (
              <CheckRow key={c.id} c={c} projectId={project.id} host={scan.host} />
            ))}
          </ul>
        </div>
        <div>
          <div className="pt-2 text-xs font-medium text-text-2">Looks good</div>
          <ul className="divide-y divide-border">
            {checks
              .filter((c) => c.status === "pass" || c.status === "info")
              .map((c) => (
                <CheckRow key={c.id} c={c} projectId={project.id} host={scan.host} />
              ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
