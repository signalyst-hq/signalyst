import { MetricPage, type MetricPageDef } from "@/components/metric-page";
import { RevenueByChannel } from "@/components/revenue-channels";
import { SaasMetrics } from "@/components/saas-metrics";
import { RevenueSample } from "@/components/sections/keep-watch";
import { SectionPage } from "@/components/sections/page";
import { type PageProps, projectPage } from "@/lib/page";

const DEF: MetricPageDef = {
  path: "/revenue",
  title: "Revenue",
  description: "Recurring revenue, subscriptions and payments from Stripe.",
  needs: ["stripe"],
  emptyTitle: "Connect Stripe to see revenue",
  emptyBody:
    "MRR, new and cancelled subscriptions, trials, refunds and failed payments. Read-only key.",
  metrics: ["revenue.mrr", "revenue.amount", "revenue.new_subs", "revenue.churned_subs"],
  labels: {
    "revenue.amount": "Money in",
    "revenue.new_subs": "New customers",
    "revenue.churned_subs": "Cancelled",
  },
};

export default async function Page(props: PageProps) {
  const ctx = await projectPage(props);
  if (ctx.project.demo)
    return (
      <SectionPage
        params={props.params}
        searchParams={props.searchParams}
        section="revenue"
        Sample={RevenueSample}
      />
    );
  return (
    <div className="flex flex-col gap-5">
      <MetricPage ctx={ctx} def={DEF} />
      <SaasMetrics projectId={ctx.project.id} p={ctx.p} currency={ctx.project.currency} />
      <RevenueByChannel projectId={ctx.project.id} p={ctx.p} currency={ctx.project.currency} />
    </div>
  );
}
