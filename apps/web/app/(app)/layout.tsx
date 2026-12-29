import { listCompetitors, listConnections, listInsights } from "@signalyst/db";
import { addDays, todayIso } from "@signalyst/shared";
import { cookies } from "next/headers";
import { AppShell, type ShellProject } from "@/components/app-shell";
import { DemoGuard } from "@/components/demo-guard";
import { requireUser } from "@/lib/auth";
import { projectPlatforms } from "@/lib/data";
import { demoMode } from "@/lib/demo";
import { navEntries } from "@/lib/plugins";
import { sample } from "@/lib/sample";
import { db, PROJECT_COOKIE, projectsList } from "@/lib/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const jar = await cookies();
  const weekAgo = addDays(todayIso(), -7);
  const sampleStatus = Object.fromEntries(
    sample()
      .overview.lines.filter((l) => l.tone === "good" || l.tone === "warn" || l.tone === "bad")
      .map((l) => [l.section, l.tone as "good" | "warn" | "bad"]),
  );
  const projects: ShellProject[] = await Promise.all(
    (await projectsList()).map(async (p) => {
      const [conns, insights] = await Promise.all([
        listConnections(db(), p.id),
        listInsights(db(), p.id, 20),
      ]);
      return {
        id: p.id,
        name: p.name,
        domain:
          !p.demo && p.url
            ? (() => {
                try {
                  return new URL(p.url).hostname.replace(/^www\./, "");
                } catch {
                  return null;
                }
              })()
            : null,
        demo: p.demo,
        sources: [...new Set(conns.map((c) => c.source))],
        mustLeft:
          Number(!conns.some((c) => c.source === "ga4")) +
          Number(!conns.some((c) => c.source === "gsc")) +
          Number((await listCompetitors(db(), p.id)).length === 0),
        platforms: p.demo ? [] : await projectPlatforms(p.id),
        unread: insights.filter((i) => !i.feedback && i.periodEnd >= weekAgo).length,
        status: p.demo ? sampleStatus : undefined,
      };
    }),
  );
  return (
    <AppShell
      nav={navEntries(user.workspaceId)}
      user={{ name: user.name, email: user.email, role: user.role }}
      projects={projects}
      lastProjectId={jar.get("signalyst_open_project")?.value ?? jar.get(PROJECT_COOKIE)?.value}
      initialCollapsed={jar.get("signalyst_sidebar")?.value === "collapsed"}
    >
      {demoMode() && (
        <>
          <div
            data-demo-banner
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm"
          >
            <span>
              <b>Demo mode, read only.</b> Acme is a made-up company and every number is generated.
            </span>
            <a href="https://github.com/signalyst-hq/signalyst#run-it" className="text-brand">
              Self-host it for your own data →
            </a>
          </div>
          <DemoGuard />
        </>
      )}
      {children}
    </AppShell>
  );
}
