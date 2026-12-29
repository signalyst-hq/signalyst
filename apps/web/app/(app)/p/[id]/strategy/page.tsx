import { openActionCount, SectionActions } from "@/components/action-list";
import { GtmView, MyProduct } from "@/components/growth-plan";
import { pickTab, Tabs } from "@/components/tabs";
import { PageHeader } from "@/components/ui";
import { projectOr404 } from "@/lib/server";

const TABS = [
  { id: "gtm", label: "GTM plan" },
  { id: "product", label: "My product" },
  { id: "actions", label: "Actions" },
] as const;
const SOURCES = ["gtm", "product"] as const;

export default async function StrategyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; view?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const project = await projectOr404(id);
  const tab = pickTab(TABS, sp.tab);
  const n = project.demo ? 0 : await openActionCount(project.id, SOURCES);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Launch plan"
        description={`How ${project.name} launches and grows: the go-to-market plan, and what the product is and who it's for. Every task also shows up in Actions.`}
      />
      <Tabs
        base={`/p/${project.id}/strategy`}
        active={tab}
        tabs={TABS.map((t) => ({
          ...t,
          badge: t.id === "actions" && n ? String(n) : undefined,
        }))}
      />
      {project.demo ? (
        <p className="card px-5 py-8 text-center text-sm text-text-2">
          The growth plan is written from a real website. Open a real project to see yours.
        </p>
      ) : tab === "actions" ? (
        <SectionActions
          projectId={project.id}
          sources={SOURCES}
          goal="your launch and growth: the plan's tasks and the gaps in how you explain the product"
        />
      ) : tab === "gtm" ? (
        <GtmView p={project} />
      ) : (
        <MyProduct p={project} />
      )}
    </div>
  );
}
