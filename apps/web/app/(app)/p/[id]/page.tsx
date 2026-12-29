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
  { id: "today", label: "Key numbers" },
  { id: "insights", label: "Insights" },
  { id: "log", label: "Growth log" },
] as const;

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
  const tab = pickTab(REAL_TABS, sp.tab);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={greeting()}
        description={`${project.name} · ${
          tab === "today"
            ? range.label.toLowerCase()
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
