import { overallConversion } from "@signalyst/shared";
import Link from "next/link";
import { addFunnelTemplateAction, deleteFunnelAction } from "@/app/actions";
import { FunnelBuilder } from "@/components/funnel-builder";
import { Tabs } from "@/components/tabs";
import { PageHeader } from "@/components/ui";
import {
  type FunnelStep,
  firstStepBreakdown,
  funnels,
  runFunnel,
  stepOptions,
  TEMPLATES,
} from "@/lib/funnels";
import { type PageProps, projectPage } from "@/lib/page";

const pct = (x: number | null) => (x == null ? "—" : `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`);
const enc = (s: FunnelStep) =>
  s.type === "metric"
    ? `metric|${s.metric}`
    : s.type === "page"
      ? `page|${s.source}|${s.path}`
      : `event|${s.name}`;

export default async function FunnelsPage(props: PageProps) {
  const ctx = await projectPage(props);
  const sp = ctx.sp as Record<string, string | undefined>;
  const p = ctx.project;
  const list = await funnels(p);
  const f = list.find((x) => x.id === sp.f) ?? list[0];
  const editing = sp.edit === "1" || sp.new === "1";
  const [options, result, split] = await Promise.all([
    stepOptions(p.id, ctx.p),
    f ? runFunnel(p.id, f, ctx.p) : null,
    f && sp.by ? firstStepBreakdown(p.id, f, ctx.p, sp.by) : null,
  ]);
  const base = `/p/${p.id}/funnels`;
  const overall = result ? overallConversion(result.rows) : null;
  const max = Math.max(1, ...(result?.rows.map((r) => r.count) ?? [1]));
  const mixed = result ? new Set(result.sources).size > 1 : false;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Conversion & funnels"
        description="Steps from any connected tool, with conversion, drop-off and the change vs the period before."
      />
      <Tabs
        base={`/p/${p.id}`}
        active="funnels"
        tabs={[
          { id: "conversion", label: "Conversion", href: `/p/${p.id}/conversion` },
          { id: "funnels", label: "Funnels", href: `/p/${p.id}/funnels` },
        ]}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        {list.map((x) => (
          <Link
            key={x.id}
            href={`${base}?f=${x.id}`}
            className={`rounded-full border px-3 py-1 text-sm ${x.id === f?.id && sp.new !== "1" ? "border-brand bg-brand/10 font-medium" : "border-border text-text-2 hover:text-text"}`}
          >
            {x.name}
          </Link>
        ))}
        <Link
          href={`${base}?new=1`}
          className="rounded-full border border-dashed border-border px-3 py-1 text-sm text-text-2 hover:text-text"
        >
          + New funnel
        </Link>
      </div>

      {(!list.length || sp.new === "1") && (
        <section className="card p-5">
          <h2 className="text-sm font-semibold">Start from a template</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {TEMPLATES.map((t, i) => (
              <form key={t.name} action={addFunnelTemplateAction}>
                <input type="hidden" name="projectId" value={p.id} />
                <input type="hidden" name="template" value={i} />
                <button type="submit" className="btn btn-secondary btn-sm">
                  {t.name}
                </button>
              </form>
            ))}
          </div>
          <h2 className="mt-5 mb-2 text-sm font-semibold">Or build your own</h2>
          <FunnelBuilder projectId={p.id} options={options} />
        </section>
      )}

      {f && sp.new !== "1" && result && (
        <>
          <section className="card p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold">{f.name}</h2>
              <span className="text-sm text-text-2">
                First to last step:{" "}
                <span className="font-semibold text-text">{pct(overall?.now ?? null)}</span>
                {overall?.before != null && <> (was {pct(overall.before)})</>} ·{" "}
                {ctx.compareLabel.replace("previous", "vs previous")}
              </span>
            </div>
            <ol className="mt-4 flex flex-col gap-3">
              {result.rows.map((r, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a funnel can repeat a step
                <li key={`${r.label}${i}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium">
                      {i + 1}. {r.label}{" "}
                      <span className="text-xs font-normal text-text-2">{result.sources[i]}</span>
                    </span>
                    <span className="num">
                      {Math.round(r.count).toLocaleString("en")}
                      <span className="ml-2 text-xs text-text-2">
                        before {Math.round(r.previous).toLocaleString("en")}
                      </span>
                    </span>
                  </div>
                  <div className="mt-1 h-2.5 overflow-hidden rounded bg-muted">
                    <div
                      className="h-2.5 rounded bg-brand"
                      style={{ width: `${Math.max(1, (r.count / max) * 100)}%` }}
                    />
                  </div>
                  {r.conversion != null && (
                    <div className="mt-1 text-xs text-text-2">
                      {pct(r.conversion)} of the step before · {pct(r.dropOff)} drop off
                      {r.change != null && (
                        <span
                          className={r.change < 0 ? "text-bad" : r.change > 0 ? "text-good" : ""}
                        >
                          {" "}
                          · {r.change > 0 ? "+" : ""}
                          {r.change} pts vs before
                        </span>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
            <p className="mt-4 text-xs text-text-2">
              {mixed
                ? "These steps come from different tools that can't be joined per person, so this is an aggregate funnel: step counts for the same dates. Time between steps needs per-person data, so it isn't shown."
                : "Step counts for the same dates. Time between steps needs per-person data, so it isn't shown."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`${base}?f=${f.id}&edit=1`} className="btn btn-secondary btn-sm">
                Edit
              </Link>
              <form action={deleteFunnelAction}>
                <input type="hidden" name="projectId" value={p.id} />
                <input type="hidden" name="funnelId" value={f.id} />
                <button type="submit" className="btn btn-ghost btn-sm">
                  Delete
                </button>
              </form>
            </div>
          </section>

          <section className="card p-5">
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="mr-1 text-text-2">First step by</span>
              {["channel", "source", "country", "device"].map((d) => (
                <Link
                  key={d}
                  href={`${base}?f=${f.id}&by=${d}`}
                  className={`rounded-full border px-2.5 py-0.5 text-xs ${sp.by === d ? "border-brand bg-brand/10" : "border-border text-text-2"}`}
                >
                  {d}
                </Link>
              ))}
            </div>
            {sp.by &&
              (split?.length ? (
                <ul className="mt-3 flex flex-col gap-1 text-sm">
                  {split.map((x) => (
                    <li key={x.label} className="flex justify-between">
                      <span>{x.label}</span>
                      <span className="num">{x.value}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-text-2">
                  Splits need the first step to be GA4 visits; later steps come from tools that
                  don't share these dimensions.
                </p>
              ))}
          </section>

          {editing && (
            <section className="card p-5">
              <FunnelBuilder
                projectId={p.id}
                options={options}
                initial={{ id: f.id, name: f.name, steps: f.steps.map(enc) }}
              />
            </section>
          )}
        </>
      )}
    </div>
  );
}
