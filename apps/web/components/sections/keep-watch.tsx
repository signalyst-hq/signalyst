import { AlertTriangle, Check } from "lucide-react";
import Link from "next/link";
import {
  Actions,
  Answer,
  Bar,
  Callout,
  Chip,
  COMPANY_COLOR,
  Company,
  Delta,
  Heading,
  Legend,
  LineChart,
  Panel,
  Sure,
  Table,
  TONE_COLOR,
  Two,
  tint,
} from "@/components/viz";
import type { Sample } from "@/lib/sample";

const COHORT_MONTHS = [0, 1, 2, 3, 4, 5];
const DAYS_28 = Array.from({ length: 28 }, (_, i) => i);

function companyColor(name: string) {
  return COMPANY_COLOR[name.endsWith("(you)") ? "you" : name] ?? "var(--text-2)";
}

function KpiStrip({
  items,
}: {
  items: { label: string; value: string; pct: number; better?: "up" | "down"; note: string }[];
}) {
  return (
    <section className="card mt-4 overflow-hidden">
      <div className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
        {items.map((k) => (
          <div key={k.label} className="bg-surface px-5 py-4">
            <div className="text-[13px] font-medium text-text-2">{k.label}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="num text-[28px] font-semibold tracking-tight">{k.value}</span>
              <Delta pct={k.pct} better={k.better} />
            </div>
            <div className="mt-1 text-xs text-text-2">{k.note}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

// =================== Revenue ===================
export function MrrBridge({ s }: { s: Sample }) {
  const rows = s.revenue.bridge;
  const net = rows.reduce((a, r) => a + r.value, 0);
  const max = Math.max(...rows.map((r) => Math.abs(r.value)));
  const line = (
    label: React.ReactNode,
    value: number,
    note: string,
    color: string,
    bold = false,
  ) => (
    <div className="grid grid-cols-[120px_1fr_1fr_minmax(150px,220px)] items-center py-1.5">
      <span className={`text-sm ${bold ? "font-semibold" : ""}`}>{label}</span>
      <div className="flex h-[22px] justify-end border-r border-text-2">
        {value < 0 && (
          <div
            className="h-full rounded-l-md opacity-80"
            style={{ width: `${(Math.abs(value) / max) * 100}%`, background: color }}
          />
        )}
      </div>
      <div className="h-[22px]">
        {value > 0 && (
          <div
            className="h-full rounded-r-md opacity-80"
            style={{ width: `${(value / max) * 100}%`, background: color }}
          />
        )}
      </div>
      <span className="pl-3 text-[13px]">
        <b style={{ color }}>
          {value > 0 ? "+" : "−"}${Math.abs(value).toLocaleString("en-US")}
        </b>{" "}
        <span className="text-text-2">{note}</span>
      </span>
    </div>
  );
  return (
    <div>
      {rows.map((r) => line(r.label, r.value, r.note, r.value > 0 ? "var(--good)" : "var(--bad)"))}
      <div className="mt-1.5 border-t border-border pt-1">
        {line("Net change", net, "$18.02k → $18.40k", "var(--brand)", true)}
      </div>
    </div>
  );
}

export function RevenueSample({
  s,
  projectId,
  tab = "overview",
}: {
  s: Sample;
  projectId: string;
  tab?: string;
}) {
  const on = (...t: string[]) => t.includes(tab);
  const r = s.revenue;
  return (
    <>
      {on("overview") && (
        <Answer
          tone="good"
          title="MRR grew 2.1% to $18.4k. The new price holds."
          sub="But 6 accounts worth $890 a month show signs of leaving, 2 of them since the checkout error."
        />
      )}
      {on("overview") && (
        <KpiStrip
          items={[
            { label: "MRR", value: "$18.4k", pct: 2.1, note: "vs previous 28 days" },
            { label: "Paying customers", value: "354", pct: 7, note: "vs previous 28 days" },
            {
              label: "Revenue churn",
              value: "5.5%",
              pct: 4,
              better: "down",
              note: "cancelled + downgrades, monthly",
            },
            { label: "At risk", value: "$890/mo", pct: 48, better: "down", note: "6 accounts" },
          ]}
        />
      )}
      {on("overview") && (
        <Two>
          <Panel title="What moved MRR" sub="Last 28 days · Stripe" right={<Sure kind="Exact" />}>
            <MrrBridge s={s} />
          </Panel>
          <Panel title="MRR" sub="Daily">
            <LineChart
              series={[{ values: r.mrr, color: "var(--brand)", area: true }]}
              min={17800}
              yLabels={["$18.46k", "$18.24k", "$18.02k", "$17.8k"]}
              xLabels={r.mrrAxis}
              markers={[{ pos: r.pricingPos, text: "New price $58" }]}
              label="MRR, last 28 days"
            />
          </Panel>
        </Two>
      )}
      {on("customers") && (
        <Panel
          className="mt-4"
          title="Customers likely to leave"
          sub="Stripe + Amplitude + support + Health, joined by account"
          right={<b className="text-sm">$890/mo at risk</b>}
        >
          {r.atRisk.map((a) => (
            <div key={a.name} className="flex items-center gap-3 border-t border-border py-2.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: TONE_COLOR[a.tone] }}
              />
              <div className="min-w-0 flex-1">
                <b className="text-sm">{a.name}</b>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {a.signals.map((sig) => (
                    <span key={sig} className="rounded-md bg-muted px-1.5 py-0.5 text-xs">
                      {sig}
                    </span>
                  ))}
                </div>
              </div>
              <b className="num text-sm">${a.mrr}/mo</b>
              <Link
                href={`/p/${projectId}/ask?q=${encodeURIComponent(`Draft a short, friendly email to ${a.name} about: ${a.signals.join("; ")}`)}`}
                className="whitespace-nowrap text-[13px] text-brand hover:underline"
              >
                Draft email
              </Link>
            </div>
          ))}
        </Panel>
      )}
      {on("retention") && (
        <Two cols="lg:grid-cols-[1.1fr_1fr]">
          <Panel title="Do customers stay?" sub="Share still paying, by month they started">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  {["Started", "Month 0", "1", "2", "3", "4", "5"].map((h) => (
                    <th
                      key={h}
                      className="w-[14%] p-1.5 text-center text-xs font-medium text-text-2"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.cohorts.map((c) => (
                  <tr key={c.start}>
                    <th scope="row" className="py-0.5 pr-2 text-left text-[13px] font-medium">
                      {c.start}
                    </th>
                    {COHORT_MONTHS.map((m) => {
                      const v = c.kept[m];
                      if (v === undefined) return <td key={m} />;
                      const a = (v - 70) / 30;
                      return (
                        <td key={m} className="p-0.5">
                          <div
                            className="num rounded-md py-2 text-center text-[13px] font-semibold"
                            style={{
                              background: tint("var(--brand)", Math.round(12 + a * 75)),
                              color: a > 0.55 ? "var(--on-brand)" : "var(--text)",
                            }}
                          >
                            {v}%
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <Callout tone="good">
              Customers who joined after the October onboarding change stay longer: 91% after month
              1, up from 86–88%.
            </Callout>
          </Panel>
          <Panel title="Cancellations per week" sub="And what was happening at the time">
            <div className="flex gap-1.5">
              {r.cancels.map((w, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: one bar per week
                <div key={i} className="flex h-32 flex-1 items-end">
                  <div
                    className="w-full rounded-t"
                    style={{
                      height: `${(w / 8) * 100}%`,
                      background: r.cancelsHot.includes(i) ? "var(--bad)" : "var(--border-strong)",
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-text-2">
              {r.cancelsAxis.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Chip>4 of 7 said “too expensive”, the week before your price change</Chip>
              <Chip tone="bad">Last week: 3 of 6 came after the checkout error</Chip>
            </div>
          </Panel>
        </Two>
      )}
      {on("overview") && (
        <Actions
          projectId={projectId}
          rows={[
            {
              text: "Email Brightlane and Northpeak today",
              effect: "$470 a month; both hit the checkout error or a failed card",
            },
            { text: "Retry the 21 failed payments in Stripe", effect: "Recovers about $1,200" },
            { text: "Keep the $58 price", effect: "Revenue per customer up, cancellations flat" },
          ]}
        />
      )}
      {on("customers") && (
        <Panel
          className="mt-4"
          title="Latest changes in revenue"
          sub="New, upgrades, downgrades, cancellations · Stripe"
        >
          {r.movements.map((m, i) => (
            <div
              key={`${m.name}-${m.kind}`}
              className={`flex items-center gap-3 py-2.5 text-sm ${i ? "border-t border-border" : ""}`}
            >
              <span className="w-14 shrink-0 text-xs text-text-2">{m.when}</span>
              <b className="flex-1 font-medium">{m.name}</b>
              <Chip tone={m.tone}>{m.kind}</Chip>
              <b className="num w-20 text-right" style={{ color: TONE_COLOR[m.tone] }}>
                {m.amount > 0 ? "+" : "−"}${Math.abs(m.amount)}/mo
              </b>
            </div>
          ))}
        </Panel>
      )}
      {on("retention") && (
        <Panel
          className="mt-4"
          title="Why they cancel"
          sub="Cancellation answers and support tickets · last 90 days, priced in MRR"
        >
          {r.reasons.map((x) => (
            <div
              key={x.reason}
              className="grid grid-cols-[minmax(0,220px)_1fr_120px] items-center gap-3 border-t border-border py-2.5 text-sm"
            >
              <span>
                {x.reason}
                {x.note && <span className="block text-xs text-text-2">{x.note}</span>}
              </span>
              <Bar value={x.mrr} max={400} color="var(--bad)" />
              <span className="num text-right">
                <b>${x.mrr}/mo</b> <span className="text-xs text-text-2">· {x.count}</span>
              </span>
            </div>
          ))}
        </Panel>
      )}
    </>
  );
}

// =================== Health ===================
export function StatusStrip({ s }: { s: Sample }) {
  return (
    <div>
      {s.health.services.map((sv) => (
        <div key={sv.name} className="flex items-center gap-3 py-1.5">
          <span className="w-24 shrink-0 text-sm">{sv.name}</span>
          <div
            role="img"
            aria-label={`${sv.name}: 28-day status`}
            className="flex flex-1 gap-[3px]"
          >
            {DAYS_28.map((day) => {
              const bad = sv.bad !== null && day >= sv.bad;
              const warn = sv.warn !== null && day >= sv.warn;
              return (
                <span
                  key={day}
                  className="h-6 flex-1 rounded-[3px]"
                  style={{
                    background: bad ? "var(--bad)" : warn ? "var(--warn)" : tint("var(--good)", 55),
                  }}
                />
              );
            })}
          </div>
          <span className="hidden w-52 shrink-0 text-[13px] text-text-2 md:block">{sv.note}</span>
        </div>
      ))}
      <div className="mt-1 flex justify-between pl-[108px] text-[11px] text-text-2 md:pr-[220px]">
        <span>{s.health.statusAxis[0]}</span>
        <span>{s.health.statusAxis[1]}</span>
      </div>
    </div>
  );
}

export function HealthSample({
  s,
  projectId,
  tab = "overview",
}: {
  s: Sample;
  projectId: string;
  tab?: string;
}) {
  const on = (...t: string[]) => t.includes(tab);
  const h = s.health;
  const maxErr = Math.max(...h.errors) * 1.1;
  return (
    <>
      {on("overview") && (
        <Answer
          tone="bad"
          title={`Checkout has failed for some people since the ${s.events.deploy} deploy. It has cost about 11 trials.`}
          sub="That's about $570 a month of revenue at risk. Fix this first; the rest can wait a week."
        />
      )}
      {on("overview") && (
        <section className="mt-5">
          <Heading>Problems, by what they cost you</Heading>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {h.problems.map((p) => {
              const c = TONE_COLOR[p.tone];
              return (
                <div
                  key={p.title}
                  className="card flex flex-col border-t-[3px] px-4 py-3.5"
                  style={{ borderTopColor: c }}
                >
                  <b className="text-sm">{p.title}</b>
                  <div className="mt-1 min-h-8 text-xs text-text-2">{p.detail}</div>
                  <div className="mt-2.5 flex gap-5">
                    <div>
                      <div className="text-[22px] font-bold" style={{ color: c }}>
                        {p.a}
                      </div>
                      <div className="text-xs text-text-2">{p.an}</div>
                    </div>
                    {p.b && (
                      <div>
                        <div className="text-[22px] font-bold">{p.b}</div>
                        <div className="text-xs text-text-2">{p.bn}</div>
                      </div>
                    )}
                  </div>
                  <div className="mt-auto pt-2.5 text-[11px] text-text-2">{p.src}</div>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {on("overview") && (
        <Panel
          className="mt-4"
          title="Last 28 days, service by service"
          sub="Green: fine · amber: slow or filling up · red: failing"
        >
          <StatusStrip s={s} />
        </Panel>
      )}
      {on("errors") && (
        <Two cols="lg:grid-cols-[1.25fr_1fr]">
          <Panel title="Errors and completed checkouts" sub="Sentry + Stripe · last 14 days">
            <Legend
              items={[
                { label: "Errors per day (Sentry)", color: "var(--border-strong)" },
                { label: "Completed checkouts (Stripe)", color: "var(--good)" },
              ]}
            />
            <div className="relative flex h-[170px] items-end gap-1 border-b border-border">
              {h.errors.map((e, i) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: one bar per day
                  key={i}
                  className="flex-1 rounded-t-[3px]"
                  style={{
                    height: `${(e / maxErr) * 100}%`,
                    background: i >= 11 ? "var(--bad)" : "var(--border-strong)",
                  }}
                />
              ))}
              <svg
                aria-hidden="true"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full"
              >
                <polyline
                  points={h.checkouts
                    .map(
                      (v, i) => `${((i + 0.5) / h.checkouts.length) * 100},${100 - (v / 26) * 100}`,
                    )
                    .join(" ")}
                  fill="none"
                  stroke="var(--good)"
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </div>
            <div className="mt-2 text-[13px] text-text-2">
              ◆ {s.events.deploy} · deploy v2.14.0 · completed checkouts fell from ~21 to ~16 a day
              the same day
            </div>
          </Panel>
          <Panel
            title="Where in the funnel errors happen"
            sub="Sentry errors matched to Amplitude steps"
          >
            <div className="mb-1 text-xs text-text-2">
              Share of visits to each step that hit an error
            </div>
            {h.steps.map((st) => {
              const bad = st.pct > 5;
              return (
                <div
                  key={st.name}
                  className="grid grid-cols-[120px_1fr_52px] items-center gap-2.5 border-t border-border py-2 text-sm"
                >
                  <span className={bad ? "font-semibold" : ""}>{st.name}</span>
                  <Bar value={st.pct} max={15} color={bad ? "var(--bad)" : "var(--good)"} />
                  <b className="num text-right" style={{ color: bad ? "var(--bad)" : undefined }}>
                    {st.pct}%
                  </b>
                </div>
              );
            })}
            <Callout tone="bad">
              Only checkout is out of the ordinary. One error type causes 96% of it.
            </Callout>
          </Panel>
        </Two>
      )}
      {on("speed") && (
        <div className="mt-4">
          <Panel
            title="Speed on phones, you vs competitors"
            sub="Chrome UX Report · real visitors, last 28 days"
            right={<Sure kind="Exact" />}
          >
            <Table
              head={[
                "Company",
                "Loads (LCP)",
                "Responds (INP)",
                "Stays still (CLS)",
                "Up, 30 days",
              ]}
              widths={[28, 18, 18, 18, 18]}
              rows={h.vitals.map((v) => [
                <Company key="c" name={v.name} />,
                <Chip key="l" tone={v.lcp[1]}>
                  {v.lcp[0]}
                </Chip>,
                <Chip key="i" tone={v.inp[1]}>
                  {v.inp[0]}
                </Chip>,
                <Chip key="s" tone={v.cls[1]}>
                  {v.cls[0]}
                </Chip>,
                v.up,
              ])}
            />
          </Panel>
        </div>
      )}
      {on("overview") && (
        <div className="mt-4">
          <Panel title="Basics checklist" sub="Checked every day">
            {h.checklist.map((c) => (
              <div
                key={c.name}
                className="flex items-center gap-2.5 border-t border-border py-2 text-sm"
              >
                <span style={{ color: TONE_COLOR[c.tone] }}>
                  {c.tone === "good" ? <Check size={15} /> : <AlertTriangle size={15} />}
                </span>
                <span className="flex-1">{c.name}</span>
                <span className="text-[13px] text-text-2">{c.note}</span>
              </div>
            ))}
          </Panel>
        </div>
      )}
      {on("overview") && (
        <Actions
          projectId={projectId}
          rows={[
            {
              text: "Roll back v2.14.0 or fix /checkout",
              effect: "Stops the trial and payment losses",
            },
            {
              text: "Add a DMARC record to acme.dev",
              effect: "5 minutes; more signup emails reach the inbox",
            },
            {
              text: "Compress the images on /features",
              effect: "Brings it under 2.5 s; ~40 more signups a month",
            },
          ]}
        />
      )}
      {on("errors") && (
        <Panel
          className="mt-4"
          title="Errors, worst first"
          sub="Sentry · grouped by error, with the funnel step it hits"
        >
          <Table
            head={["Error", "Step", "Last 14 days", "First seen", "Status"]}
            widths={[40, 16, 14, 14, 16]}
            rows={h.errorsList.map((e) => [
              <span key="t" className="font-mono text-xs">
                {e.title}
                <span className="block font-sans text-text-2">{e.where}</span>
              </span>,
              e.step,
              e.count,
              e.first,
              <Chip key="s" tone={e.tone}>
                {e.status}
              </Chip>,
            ])}
          />
        </Panel>
      )}
      {on("speed") && (
        <Panel
          className="mt-4"
          title="Pages that would gain the most"
          sub="Slow pages ranked by visits × how much faster they could be"
        >
          <Table
            head={["Page", "Loads in", "Visits / 28 days", "Likely gain"]}
            widths={[40, 16, 20, 24]}
            rows={h.slowPages.map((p) => [
              <span key="p" className="font-mono text-xs">
                {p.path}
              </span>,
              p.lcp,
              p.visits,
              p.gain,
            ])}
          />
        </Panel>
      )}
    </>
  );
}

// =================== Competitors ===================
export function PositionMap({ s }: { s: Sample }) {
  const W = 560;
  const H = 330;
  const l = 50;
  const r = 540;
  const t = 30;
  const b = 280;
  const x = (p: number) => l + ((p - 15) / 50) * (r - l);
  const y = (v: number) => b - ((v - 40) / 50) * (b - t);
  return (
    <svg
      role="img"
      aria-label="Entry price against visibility score; bubble size is estimated visits"
      viewBox={`0 0 ${W} ${H + 20}`}
      className="block w-full"
    >
      <defs>
        <marker
          id="pm-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M0 0 10 5 0 10z" fill="var(--text-2)" />
        </marker>
      </defs>
      {[40, 60, 80].map((v) => (
        <g key={v}>
          <line x1={l} x2={r} y1={y(v)} y2={y(v)} stroke="var(--border)" />
          <text x={l - 8} y={y(v) + 4} textAnchor="end" fontSize="13" fill="var(--text-2)">
            {v}
          </text>
        </g>
      ))}
      {[20, 30, 40, 50, 60].map((p) => (
        <text key={p} x={x(p)} y={b + 20} textAnchor="middle" fontSize="13" fill="var(--text-2)">
          ${p}
        </text>
      ))}
      <text x={l + 4} y={t - 10} fontSize="12" fontWeight="600" fill="var(--good)">
        ↖ cheap and easy to find
      </text>
      <circle
        cx={x(49)}
        cy={y(78)}
        r="7"
        fill="none"
        stroke="var(--text-2)"
        strokeDasharray="3 3"
      />
      <text x={x(49)} y={y(78) - 13} textAnchor="middle" fontSize="12" fill="var(--text-2)">
        Metricly before its price cut
      </text>
      <line
        x1={x(49) - 9}
        y1={y(78)}
        x2={x(29) + 30}
        y2={y(78)}
        stroke="var(--text-2)"
        strokeDasharray="4 3"
        markerEnd="url(#pm-arrow)"
      />
      {s.competitors.map.map((c) => {
        const rad = 8 + (c.visits / 125) * 18;
        const you = c.name.endsWith("(you)");
        const [tx, ty, anchor] =
          c.label === "below"
            ? [x(c.price), y(c.score) + rad + 16, "middle"]
            : c.label === "left"
              ? [x(c.price) - rad - 6, y(c.score) + 5, "end"]
              : [x(c.price) + rad + 6, y(c.score) + 5, "start"];
        return (
          <g key={c.name}>
            <circle
              cx={x(c.price)}
              cy={y(c.score)}
              r={rad}
              fill={companyColor(c.name)}
              fillOpacity={you ? 0.9 : 0.35}
              stroke={companyColor(c.name)}
            />
            <text
              x={tx}
              y={ty}
              textAnchor={anchor as "middle" | "end" | "start"}
              fontSize="14"
              fontWeight={you ? 700 : 600}
              fill="var(--text)"
            >
              {c.name}
            </text>
          </g>
        );
      })}
      <text x={(l + r) / 2} y={H + 14} textAnchor="middle" fontSize="13" fill="var(--text-2)">
        Cheapest paid plan →
      </text>
      <text
        x="12"
        y={(t + b) / 2}
        fontSize="13"
        fill="var(--text-2)"
        transform={`rotate(-90 12 ${(t + b) / 2})`}
        textAnchor="middle"
      >
        Visibility score →
      </text>
    </svg>
  );
}

// =================== Impact ===================
const LANES = [
  { lane: "You", color: "var(--brand)" },
  { lane: "Competitors", color: "#C2410C" },
  { lane: "Outside", color: "#0D9488" },
];

function laneColor(lane: string) {
  return LANES.find((l) => l.lane === lane)?.color ?? "var(--text-2)";
}

export function ImpactSample({
  s,
  projectId,
  tab = "overview",
}: {
  s: Sample;
  projectId: string;
  tab?: string;
}) {
  const on = (...t: string[]) => t.includes(tab);
  const im = s.impact;
  const L = im.launches;
  return (
    <>
      {on("overview") && (
        <Answer
          tone="good"
          title="Your Hacker News thread was the best thing this quarter. The Product Hunt launch mostly brought people who didn't pay."
          sub={`Two events are hurting now: the ${s.events.deploy} deploy and Google's ${s.events.googleUpdate} update.`}
        />
      )}
      {on("timeline") && (
        <Panel
          className="mt-4"
          title="Signups and everything that happened"
          sub="Last 60 days · your events, competitors' moves, outside events"
          right={
            <Link
              href={`/p/${projectId}/ask?q=${encodeURIComponent("I want to mark an event to measure. Ask me what happened and when.")}`}
              className="btn btn-primary btn-sm"
            >
              + Mark an event
            </Link>
          }
        >
          <LineChart
            series={[{ values: im.signups60, color: "var(--brand)", area: true }]}
            height={170}
            yLabels={["165", "110", "55", "0"]}
            xLabels={im.axis}
            label="Signups per day, last 60 days"
          />
          <div className="mt-2.5">
            {LANES.map((ln) => (
              <div
                key={ln.lane}
                className="flex h-[30px] items-center gap-2 border-t border-border"
              >
                <span className="w-12 shrink-0" />
                <div className="relative h-full flex-1">
                  <span
                    className="absolute top-1/2 left-0 -translate-y-1/2 text-[11px] font-semibold"
                    style={{ color: ln.color }}
                  >
                    {ln.lane}
                  </span>
                  {im.events
                    .filter((e) => e.lane === ln.lane)
                    .map((e) => (
                      <span
                        key={e.n}
                        title={`${e.title} · ${e.date}`}
                        className="absolute top-1/2 flex h-[22px] w-[22px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[11px] font-bold text-white ring-[3px] ring-surface"
                        style={{ left: `${e.pos * 100}%`, background: ln.color }}
                      >
                        {e.n}
                      </span>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {on("overview") && (
        <Panel
          className="mt-4"
          title="Scorecard"
          sub="Measured 14 days before vs 14 days after, compared with a normal fortnight · likely effect, not proof"
        >
          <Table
            head={[
              "What happened",
              "Visits and signups",
              "Paying customers and money",
              "Verdict",
              "Confidence",
            ]}
            widths={[28, 26, 24, 11, 11]}
            rows={im.events.map((e) => [
              <span key="t" className="inline-flex items-center gap-2">
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                  style={{ background: laneColor(e.lane) }}
                >
                  {e.n}
                </span>
                <span>
                  <b className="font-semibold">{e.title}</b>
                  <span className="block text-xs text-text-2">
                    {e.lane} · {e.date}
                  </span>
                </span>
              </span>,
              e.mid,
              e.money,
              <Chip key="v" tone={e.tone}>
                {e.verdict}
              </Chip>,
              <span key="c" className="text-[13px] text-text-2">
                {e.confidence}
              </span>,
            ])}
          />
        </Panel>
      )}
      {on("launches") && (
        <Two cols="lg:grid-cols-[1.2fr_1fr]">
          <Panel title="Launch vs launch" sub="Visitors followed to Stripe">
            <div className="mb-1 grid grid-cols-[1fr_90px_1fr] gap-2.5 text-[13px] font-semibold">
              <span className="text-right">{L.a.title}</span>
              <span />
              <span>{L.b.title}</span>
            </div>
            {L.rows.map((r) => {
              const max = Math.max(r.a, r.b);
              return (
                <div
                  key={r.label}
                  className="grid grid-cols-[1fr_90px_1fr] items-center gap-2.5 py-2"
                >
                  <div className="flex items-center justify-end gap-2">
                    <b className="num text-sm">{r.as}</b>
                    <div className="flex w-[70%] justify-end">
                      <div
                        className="h-[18px] rounded-l opacity-80"
                        style={{ width: `${(r.a / max) * 100}%`, background: L.a.color }}
                      />
                    </div>
                  </div>
                  <span className="text-center text-[13px] text-text-2">{r.label}</span>
                  <div className="flex items-center gap-2">
                    <div className="w-[70%]">
                      <div
                        className="h-[18px] rounded-r opacity-80"
                        style={{ width: `${(r.b / max) * 100}%`, background: L.b.color }}
                      />
                    </div>
                    <b className="num text-sm">{r.bs}</b>
                  </div>
                </div>
              );
            })}
            <Callout tone="good">
              Product Hunt brought signups who didn't pay (makers browsing). Hacker News brought
              fewer signups but 3× the customers.{" "}
              <b>Put your next launch effort into a technical HN post.</b>
            </Callout>
          </Panel>
          <Panel title="How we measure">
            <ol className="list-decimal pl-5 text-sm leading-relaxed">
              <li>Take the 14 days before and after the event.</li>
              <li>
                Remove the normal weekly pattern and anything else happening at the same time.
              </li>
              <li>Follow the extra visitors to signups and to Stripe.</li>
              <li>Say how sure we are: High, Medium or Low.</li>
            </ol>
            <Callout tone="warn">
              Low confidence means another event happened close by. Ask AI to separate them.
            </Callout>
          </Panel>
        </Two>
      )}
      {on("overview") && (
        <Actions
          projectId={projectId}
          rows={[
            {
              text: "Write a technical post for Hacker News next month",
              effect: "Last thread: 6 paying customers",
            },
            {
              text: "Skip a second Product Hunt launch for now",
              effect: "2 paying customers from 1,900 visits",
            },
            {
              text: "Mark your next newsletter sponsorship as an event",
              effect: "So it gets measured the same way",
            },
          ]}
        />
      )}
    </>
  );
}
