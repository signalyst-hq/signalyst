import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  Check,
  DollarSign,
  Globe,
  Megaphone,
  Rocket,
  Server,
  Swords,
  Users,
} from "lucide-react";
import Link from "next/link";
import {
  Actions,
  Answer,
  Bar,
  Callout,
  Chip,
  Company,
  Delta,
  Heading,
  Legend,
  LineChart,
  Panel,
  Spark,
  Sure,
  Table,
  TONE_COLOR,
  Two,
  tint,
} from "@/components/viz";
import type { Sample } from "@/lib/sample";
import { SECTION_BY_KEY, type SectionKey } from "@/lib/sections";

export const SECTION_ICONS: Record<SectionKey, LucideIcon> = {
  discovery: Globe,
  conversion: Users,
  ads: Megaphone,
  revenue: DollarSign,
  health: Server,
  competitors: Swords,
  impact: Rocket,
};

// =================== Overview ===================
export function OverviewSample({ s, projectId }: { s: Sample; projectId: string }) {
  const o = s.overview;
  const base = `/p/${projectId}`;
  return (
    <div className="flex flex-col gap-6">
      <Answer tone={o.answer.tone} title={o.answer.title} sub={o.answer.sub} />

      <section>
        <Heading>From visitor to revenue</Heading>
        <div className="card flex flex-col items-stretch md:flex-row">
          {o.path.map((p, i) => (
            <div key={p.label} className="flex flex-1 flex-col md:flex-row">
              <div className="min-w-0 flex-1 px-5 py-4">
                <div className="text-[13px] font-medium text-text-2">{p.label}</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="num text-3xl font-semibold tracking-tight">{p.value}</span>
                  <Delta pct={p.pct} />
                </div>
                <div className="mt-2.5">
                  <Spark values={p.values} color={p.pct > 0 ? "var(--good)" : "var(--bad)"} />
                </div>
              </div>
              {i < o.path.length - 1 && (
                <div
                  aria-hidden="true"
                  className="flex shrink-0 items-center justify-center gap-1 px-2 text-text-2 md:w-20 md:flex-col"
                >
                  <ArrowRight size={18} className="rotate-90 md:rotate-0" />
                  <span className="whitespace-nowrap text-[11px]">{o.rates[i] ?? ""}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section>
        <Heading>3 things to do this week</Heading>
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
          {o.things.map((t) => (
            <Link
              key={t.title}
              href={`${base}${t.href}`}
              className="card flex flex-col border-l-4 px-5 py-4 hover:bg-muted/40"
              style={{ borderLeftColor: TONE_COLOR[t.tone] }}
            >
              <span className="text-xs text-text-2">{t.section}</span>
              <b className="mt-1 text-base tracking-tight">{t.title}</b>
              <span className="mt-1 text-[13px] text-text-2">{t.why}</span>
              <span className="mt-auto flex items-center gap-1.5 border-t border-border pt-2.5 text-[13px]">
                <Check size={13} className="text-brand" /> {t.action}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <Heading>Every section in one line</Heading>
        <div className="card overflow-hidden">
          {o.lines.map((l, i) => {
            const key = l.section as SectionKey;
            const Icon = SECTION_ICONS[key];
            return (
              <Link
                key={key}
                href={`${base}/${key}`}
                className={`flex items-center gap-3 px-5 py-3 hover:bg-muted/50 ${i ? "border-t border-border" : ""}`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: TONE_COLOR[l.tone] }}
                />
                <Icon size={16} className="shrink-0 text-text-2" />
                <b className="w-28 shrink-0 text-sm font-semibold">{SECTION_BY_KEY[key].label}</b>
                <span className="min-w-0 flex-1 text-sm text-text-2">{l.text}</span>
                <ArrowRight size={15} className="shrink-0 text-brand" />
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// =================== Discovery ===================
function ScoreRing({ score, rank }: { score: number; rank: string }) {
  const c = 2 * Math.PI * 50;
  return (
    <svg
      role="img"
      aria-label={`Visibility score ${score} of 100`}
      viewBox="0 0 120 120"
      className="h-36 w-36 shrink-0"
    >
      <circle cx="60" cy="60" r="50" fill="none" stroke="var(--muted)" strokeWidth="12" />
      <circle
        cx="60"
        cy="60"
        r="50"
        fill="none"
        stroke="var(--brand)"
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray={`${(c * score) / 100} 400`}
        transform="rotate(-90 60 60)"
      />
      <text x="60" y="58" textAnchor="middle" fontSize="30" fontWeight="700" fill="var(--text)">
        {score}
      </text>
      <text x="60" y="78" textAnchor="middle" fontSize="11" fill="var(--text-2)">
        {rank}
      </text>
    </svg>
  );
}

const PLACE_STYLE = {
  good: { color: "var(--good)", label: "Found" },
  warn: { color: "var(--warn)", label: "Weak" },
  off: { color: "var(--text-2)", label: "Not found" },
};

export function DiscoverySample({
  s,
  projectId,
  tab = "overview",
}: {
  s: Sample;
  projectId: string;
  tab?: string;
}) {
  const on = (...t: string[]) => t.includes(tab);
  const v = s.discovery;
  const groups = [...new Set(v.places.map((p) => p.group))].filter((g) =>
    tab === "mentions"
      ? !["Search", "AI answers"].includes(g)
      : ["Search", "AI answers"].includes(g),
  );
  const maxVisits = Math.max(...v.visits.map((r) => r.value));
  return (
    <>
      {on("overview") && (
        <section className="card flex flex-wrap items-center gap-6 px-6 py-5">
          <ScoreRing score={v.score} rank={v.rank} />
          <div className="min-w-[320px] flex-1">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-lg font-semibold">Visibility score</h2>
              <Chip tone="good">+{v.change} pts this month</Chip>
            </div>
            <div className="my-3 flex h-3 gap-0.5 overflow-hidden rounded-full">
              {v.pillars.map((p) => (
                <span
                  key={p.name}
                  title={`${p.name} ${p.score}`}
                  style={{ flex: p.score, background: p.color }}
                />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-5">
              {v.pillars.map((p) => (
                <div key={p.name} className="rounded-lg border border-border px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
                    {p.name}
                  </div>
                  <div className="ml-4 text-[11px] text-text-2">{p.sub}</div>
                  <div className="mt-1 flex items-baseline gap-1">
                    <b className="num text-xl">{p.score}</b>
                    <span className="text-xs text-text-2">/100</span>
                  </div>
                  <div className="mt-1.5">
                    <Bar value={p.score} max={100} color={p.color} height={5} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
      {on("search", "mentions") && (
        <Panel
          className="mt-4"
          title="Where people can find you"
          right={
            <div className="flex flex-wrap gap-3 text-xs text-text-2">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-good" /> found, brings visits
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-warn" /> found, weak
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full border border-dashed border-text-2" /> not
                there yet: a chance
              </span>
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {groups.map((g) => (
              <div key={g}>
                <div className="mb-2 text-xs font-semibold text-text-2">{g}</div>
                <div className="grid grid-cols-2 gap-2">
                  {v.places
                    .filter((p) => p.group === g)
                    .map((p) => {
                      const st = PLACE_STYLE[p.state];
                      return (
                        <div
                          key={p.name}
                          className="min-w-0 rounded-lg px-3 py-2.5"
                          style={{
                            background: p.state === "off" ? "var(--muted)" : tint(st.color, 8),
                            border:
                              p.state === "off"
                                ? "1.5px dashed var(--border-strong)"
                                : `1px solid ${tint(st.color, 30)}`,
                          }}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <b className="text-sm">{p.name}</b>
                            <span className="text-[11px] font-semibold" style={{ color: st.color }}>
                              {st.label}
                            </span>
                          </div>
                          <div className="mt-1 text-[13px]">{p.line1}</div>
                          <div className="text-xs text-text-2">{p.line2}</div>
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {on("overview") && (
        <Panel
          className="mt-4"
          title="Opportunities"
          sub="Places where a small effort should bring people · ranked by likely gain"
        >
          {v.opportunities.map((o, i) => (
            <div
              key={o.place}
              className={`grid grid-cols-1 gap-2 py-3 md:grid-cols-[170px_1fr_120px] md:items-center md:gap-4 ${i ? "border-t border-border" : ""}`}
            >
              <b className="text-sm">{o.place}</b>
              <div>
                <div className="text-sm">{o.now}</div>
                <div className="mt-0.5 text-[13px] text-text-2">→ {o.todo}</div>
              </div>
              <div className="md:text-right">
                <Chip tone={o.gain === "High" ? "good" : "warn"}>Gain: {o.gain}</Chip>
              </div>
            </div>
          ))}
        </Panel>
      )}
      {on("search") && (
        <div className="mt-4">
          <Panel
            title="Where your visits came from"
            sub="71.9k visits, last 28 days · Google Analytics"
          >
            {v.visits.map((r) => (
              <div key={r.name} className="flex items-center gap-2.5 py-1">
                <span className="w-48 shrink-0 text-[13px]">{r.name}</span>
                <Bar value={r.value} max={maxVisits} color={r.color} height={12} />
                <span className="num w-14 shrink-0 text-right text-[13px]">
                  {(r.value / 1000).toFixed(1)}k
                </span>
              </div>
            ))}
          </Panel>
        </div>
      )}
      {on("mentions") && (
        <div className="mt-4">
          <Panel
            title="People talking about you"
            sub="Mentions per day: Hacker News, Reddit, blogs, news"
          >
            <LineChart
              series={[{ values: v.mentions, color: "var(--brand)", area: true }]}
              height={170}
              yLabels={["15", "10", "5", "0"]}
              xLabels={v.mentionsAxis}
              markers={[{ pos: v.hnPos, text: "HN thread" }]}
              label="Mentions per day"
            />
          </Panel>
        </div>
      )}

      {on("search") && (
        <Panel className="mt-4" title="You vs competitors" sub="Same sources for everyone">
          <Table
            head={["Company", ...v.pillars.map((p) => p.name)]}
            widths={[20, 16, 16, 16, 16, 16]}
            rows={v.compare.map((c) => [
              <Company key="c" name={c.name} />,
              ...c.scores.map((sc, i) => (
                <span
                  key={v.pillars[i]?.name ?? i}
                  className="inline-flex items-center justify-end gap-2"
                >
                  {sc}
                  <span className="w-12">
                    <Bar value={sc} max={100} color={v.pillars[i]?.color} height={6} />
                  </span>
                </span>
              )),
            ])}
          />
        </Panel>
      )}
      {on("overview") && (
        <Actions
          projectId={projectId}
          rows={[
            {
              text: "Publish “Acme vs Metricly” and “Acme vs Growthboard” pages",
              effect: "AI assistants cite comparison pages; also wins searches for your name",
            },
            {
              text: "Answer the Reddit threads asking for a tool like yours",
              effect: "12 threads this month; rivals answered 5",
            },
            {
              text: "Submit your sitemap to Bing",
              effect: "10 minutes; Bing ranks you for 5× fewer searches than Google",
            },
          ]}
        />
      )}
      {on("overview") && (
        <Panel className="mt-4" title="What changed" sub="Since last week">
          {v.changes.map((c, i) => (
            <div
              key={c.text}
              className={`flex items-center gap-3 py-2.5 text-sm ${i ? "border-t border-border" : ""}`}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: TONE_COLOR[c.tone] }}
              />
              <span className="flex-1">{c.text}</span>
              <span className="text-xs text-text-2">{c.when}</span>
            </div>
          ))}
        </Panel>
      )}
      {on("search") && (
        <Panel
          className="mt-4"
          title="Where rivals are cited and you aren't"
          sub="Pages, AI answers and lists that name competitors but not you · your to-do list"
          right={<Sure kind="Sampled" />}
        >
          <Table
            head={["Place", "Kind", "Names", "Reach"]}
            widths={[44, 16, 24, 16]}
            rows={v.gaps.map((g) => [
              g.place,
              g.kind,
              <span key="c" className="inline-flex flex-wrap justify-end gap-2">
                {g.cites.map((n) => (
                  <Company key={n} name={n} />
                ))}
              </span>,
              g.reach,
            ])}
          />
        </Panel>
      )}
      {on("mentions") && (
        <Panel
          className="mt-4"
          title="Latest mentions"
          sub="Hacker News, Reddit, blogs, newsletters · one story per thread"
        >
          {v.mentionsList.map((m, i) => (
            <div
              key={m.title}
              className={`flex items-center gap-3 py-2.5 ${i ? "border-t border-border" : ""}`}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{m.title}</div>
                <div className="text-xs text-text-2">
                  {m.where} · {m.when} · {m.reach}
                </div>
              </div>
              <Chip tone={m.tone}>{m.mood}</Chip>
            </div>
          ))}
        </Panel>
      )}
    </>
  );
}

// =================== Conversion ===================
function SlopeChart({ s }: { s: Sample }) {
  const { sources, totals } = { sources: s.conversion.sources, totals: s.totals };
  const W = 640;
  const H = 330;
  const L = 190;
  const R = 450;
  const T = 30;
  const B = 300;
  const y = (p: number) => B - (p / 34) * (B - T);
  const spread = (items: { y: number; text: string; color: string }[]) => {
    const sorted = [...items].sort((a, b) => a.y - b.y);
    let prev = Number.NEGATIVE_INFINITY;
    return sorted.map((it) => {
      const y = Math.max(it.y, prev + 15);
      prev = y;
      return { ...it, y };
    });
  };
  const rows = sources.map((r) => {
    const a = (r.visits / totals.visits) * 100;
    const b = (r.customers / totals.customers) * 100;
    return { ...r, a, b, color: b > a ? "var(--good)" : "var(--bad)" };
  });
  const left = spread(
    rows.map((r) => ({ y: y(r.a), text: `${r.name} ${r.a.toFixed(0)}%`, color: "var(--text)" })),
  );
  const right = spread(
    rows.map((r) => ({ y: y(r.b), text: `${r.b.toFixed(0)}% ${r.name}`, color: r.color })),
  );
  return (
    <svg
      role="img"
      aria-label="Share of visits compared with share of paying customers, by source"
      viewBox={`0 0 ${W} ${H}`}
      className="mx-auto block w-full max-w-[760px]"
    >
      <line x1={L} y1={T} x2={L} y2={B} stroke="var(--border-strong)" />
      <line x1={R} y1={T} x2={R} y2={B} stroke="var(--border-strong)" />
      <text x={L} y="14" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--text-2)">
        Share of visits
      </text>
      <text x={R} y="14" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--text-2)">
        Share of paying customers
      </text>
      {rows.map((r) => {
        const strong = r.name === "Hacker News" || r.name === "Social";
        return (
          <g key={r.name}>
            <line
              x1={L}
              y1={y(r.a)}
              x2={R}
              y2={y(r.b)}
              stroke={r.color}
              strokeWidth={strong ? 3 : 2}
              strokeOpacity={strong ? 1 : 0.55}
            />
            <circle cx={L} cy={y(r.a)} r="4" fill={r.color} />
            <circle cx={R} cy={y(r.b)} r="4" fill={r.color} />
          </g>
        );
      })}
      {left.map((t) => (
        <text key={t.text} x={L - 12} y={t.y + 4} textAnchor="end" fontSize="12.5" fill={t.color}>
          {t.text}
        </text>
      ))}
      {right.map((t) => (
        <text key={t.text} x={R + 12} y={t.y + 4} fontSize="12.5" fontWeight="600" fill={t.color}>
          {t.text}
        </text>
      ))}
    </svg>
  );
}

export function ConversionSample({
  s,
  projectId,
  tab = "overview",
}: {
  s: Sample;
  projectId: string;
  tab?: string;
}) {
  const on = (...t: string[]) => t.includes(tab);
  const c = s.conversion;
  const { arpa } = s.totals;
  const quality = [...c.sources].sort((a, b) => b.customers / b.visits - a.customers / a.visits);
  const best = Math.max(...quality.map((r) => ((r.customers * arpa) / r.visits) * 100));
  return (
    <>
      {on("overview") && (
        <Answer
          tone="warn"
          title="Hacker News and email bring your best customers. Social brings visits that rarely pay."
          sub="Hacker News sends 9% of visits but 14% of paying customers. Social sends 11% of visits and 5% of customers."
        />
      )}
      {on("overview") && (
        <Panel
          className="mt-4"
          title="Who visits vs who pays"
          sub="Last 28 days · lines going up mean a source brings more customers than visitors"
          right={<Sure kind="Exact" />}
        >
          <SlopeChart s={s} />
        </Panel>
      )}
      {on("overview") && (
        <Panel
          className="mt-4"
          title="Source quality"
          sub="Ranked by revenue per 100 visits · Google Analytics + Stripe, matched by signup email"
        >
          <Table
            head={[
              "Source",
              "Visits",
              "Sign up",
              "Then pay",
              "Customers",
              "MRR",
              "Revenue per 100 visits",
            ]}
            widths={[24, 10, 10, 10, 11, 10, 25]}
            rows={quality.map((r) => {
              const rp = ((r.customers * arpa) / r.visits) * 100;
              const tone = rp >= 3 ? "var(--good)" : rp >= 2 ? "var(--warn)" : "var(--bad)";
              return [
                <span key="n">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: r.color }} />
                    {r.name}
                  </span>
                  {r.name.startsWith("Ads") && (
                    <span className="ml-[18px] block text-xs text-text-2">
                      before the $1,240 ad cost · see Ads
                    </span>
                  )}
                </span>,
                `${(r.visits / 1000).toFixed(1)}k`,
                `${((r.signups / r.visits) * 100).toFixed(1)}%`,
                `${((r.customers / r.signups) * 100).toFixed(1)}%`,
                r.customers,
                `$${(r.customers * arpa).toLocaleString("en-US")}`,
                <span key="rp" className="inline-flex items-center justify-end gap-2">
                  <b>${rp.toFixed(2)}</b>
                  <span className="w-20">
                    <Bar value={rp} max={best} color={tone} height={8} />
                  </span>
                </span>,
              ];
            })}
          />
        </Panel>
      )}
      {on("funnel") && (
        <div className="mt-4">
          <Panel title="Where people drop off" sub="From visit to paying customer">
            {c.funnel.map((f, i) => (
              <div key={f.label}>
                {f.rate && (
                  <div className="flex flex-wrap items-center gap-2 py-1.5 pl-[108px] text-[13px] text-text-2">
                    <b className="text-text">{f.rate}</b> go on <Chip tone={f.tone}>{f.why}</Chip>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <span className="w-24 shrink-0 text-[13px] font-semibold">{f.label}</span>
                  <div className="flex-1">
                    <div
                      className="h-[30px] rounded-md bg-brand"
                      style={{
                        width: `${Math.max(3, (f.value / (c.funnel[0]?.value ?? 1)) ** 0.45 * 100)}%`,
                        opacity: 1 - i * 0.18,
                      }}
                    />
                  </div>
                  <b className="num w-14 text-right">{f.shown}</b>
                </div>
              </div>
            ))}
            <Callout tone="bad">
              <b>11 trials tried to pay and hit the checkout error</b> since {s.events.deploy}.
              Without it, trial → paid would be about 9%.{" "}
              <Link href={`/p/${projectId}/health`} className="text-brand hover:underline">
                See Health →
              </Link>
            </Callout>
          </Panel>
        </div>
      )}
      {on("pages") && (
        <div className="mt-4">
          <Panel
            title="Pages that turn visits into signups"
            sub="Signup rate and load time per landing page"
          >
            {c.pages.map((p, i) => (
              <div
                key={p.path}
                className={`grid grid-cols-[minmax(0,190px)_1fr_46px_70px] items-center gap-2.5 py-2 text-[13px] ${i ? "border-t border-border" : ""}`}
              >
                <span className="truncate font-mono text-xs">{p.path}</span>
                <Bar
                  value={p.rate}
                  max={4.2}
                  color={p.rate >= 3 ? "var(--good)" : p.rate >= 2 ? "var(--warn)" : "var(--bad)"}
                  height={9}
                />
                <b className="num text-right">{p.rate}%</b>
                <span className={`text-right ${p.load > 3 ? "text-bad" : "text-text-2"}`}>
                  {p.load}s load
                </span>
              </div>
            ))}
            <Callout tone="warn">
              Pages that load in over 3 seconds sign up half as many visitors. <b>/features</b> is
              the only slow one.
            </Callout>
          </Panel>
        </div>
      )}
      {on("pages") && (
        <Panel
          className="mt-4"
          title="How competitors ask people to start"
          sub="From their public sign-up and pricing pages"
          right={<Sure kind="Exact" />}
        >
          <Table
            head={["Company", "First step", "Card", "Sign-up form", "Entry price"]}
            widths={[26, 18, 18, 20, 18]}
            rows={c.offers.map((o) => [
              <Company key="c" name={o.name} />,
              o.first,
              <Chip key="card" tone={o.card ? "bad" : "good"}>
                {o.card ? "Card needed" : "No card"}
              </Chip>,
              o.form,
              o.price,
            ])}
          />
          <Callout>
            Both leaders start with a free plan and no card. Your rate from visit to signup (2.7%)
            is about half of what free-plan products usually get.
          </Callout>
        </Panel>
      )}
      {on("overview") && (
        <Actions
          projectId={projectId}
          rows={[
            {
              text: "Ask Hacker News readers for a second post: a technical write-up",
              effect: "HN signups pay at 3.2%; social at 1.3%",
            },
            {
              text: "Fix checkout first (see Health)",
              effect: `11 trials couldn't pay since ${s.events.deploy}`,
            },
            {
              text: "Test sign-up without a card",
              effect: "Both leaders do it; check trial → paid after 2 weeks",
            },
          ]}
        />
      )}
      {on("funnel") && (
        <Panel
          className="mt-4"
          title="Drop-off by source"
          sub="Each source's rate at every step · the weakest step is marked"
        >
          <Table
            head={["Source", "Visit → signup", "Signup → trial", "Trial → paid", "Weakest step"]}
            widths={[24, 18, 18, 18, 22]}
            rows={c.bySource.map((r) => [
              r.name,
              r.signup,
              r.trial,
              r.paid,
              <Chip key="w" tone="warn">
                {r.worst}
              </Chip>,
            ])}
          />
          <Callout>
            Signalyst alerts you when one source's drop-off suddenly gets worse, before the total
            moves.
          </Callout>
        </Panel>
      )}
    </>
  );
}

// =================== Ads ===================
export function AdsSample({
  s,
  projectId,
  tab = "results",
}: {
  s: Sample;
  projectId: string;
  tab?: string;
}) {
  const on = (...t: string[]) => t.includes(tab);
  const a = s.ads;
  const { arpa } = s.totals;
  return (
    <>
      {on("results") && (
        <Answer
          tone="warn"
          title="Meta retargeting pays back in under 3 months. Competitor-name ads haven't paid back at all."
          sub="$1,240 spent in 28 days: 96 signups, 5 paying customers, $248 per customer."
        />
      )}
      {on("results") && (
        <section className="card mt-4 overflow-hidden">
          <div className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
            {[
              {
                label: "Spend",
                value: "$1,240",
                pct: 18,
                better: "down" as const,
                note: "vs previous 28 days",
              },
              {
                label: "Paying customers",
                value: "5",
                pct: 25,
                better: "up" as const,
                note: "vs previous 28 days",
              },
              {
                label: "Cost per customer",
                value: "$248",
                pct: -6,
                better: "down" as const,
                note: "vs previous 28 days",
              },
              {
                label: "Pays back in",
                value: "4.8 mo",
                pct: -9,
                better: "down" as const,
                note: "average, all campaigns",
              },
            ].map((k) => (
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
      )}
      {on("results") && (
        <Two cols="lg:grid-cols-[1.25fr_1fr]">
          <Panel
            title="How long each campaign takes to pay back"
            sub={`Cost per paying customer ÷ $${arpa} average monthly revenue`}
            right={<Sure kind="Exact" />}
          >
            {a.campaigns.map((c) => {
              const cac = c.customers ? c.spend / c.customers : null;
              const months = cac ? cac / arpa : null;
              const color =
                months && months <= 4 ? "var(--good)" : months ? "var(--warn)" : "var(--bad)";
              return (
                <div key={c.name} className="border-t border-border py-3">
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span>
                      <b>{c.name}</b> <span className="text-text-2">· {c.network}</span>
                    </span>
                    <span>
                      Pays back in{" "}
                      <b style={{ color }}>
                        {months ? `${months.toFixed(1)} months` : "never, so far"}
                      </b>
                    </span>
                  </div>
                  <div className="my-1.5 flex flex-wrap gap-4 text-xs text-text-2">
                    <span>${c.spend} spent</span>
                    <span>{c.signups} signups</span>
                    <span>{c.customers} paying</span>
                    <span>{cac ? `$${Math.round(cac)} per customer` : "no customers yet"}</span>
                  </div>
                  <div className="relative h-2.5 rounded-full bg-muted">
                    <div
                      className="h-full rounded-full opacity-85"
                      style={{
                        width: `${Math.min(100, ((months ?? 12) / 12) * 100)}%`,
                        background: color,
                      }}
                    />
                    <span
                      className="absolute -top-1 -bottom-1 border-l-2 border-dashed border-text-2"
                      style={{ left: "33.3%" }}
                    />
                  </div>
                </div>
              );
            })}
            <div className="mt-1.5 flex text-[11px] text-text-2">
              <span>0</span>
              <span className="ml-[28%]">4 months: a healthy target</span>
              <span className="ml-auto">12+</span>
            </div>
          </Panel>
          <Panel
            title="Spend and the customers it brought"
            sub="Per week · Google Ads + Meta Ads + Stripe"
          >
            <div className="flex items-end gap-2">
              {a.weeks.map((w) => (
                <div key={w.label} className="flex flex-1 flex-col items-center gap-1.5">
                  <div className="flex h-5 gap-1">
                    {Array.from({ length: w.customers }, (_, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: identical dots
                      <span key={i} className="h-4 w-4 rounded-full bg-good" />
                    ))}
                  </div>
                  <div className="flex h-36 w-3/5 items-end">
                    <div
                      className="num flex w-full justify-center rounded-t-md pt-1.5 text-xs font-semibold"
                      style={{
                        height: `${(w.spend / 360) * 100}%`,
                        background: tint("var(--brand)", 22),
                        color: "var(--brand)",
                      }}
                    >
                      ${w.spend}
                    </div>
                  </div>
                  <span className="text-xs text-text-2">{w.label}</span>
                </div>
              ))}
            </div>
            <div className="mt-3">
              <Legend
                items={[
                  { label: "Spend", color: tint("var(--brand)", 35) },
                  { label: "Paying customer (Stripe)", color: "var(--good)", round: true },
                ]}
              />
            </div>
          </Panel>
        </Two>
      )}
      {on("waste") && (
        <Panel
          className="mt-4"
          title="Money spent on searches you already win"
          sub="Google Ads joined with Search Console"
        >
          <Table
            head={["Search you pay for", "Your free rank", "Spend / 28 days", "Verdict"]}
            widths={[38, 18, 20, 24]}
            rows={a.waste.map((w) => [
              w.search,
              w.rank,
              w.spend,
              <Chip key="v" tone={w.tone}>
                {w.verdict}
              </Chip>,
            ])}
          />
          <Callout tone="warn">
            About <b>$100 a month</b> pays for clicks you'd likely get for free from search.
          </Callout>
        </Panel>
      )}
      {on("rivals") && (
        <Panel
          className="mt-4"
          title="Ads your competitors are running"
          sub="Meta Ad Library (EU and UK) and Google Ads Transparency Center · a long run usually means the ad works"
          right={<Sure kind="Sampled" />}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {a.rivalAds.map((ad) => {
              const col =
                ad.who === "Metricly"
                  ? "#7C8798"
                  : ad.who === "Growthboard"
                    ? "#C2410C"
                    : "#0F766E";
              return (
                <div
                  key={ad.headline}
                  className="overflow-hidden rounded-xl border border-border bg-surface"
                >
                  <div className="flex items-center gap-2 px-3 py-2.5">
                    <Company name={ad.who} />
                    <span className="ml-auto text-[11px] text-text-2">Sponsored</span>
                  </div>
                  <div
                    className="flex h-24 items-center justify-center px-3.5 text-center text-[15px] font-bold"
                    style={{ background: `linear-gradient(135deg, ${col}22, ${col}55)` }}
                  >
                    {ad.headline}
                  </div>
                  <div className="px-3 py-2.5">
                    <div className="text-[13px]">{ad.text}</div>
                    <span className="mt-2 inline-block rounded-md border border-border px-2 py-0.5 text-xs font-semibold">
                      {ad.cta}
                    </span>
                  </div>
                  <div className="border-t border-border bg-muted/50 px-3 py-2 text-xs text-text-2">
                    <b className="text-text">Running {ad.days} days</b> · {ad.note}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      )}
      {on("results") && (
        <Actions
          projectId={projectId}
          rows={[
            {
              text: "Pause “Competitor names”",
              effect: "$310 a month, no paying customers after 28 days",
            },
            {
              text: "Stop bidding on “acme analytics” and “acme pricing”",
              effect: "You rank #1; saves about $100 a month",
            },
            { text: "Move that money to Meta retargeting", effect: "Pays back in about 3 months" },
          ]}
        />
      )}
    </>
  );
}
