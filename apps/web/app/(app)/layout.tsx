import { listConnections, listInsights } from "@signalyst/db";
import { addDays, todayIso } from "@signalyst/shared";
import { cookies } from "next/headers";
import { AppShell, type ShellProject } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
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
        unread: insights.filter((i) => !i.feedback && i.periodEnd >= weekAgo).length,
        status: p.demo ? sampleStatus : undefined,
      };
    }),
  );
  return (
    <AppShell
      user={{ name: user.name, email: user.email, role: user.role }}
      projects={projects}
      lastProjectId={jar.get(PROJECT_COOKIE)?.value}
      initialCollapsed={jar.get("signalyst_sidebar")?.value === "collapsed"}
    >
      {children}
    </AppShell>
  );
}
