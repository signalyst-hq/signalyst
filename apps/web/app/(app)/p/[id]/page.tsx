import { BriefView } from "@/components/brief-view";
import { SyncAllButton, SyncAllProgress } from "@/components/full-sync";
import { GrowthLog } from "@/components/growth-plan";
import { InsightsPanel } from "@/components/insights-panel";
import { TodayView } from "@/components/overview-real";
import { OVERVIEW_TABS, OverviewTabs } from "@/components/sections/overview";
import { pickTab, Tabs } from "@/components/tabs";
import { PageHeader } from "@/components/ui";
import { type PageProps, projectPage } from "@/lib/page";
import { sample } from "@/lib/sample";

const REAL_TABS = [
  { id: "today", label: "This week" },
  { id: "brief", label: "Weekly brief" },
  { id: "kpi", label: "KPI report" },
  { id: "log", label: "Growth log" },
] as const;
/** Still reachable by link (AI insights also show on the Alerts page). */
const ALL_TABS = [...REAL_TABS, { id: "insights", label: "Insights" }] as const;

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default async function OverviewPage(props: PageProps) {
  const { project, p, range, compareLabel, sp, platform } = await projectPage(props);
  if (project.demo) {
    const tab = pickTab(OVERVIEW_TABS, sp.tab);
    return (
      <>
        <PageHeader title="Overview" />
        <Tabs
          base={`/p/${project.id}`}
          active={tab}
          tabs={OVERVIEW_TABS.map((t) => ({
            id: t.id,
            label: t.label,
            badge: "badge" in t ? t.badge : undefined,
          }))}
        />
        <OverviewTabs s={sample()} projectId={project.id} tab={tab} />
      </>
    );
  }
  const tab = pickTab(ALL_TABS, sp.tab);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={greeting()}
        description={`${project.name} · ${
          tab === "today"
            ? range.label.toLowerCase()
            : tab === "brief"
              ? "competitor moves worth acting on, each week"
              : tab === "kpi"
                ? "this week or month vs the one before, ready to share"
                : tab === "insights"
                  ? "what to do next, from every tool"
                  : "your numbers week by week"
        }`}
        actions={<SyncAllButton p={project} />}
      />
      <SyncAllProgress p={project} />
      <Tabs base={`/p/${project.id}`} active={tab} tabs={[...REAL_TABS]} />
      {tab === "today" ? (
        <TodayView p={project} per={p} compareLabel={compareLabel} platform={platform} />
      ) : tab === "brief" ? (
        <BriefView
          project={project}
          selected={(sp as Record<string, string | undefined>).b}
          hrefFor={(b) => `/p/${project.id}?tab=brief&b=${b}`}
        />
      ) : tab === "kpi" ? (
        (((await import("@/lib/plugins")).projectPage("kpi-report", project.workspaceId)?.render({
          project,
          searchParams: sp as Record<string, string | undefined>,
        }) as React.ReactNode) ?? null)
      ) : tab === "insights" ? (
        <InsightsPanel project={project} />
      ) : (
        <GrowthLog
          p={project}
          view={sp.view === "daily" ? "daily" : "weekly"}
          display={sp.display === "table" ? "table" : "chart"}
        />
      )}
    </div>
  );
}
