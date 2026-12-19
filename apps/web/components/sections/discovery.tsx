import { Check, X } from "lucide-react";
import { DiscoverySample } from "@/components/sections/grow";
import {
  Actions,
  Bar,
  Callout,
  Chip,
  Company,
  Delta,
  Legend,
  LineChart,
  Panel,
  StackedArea,
  Sure,
  Table,
  Two,
} from "@/components/viz";
import type { Sample } from "@/lib/sample";
import { discoverySample } from "@/lib/sample-discovery";

function Kpis({
  items,
}: {
  items: { label: string; value: string; pct: number; note: string; better?: "up" | "down" }[];
}) {
  return (
    <section className="card overflow-hidden">
      <div className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
        {items.map((k) => (
          <div key={k.label} className="bg-surface px-5 py-4">
            <div className="text-[13px] font-medium text-text-2">{k.label}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="num text-[28px] font-semibold tracking-tight">{k.value}</span>
              {k.pct !== 0 && <Delta pct={k.pct} better={k.better} />}
            </div>
            <div className="mt-1 text-xs text-text-2">{k.note}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Shares({ rows, color }: { rows: { name: string; share: number }[]; color: string }) {
  return (
    <div>
      {rows.map((r) => (
        <div
          key={r.name}
          className="grid grid-cols-[130px_1fr_44px] items-center gap-2.5 py-1.5 text-sm"
        >
          <span>{r.name}</span>
          <Bar value={r.share} max={Math.max(...rows.map((x) => x.share))} color={color} />
          <span className="num text-right text-text-2">{r.share}%</span>
        </div>
      ))}
    </div>
  );
}

const ASSISTANTS = ["ChatGPT", "Claude", "Gemini", "Perplexity"];

export function DiscoveryTabs({
  s,
  projectId,
  tab,
}: {
  s: Sample;
  projectId: string;
  tab?: string;
}) {
  if (tab === "overview" || tab === "mentions" || !tab)
    return <DiscoverySample s={s} projectId={projectId} tab={tab ?? "overview"} />;
  const v = discoverySample(s);

  if (tab === "traffic") {
    const t = v.traffic;
    return (
      <>
        <section className="card mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-[13px]">
          <b className="text-sm">One number from all your tools</b>
          {t.merged.map((m) => (
            <span
              key={m.tool}
              className={`inline-flex items-center gap-1.5 ${m.used ? "" : "text-text-2"}`}
            >
              {m.used ? <Check size={13} className="text-good" /> : <X size={13} />}
              <b className="font-medium">{m.tool}</b>
              <span className="text-text-2">· {m.role}</span>
            </span>
          ))}
        </section>
        <Kpis items={t.kpis} />
        <Panel
          className="mt-4"
          title="Visitors per day, by channel"
          sub="Each visitor counted once, whichever tool saw them"
          right={<Sure kind="Exact" />}
        >
          <Legend items={t.channels.map((c) => ({ label: c.name, color: c.color }))} />
          <StackedArea
            series={t.channels}
            xLabels={v.axis}
            height={220}
            label="Visitors per day by channel"
          />
        </Panel>
        <Panel className="mt-4" title="Channels" sub="Last 28 days vs the 28 before">
          <Table
            head={["Channel", "Visitors", "Change", "Engaged", "Signups", "Signup rate"]}
            widths={[26, 14, 14, 14, 14, 18]}
            rows={t.table.map((r) => [
              <span key="n" className="inline-flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ background: t.channels.find((c) => c.name === r.name)?.color }}
                />
                {r.name}
              </span>,
              r.visits,
              <Delta key="d" pct={r.pct} />,
              r.engaged,
              r.signups,
              r.rate,
            ])}
          />
        </Panel>
        <Two>
          <Panel title="Top referring sites" sub="Where linked visitors came from">
            <Table
              head={["Site", "Visitors", "What"]}
              widths={[44, 20, 36]}
              rows={t.referrers.map((r) => [
                r.site,
                r.visits,
                <span key="w" className="text-text-2">
                  {r.note}
                </span>,
              ])}
            />
          </Panel>
          <Panel title="Landing pages" sub="First page of the visit">
            <Table
              head={["Page", "Visitors", "Signups"]}
              widths={[56, 22, 22]}
              rows={t.pages.map((p) => [
                <span key="p" className="font-mono text-xs">
                  {p.path}
                </span>,
                p.visits,
                p.signups,
              ])}
            />
          </Panel>
        </Two>
        <Two>
          <Panel title="Countries" sub="Share of visitors">
            <Shares rows={t.countries} color="#2563EB" />
          </Panel>
          <Panel title="Devices" sub="Share of visitors">
            <Shares rows={t.devices} color="#0D9488" />
            <Callout>
              Phones bring 27% of visitors but only 15% of signups. Check the sign-up form on a
              phone.
            </Callout>
          </Panel>
        </Two>
        <Actions
          projectId={projectId}
          rows={[
            {
              text: "Win back Google: refresh “Stripe MRR explained”",
              effect: "Search lost about 4,100 visits after Google's update",
            },
            {
              text: "Post in the Reddit threads that send you visitors",
              effect: "Reddit visitors engage 57% of the time",
            },
            { text: "Fix the sign-up form on phones", effect: "27% of visitors, 15% of signups" },
          ]}
        />
      </>
    );
  }

  if (tab === "search") {
    const q = v.search;
    const maxPos = Math.max(...q.positions.flatMap((p) => [p.now, p.before]));
    return (
      <>
        <Kpis items={q.kpis} />
        <Two cols="lg:grid-cols-[1.3fr_1fr]">
          <Panel
            title="Clicks and impressions from Google"
            sub="Search Console · per day"
            right={<Sure kind="Exact" />}
          >
            <Legend
              items={[
                { label: "Clicks", color: "var(--brand)" },
                { label: "Impressions ÷ 40", color: "#94A3B8" },
              ]}
            />
            <LineChart
              series={[
                { values: q.impressions.map((x) => x / 40), color: "#94A3B8" },
                { values: q.clicks, color: "var(--brand)", area: true },
              ]}
              height={180}
              yLabels={["1.0k", "0.6k", "0.3k", "0"]}
              xLabels={v.axis}
              markers={[{ pos: 20 / 27, text: "Google update" }]}
              label="Clicks and impressions per day"
            />
          </Panel>
          <Panel
            title="Where you rank"
            sub="Number of searches by Google position · now vs a month ago"
          >
            {q.positions.map((p) => (
              <div
                key={p.bucket}
                className="grid grid-cols-[56px_1fr_70px] items-center gap-2.5 py-1.5 text-sm"
              >
                <span className="text-text-2">#{p.bucket}</span>
                <div className="flex flex-col gap-1">
                  <Bar value={p.now} max={maxPos} color="var(--brand)" height={9} />
                  <Bar value={p.before} max={maxPos} color="var(--border-strong)" height={5} />
                </div>
                <span className="num text-right">
                  <b>{p.now}</b>{" "}
                  <span className="text-xs text-text-2">
                    ({p.now - p.before >= 0 ? "+" : ""}
                    {p.now - p.before})
                  </span>
                </span>
              </div>
            ))}
            <Callout tone="warn">
              You dropped out of the top 10 on 8 searches, mostly after Google's update.
            </Callout>
          </Panel>
        </Two>
        <Panel
          className="mt-4"
          title="Your searches"
          sub="Position now vs 4 weeks ago · biggest first"
        >
          <Table
            head={["Search", "Searches / mo", "Position", "4 weeks ago", "Clicks"]}
            widths={[36, 16, 16, 16, 16]}
            rows={q.keywords.map((k) => [
              k.kw,
              k.volume,
              <Chip key="p" tone={k.tone}>
                #{k.pos}
              </Chip>,
              `#${k.was}`,
              k.clicks,
            ])}
          />
        </Panel>
        <Panel className="mt-4" title="Pages that get search clicks" sub="Search Console">
          <Table
            head={["Page", "Clicks", "Change", "Searches it ranks for"]}
            widths={[46, 16, 16, 22]}
            rows={q.pages.map((p) => [
              <span key="p" className="font-mono text-xs">
                {p.path}
              </span>,
              p.clicks,
              <Delta key="d" pct={p.pct} />,
              p.kws,
            ])}
          />
          <Callout tone="warn">{q.cannibal}</Callout>
        </Panel>
        <Actions
          projectId={projectId}
          rows={[
            {
              text: "Refresh “Stripe MRR explained” with 2026 numbers and a calculator",
              effect: "Back to #4 would return ~4,100 visits a month",
            },
            { text: "Merge /docs/metrics into the MRR post", effect: "Two pages split one search" },
            {
              text: "Write for “mrr formula” (#12 now)",
              effect: "1,600 searches a month; page 1 is close",
            },
          ]}
        />
      </>
    );
  }

  if (tab === "ai") {
    const a = v.ai;
    return (
      <>
        <Kpis items={a.kpis} />
        <Panel
          className="mt-4"
          title="What AI assistants say"
          sub="20 buyer questions checked every week · ✓ = you're named in the answer"
          right={<Sure kind="Sampled" />}
        >
          <Table
            head={["Question", ...ASSISTANTS, "Named first"]}
            widths={[34, 12, 12, 12, 12, 18]}
            rows={a.prompts.map((p) => [
              p.prompt,
              ...ASSISTANTS.map((name, i) =>
                p.you[i] ? (
                  <Check key={name} size={15} className="ml-auto text-good" aria-label="Named" />
                ) : (
                  <X
                    key={name}
                    size={15}
                    className="ml-auto text-text-2/50"
                    aria-label="Not named"
                  />
                ),
              ),
              p.top === "Acme" ? (
                <Chip key="t" tone="good">
                  You
                </Chip>
              ) : (
                p.top
              ),
            ])}
          />
        </Panel>
        <Panel
          className="mt-4"
          title="Pages AI answers cite"
          sub="Sources the assistants link to for these questions"
        >
          <Table
            head={["Page", "Times cited", "Whose"]}
            widths={[56, 18, 26]}
            rows={a.cited.map((c) => [
              <span key="s" className="font-mono text-xs">
                {c.source}
              </span>,
              c.times,
              c.who.startsWith("Acme") || ["Metricly", "Growthboard"].includes(c.who) ? (
                <Company key="w" name={c.who} />
              ) : (
                c.who
              ),
            ])}
          />
          <Callout>
            Assistants cite how-to guides and comparison pages. Your MRR guide already gets cited; a
            comparison page is the gap.
          </Callout>
        </Panel>
        <Actions
          projectId={projectId}
          rows={[
            {
              text: "Publish “Acme vs Metricly” and “Acme vs Growthboard”",
              effect: "Assistants cite comparison pages for “alternative” questions",
            },
            {
              text: "Add a plain FAQ to /pricing",
              effect: "Short, quotable answers get picked up",
            },
            {
              text: "Get listed on zapier.com's “best analytics tools”",
              effect: "Cited 4 times; lists both rivals",
            },
          ]}
        />
      </>
    );
  }

  // Backlinks
  const b = v.backlinks;
  const maxGained = Math.max(...b.weeks.map((w) => w.gained));
  const maxLost = Math.max(...b.weeks.map((w) => w.lost));
  return (
    <>
      <Kpis items={b.kpis} />
      <Two cols="lg:grid-cols-[1.3fr_1fr]">
        <Panel
          title="Sites linking to you: gained and lost"
          sub="Per week · new referring domains vs lost ones"
          right={<Sure kind="Estimate" />}
        >
          <div className="flex h-[180px] flex-col">
            <div className="flex items-end gap-2" style={{ flex: maxGained }}>
              {b.weeks.map((w) => (
                <div key={w.label} className="flex h-full flex-1 items-end justify-center">
                  <div
                    className="w-3/5 rounded-t bg-good/80"
                    style={{ height: `${(w.gained / maxGained) * 100}%` }}
                    title={`+${w.gained}`}
                  />
                </div>
              ))}
            </div>
            <div className="h-px bg-text-2/50" />
            <div className="flex items-start gap-2" style={{ flex: maxLost }}>
              {b.weeks.map((w) => (
                <div key={w.label} className="flex h-full flex-1 items-start justify-center">
                  <div
                    className="w-3/5 rounded-b bg-bad/70"
                    style={{ height: `${(w.lost / maxLost) * 100}%` }}
                    title={`−${w.lost}`}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-text-2">
            <span>{b.weeks[0]?.label}</span>
            <span>{b.weeks.at(-1)?.label}</span>
          </div>
          <Legend
            items={[
              { label: "Gained", color: "var(--good)" },
              { label: "Lost", color: "var(--bad)" },
            ]}
          />
        </Panel>
        <Panel title="You vs competitors" sub="Sites linking to each · authority score">
          {b.compare.map((c) => (
            <div
              key={c.name}
              className="grid grid-cols-[130px_1fr_90px] items-center gap-2.5 py-2 text-sm"
            >
              <Company name={c.name} />
              <Bar
                value={c.domains}
                max={1300}
                color={c.name.endsWith("(you)") ? "var(--brand)" : "#94A3B8"}
              />
              <span className="num text-right">
                {c.domains.toLocaleString("en-US")}{" "}
                <span className="text-xs text-text-2">· AS {c.authority}</span>
              </span>
            </div>
          ))}
        </Panel>
      </Two>
      <Two>
        <Panel title="Strongest sites linking to you" sub="By authority">
          <Table
            head={["Site", "Authority", "Links", "Since", "Type"]}
            widths={[36, 16, 12, 18, 18]}
            rows={b.domains.map((x) => [
              x.site,
              x.authority,
              x.links,
              x.first,
              <Chip key="t" tone={x.type === "Follow" ? "good" : "neutral"}>
                {x.type}
              </Chip>,
            ])}
          />
        </Panel>
        <Panel title="New and lost links" sub="Last 30 days">
          {b.changes.map((c) => (
            <div
              key={c.site + c.kind}
              className="flex items-center gap-3 border-t border-border py-2.5 text-sm"
            >
              <Chip tone={c.kind === "New" ? "good" : "bad"}>{c.kind}</Chip>
              <span className="flex-1">
                {c.site}
                <span className="block font-mono text-xs text-text-2">→ {c.page}</span>
              </span>
              <span className="text-xs text-text-2">{c.when}</span>
            </div>
          ))}
        </Panel>
      </Two>
      <Two cols="lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Link gap" sub="Strong sites that link to your competitors but not to you">
          <Table
            head={["Site", "Authority", "Links to"]}
            widths={[34, 16, 50]}
            rows={b.gap.map((g) => [
              g.site,
              g.authority,
              <span key="l" className="inline-flex flex-wrap justify-end gap-2">
                {g.links.map((n) => (
                  <Company key={n} name={n} />
                ))}
              </span>,
            ])}
          />
        </Panel>
        <Panel title="Anchor text" sub="The words other sites use to link to you">
          <Shares rows={b.anchors.map((x) => ({ name: x.text, share: x.share }))} color="#D97706" />
        </Panel>
      </Two>
      <Actions
        projectId={projectId}
        rows={[
          {
            text: "Pitch zapier.com's “best analytics tools” list",
            effect: "Authority 93; links to both rivals",
          },
          {
            text: "Ask medium.com/@growthnotes to restore the lost link",
            effect: "It pointed at /pricing",
          },
          { text: "Submit to saashub.com", effect: "Free listing; links to all 3 rivals" },
        ]}
      />
    </>
  );
}
