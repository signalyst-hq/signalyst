import type { LucideIcon } from "lucide-react";
import {
  Bell,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Megaphone,
  Rocket,
  Sparkles,
  Tag,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { PositionMap } from "@/components/sections/keep-watch";
import {
  Actions,
  Answer,
  Bar,
  Callout,
  Chip,
  COMPANY_COLOR,
  Company,
  Evidence,
  Legend,
  LineChart,
  Panel,
  Sure,
  Table,
  TONE_COLOR,
  Two,
} from "@/components/viz";
import type { Sample } from "@/lib/sample";
import type { CompetitorProfile, CompetitorSample } from "@/lib/sample-competitors";

export function companyColor(name: string) {
  return COMPANY_COLOR[name.endsWith("(you)") ? "you" : name] ?? "#64748B";
}

export function LogoTile({
  name,
  color,
  size = 40,
  domain,
}: {
  name: string;
  color?: string;
  size?: number;
  /** Real companies: their site icon. Sample ones keep the letter. */
  domain?: string | null;
}) {
  if (domain)
    return (
      <span
        className="flex shrink-0 items-center justify-center overflow-hidden border border-border bg-white"
        style={{ width: size, height: size, borderRadius: size / 4 }}
      >
        {/* biome-ignore lint/performance/noImgElement: tiny proxied icon */}
        <img
          src={`/api/icon?d=${encodeURIComponent(domain)}`}
          alt=""
          width={Math.round(size * 0.7)}
          height={Math.round(size * 0.7)}
          className="object-contain"
        />
      </span>
    );
  return (
    <span
      className="flex shrink-0 items-center justify-center font-bold text-white"
      style={{
        width: size,
        height: size,
        borderRadius: size / 4,
        background: color ?? companyColor(name),
        fontSize: Math.round(size / 2.3),
      }}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

/** A trend line on a fixed 40–90 scale, so a flat company looks flat. */
function FixedSpark({ values, color }: { values: number[]; color: string }) {
  const pts = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${32 - ((v - 40) / 50) * 30}`)
    .join(" ");
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className="block h-8 w-full"
    >
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

// =================== Compare tab ===================
function ShareOfVoice({ c }: { c: CompetitorSample }) {
  const W = 600;
  const H = 200;
  const weeks = c.shareOfVoice[0]?.values.length ?? 12;
  let acc = Array.from({ length: weeks }, () => 0);
  const layers = c.shareOfVoice.map((row) => {
    const top = acc.map((a, i) => a + (row.values[i] ?? 0));
    const up = top.map((t, i) => `${(i * W) / (weeks - 1)},${H - (t / 100) * H}`).join(" ");
    const down = acc
      .map((a, i) => `${(i * W) / (weeks - 1)},${H - (a / 100) * H}`)
      .reverse()
      .join(" ");
    acc = top;
    return { name: row.name, points: `${up} ${down}` };
  });
  return (
    <>
      <Legend items={c.shareOfVoice.map((r) => ({ label: r.name, color: companyColor(r.name) }))} />
      <svg
        role="img"
        aria-label="Share of mentions and search visibility by week"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block h-[190px] w-full"
      >
        {layers.map((l) => (
          <polygon
            key={l.name}
            points={l.points}
            fill={companyColor(l.name)}
            fillOpacity={l.name.endsWith("(you)") ? 0.85 : 0.45}
          />
        ))}
      </svg>
      <div className="mt-1.5 flex justify-between text-[11px] text-text-2">
        <span>12 weeks ago</span>
        <span>6 weeks ago</span>
        <span>this week</span>
      </div>
      <Callout>
        Your share peaked after the Hacker News thread and has slipped since. Growthboard gained the
        most.
      </Callout>
    </>
  );
}

const Yes = () => <Check size={15} className="ml-auto text-good" aria-label="Yes" />;
const No = () => <X size={15} className="ml-auto text-text-2/50" aria-label="No" />;

export function CompareTab({
  s,
  c,
  projectId,
}: {
  s: Sample;
  c: CompetitorSample;
  projectId: string;
}) {
  const pillars = s.discovery.pillars;
  return (
    <>
      <Answer tone={c.answer.tone} title={c.answer.title} sub={c.answer.sub} />
      <Panel
        className="mt-4"
        title="Scoreboard"
        sub="Same public sources for every company · visits are estimates for them, exact for you"
      >
        <Table
          head={[
            "Company",
            "Visibility",
            "Visits / mo",
            "Entry price",
            "AI assistants",
            "Mentions",
            "Open roles",
            "Threat",
          ]}
          widths={[23, 11, 12, 11, 12, 10, 11, 10]}
          rows={c.scoreboard.map((r) => [
            <span key="c" className="inline-flex items-center gap-2.5">
              <span className="w-4 text-[13px] text-text-2">{r.rank}</span>
              <Company name={r.name} />
            </span>,
            <b key="v">{r.vis}</b>,
            r.visits,
            r.price,
            r.ai,
            r.mentions,
            r.roles,
            r.threat ? (
              <Chip key="t" tone={r.threat.tone}>
                {r.threat.label}
              </Chip>
            ) : (
              "—"
            ),
          ])}
        />
      </Panel>
      <Two>
        <Panel title="Share of voice" sub="Mentions + search visibility, % of the four companies">
          <ShareOfVoice c={c} />
        </Panel>
        <Panel
          title="Where everyone stands"
          sub="Price vs visibility · bubble = visits"
          right={<Sure kind="Estimate" />}
        >
          <PositionMap s={s} />
        </Panel>
      </Two>
      <Two cols="lg:grid-cols-[1.2fr_1fr]">
        <Panel title="Searches they win and you don't" sub="Search overlap · biggest first">
          <Table
            head={["Search", "Searches / mo", "Metricly", "Growthboard", "Statsy", "You"]}
            widths={[32, 14, 12, 14, 10, 18]}
            rows={c.keywordGap.map((k) => [
              k.search,
              k.volume,
              ...k.ranks,
              <Chip key="y" tone={k.you.tone}>
                {k.you.label}
              </Chip>,
            ])}
          />
        </Panel>
        <Panel title="What each one offers" sub="From their public sites">
          <Table
            head={["", "You", "Metricly", "Growthboard", "Statsy"]}
            widths={[36, 16, 16, 16, 16]}
            rows={c.offers.map((o) => [
              o.feature,
              ...["you", "metricly", "growthboard", "statsy"].map((who, i) =>
                o.has[i] ? <Yes key={who} /> : <No key={who} />,
              ),
            ])}
          />
        </Panel>
      </Two>
      <Panel className="mt-4" title="Visibility, pillar by pillar" sub="Same sources for everyone">
        <Table
          head={["Company", ...pillars.map((p) => p.name)]}
          widths={[20, 16, 16, 16, 16, 16]}
          rows={s.discovery.compare.map((x) => [
            <Company key="c" name={x.name} />,
            ...x.scores.map((sc, i) => (
              <span
                key={pillars[i]?.name ?? i}
                className="inline-flex items-center justify-end gap-2"
              >
                {sc}
                <span className="w-12">
                  <Bar value={sc} max={100} color={pillars[i]?.color} height={6} />
                </span>
              </span>
            )),
          ])}
        />
      </Panel>
      <Actions
        projectId={projectId}
        rows={[
          {
            text: "Publish “Acme vs Metricly” and “Acme vs Growthboard” pages",
            effect: "Win back searches for your own name and get into AI answers",
          },
          {
            text: "Write a Stripe MRR guide for “stripe mrr dashboard”",
            effect: "1,900 searches a month; Metricly is #2, you're not in the top 100",
          },
          { text: "Test a free plan or a no-card trial", effect: "Both leaders start free" },
        ]}
      />
    </>
  );
}

// =================== Competitors tab (grid) ===================
export interface GridCard {
  href: string;
  name: string;
  domain: string;
  /** A real company (show its site icon) rather than sample data. */
  real?: boolean;
  line: string;
  threat?: { label: string; tone: Parameters<typeof Chip>[0]["tone"] };
  stats: { value: string; label: string }[];
  trend?: number[];
  lastMove?: string;
  /** Plugin badge (no links inside: the card is a link). */
  badge?: React.ReactNode;
}

export function CompetitorGrid({ cards, add }: { cards: GridCard[]; add: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {cards.map((c) => {
        const color = companyColor(c.name);
        return (
          <Link
            key={c.href}
            href={c.href}
            className="card block px-5 py-4 transition hover:border-[var(--border-strong)] hover:shadow-md"
          >
            <div className="flex items-center gap-3">
              <LogoTile name={c.name} color={color} size={44} domain={c.real ? c.domain : null} />
              <div className="min-w-0 flex-1">
                <b className="text-base">{c.name}</b>
                <div className="truncate text-[13px] text-text-2">{c.domain}</div>
              </div>
              {c.badge}
              {c.threat && (
                <>
                  <span className="text-xs text-text-2">Threat</span>
                  <Chip tone={c.threat.tone}>{c.threat.label}</Chip>
                </>
              )}
            </div>
            <p className="mt-3 mb-3.5 min-h-10 text-sm text-text-2">{c.line}</p>
            <div className="grid grid-cols-4 gap-2.5 border-y border-border py-3">
              {c.stats.map((st) => (
                <div key={st.label}>
                  <div className="num text-lg font-semibold tracking-tight">{st.value}</div>
                  <div className="text-xs text-text-2">{st.label}</div>
                </div>
              ))}
            </div>
            {c.trend && (
              <>
                <div className="mt-3 mb-1.5 text-xs text-text-2">Visibility, 6 months</div>
                <FixedSpark values={c.trend} color={color} />
              </>
            )}
            <div className="mt-3 flex items-center gap-2 text-[13px]">
              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
              {c.lastMove ?? "Watching"}
            </div>
          </Link>
        );
      })}
      {add}
    </div>
  );
}

export function SuggestedStrip({ c }: { c: CompetitorSample }) {
  return (
    <section className="card mt-4 flex flex-wrap items-center gap-3.5 px-4 py-3">
      <span className="text-sm font-semibold">Suggested</span>
      {c.suggested.map((x) => (
        <span
          key={x.name}
          className="inline-flex items-center gap-2 rounded-full border border-border py-1 pr-3 pl-1 text-[13px]"
        >
          <LogoTile name={x.name} color={x.color} size={22} />
          {x.name}
          <span className="text-text-2">· {x.why}</span>
        </span>
      ))}
      <span className="text-xs text-text-2">
        Found from search overlap, AI answers and directories
      </span>
    </section>
  );
}

// =================== Changes tab ===================
export function ChangesTab({ s }: { s: Sample }) {
  return (
    <>
      <Panel
        title="What changed, and does it matter?"
        sub="Last 30 days · related changes grouped into one story · most important first"
      >
        {s.competitors.stories.map((st) => (
          <div key={st.title} className="flex gap-3.5 border-t border-border py-3.5">
            <span
              className="w-1 shrink-0 rounded-full"
              style={{ background: companyColor(st.who) }}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Company name={st.who} />
                <Chip tone={st.importance === "High" ? "brand" : "neutral"}>{st.importance}</Chip>
              </div>
              <div className="mt-1.5 text-[15px] font-semibold">{st.title}</div>
              <div className="mt-0.5 text-sm text-text-2">{st.what}</div>
              <div className="mt-1.5 text-sm font-medium" style={{ color: TONE_COLOR[st.tone] }}>
                {st.effect}
              </div>
              <Evidence items={st.evidence} />
            </div>
          </div>
        ))}
      </Panel>
      <section className="card mt-4 flex items-center gap-3 px-4 py-3">
        <Bell size={18} className="shrink-0 text-brand" />
        <span className="flex-1 text-sm">
          You get an instant alert only when a change affects your numbers. Everything else comes in
          the Monday summary.
        </span>
        <Link href="/settings?tab=notifications" className="btn btn-secondary btn-sm">
          Alert settings
        </Link>
      </section>
    </>
  );
}

// =================== One competitor's profile ===================
export const PROFILE_TABS = [
  { id: "overview", label: "Overview" },
  { id: "changes", label: "Changes" },
  { id: "growth", label: "Growth" },
  { id: "pricing", label: "Pricing" },
  { id: "search", label: "Search & AI" },
  { id: "ads", label: "Ads" },
  { id: "people", label: "What people say" },
] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number]["id"];

const EVENT_ICONS: Record<string, LucideIcon> = {
  Product: Rocket,
  Pricing: Tag,
  Ads: Megaphone,
  Website: Globe,
  Hiring: Users,
  Press: Sparkles,
};

export function ProfileHero({ p, projectId }: { p: CompetitorProfile; projectId: string }) {
  return (
    <section className="card flex flex-wrap items-center gap-5 px-6 py-5">
      <LogoTile name={p.name} size={64} />
      <div className="min-w-[280px] flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-2xl font-semibold tracking-tight">{p.name}</h2>
          <a
            href={`https://${p.domain}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm text-brand hover:underline"
          >
            {p.domain} <ExternalLink size={12} />
          </a>
          <Chip tone={p.threat.tone}>Threat: {p.threat.label}</Chip>
        </div>
        <p className="mt-1.5 text-[15px]">
          {p.headline}
          <span className="text-text-2"> · their homepage, changed {p.headlineChanged}</span>
        </p>
        <div className="mt-1.5 flex flex-wrap gap-4 text-[13px] text-text-2">
          {p.facts.map((f) => (
            <span key={f}>{f}</span>
          ))}
        </div>
      </div>
      <Link
        href={`/p/${projectId}/ask?q=${encodeURIComponent(`What should I know about ${p.name} this month?`)}`}
        className="btn btn-secondary"
      >
        <Sparkles size={14} /> Ask about {p.name}
      </Link>
    </section>
  );
}

function VsStrip({ p }: { p: CompetitorProfile }) {
  const color = companyColor(p.name);
  return (
    <section className="card overflow-hidden">
      <div className="grid grid-cols-2 gap-px bg-border md:grid-cols-3 xl:grid-cols-6">
        {p.vs.map((v) => (
          <div key={v.label} className="bg-surface px-4 py-3.5">
            <div className="text-xs font-medium text-text-2">{v.label}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <b className="num text-[22px] tracking-tight" style={{ color }}>
                {v.them}
              </b>
              <span className="text-[13px] text-text-2">
                vs <b className="text-brand">{v.you}</b> you
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Timeline({ events, limit }: { events: CompetitorProfile["events"]; limit?: number }) {
  const list = limit ? events.slice(0, limit) : events;
  return (
    <div>
      {list.map((e, i) => {
        const Icon = EVENT_ICONS[e.kind] ?? Sparkles;
        return (
          <div key={`${e.date}-${e.title}`} className="grid grid-cols-[64px_28px_1fr] gap-2.5">
            <span className="pt-1 text-right text-[13px] text-text-2">{e.date}</span>
            <div className="flex flex-col items-center">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-soft text-brand">
                <Icon size={14} />
              </span>
              {i < list.length - 1 && <span className="my-1 w-0.5 flex-1 bg-border" />}
            </div>
            <div className="pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <Chip>{e.kind}</Chip>
                <b className="text-sm">{e.title}</b>
              </div>
              <div className="mt-0.5 text-[13px] text-text-2">{e.detail}</div>
              {e.affects && (
                <div className="mt-0.5 text-[13px] font-medium text-warn">
                  Affects you: {e.affects}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PeopleSay({ p }: { p: CompetitorProfile }) {
  return (
    <>
      <div className="mb-3 flex h-3.5 overflow-hidden rounded">
        <span style={{ width: `${p.people.pos}%`, background: "var(--good)", opacity: 0.8 }} />
        <span style={{ width: `${p.people.neu}%`, background: "var(--border-strong)" }} />
        <span style={{ width: `${p.people.neg}%`, background: "var(--bad)", opacity: 0.8 }} />
      </div>
      <div className="mb-1.5 text-[13px] font-semibold">Praise</div>
      <div className="flex flex-wrap gap-1.5">
        {p.people.praise.map((x) => (
          <Chip key={x} tone="good">
            {x}
          </Chip>
        ))}
      </div>
      <div className="mt-3 mb-1.5 text-[13px] font-semibold">Complaints</div>
      <div className="flex flex-wrap gap-1.5">
        {p.people.complaints.map((x) => (
          <Chip key={x} tone="bad">
            {x}
          </Chip>
        ))}
      </div>
    </>
  );
}

function GrowthCharts({ p, months }: { p: CompetitorProfile; months: string[] }) {
  const color = companyColor(p.name);
  const ax = [months[0], months[2], months[4], months[6]].filter(Boolean) as string[];
  const vMax = Math.max(...p.growth.visits, ...p.growth.yourVisits) * 1.1;
  const kMax = Math.max(...p.growth.keywords) * 1.1;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Panel title="Visits a month" sub="Theirs estimated, yours exact">
        <Legend
          items={[
            { label: p.name, color },
            { label: "You", color: "var(--brand)" },
          ]}
        />
        <LineChart
          series={[
            { values: p.growth.visits, color, width: 2.2 },
            { values: p.growth.yourVisits, color: "var(--brand)" },
          ]}
          height={150}
          yLabels={[
            `${Math.round(vMax)}k`,
            `${Math.round((vMax * 2) / 3)}k`,
            `${Math.round(vMax / 3)}k`,
            "0",
          ]}
          xLabels={ax}
          label="Visits a month"
        />
      </Panel>
      <Panel title="Searches they rank for" sub="Google, top 100">
        <LineChart
          series={[{ values: p.growth.keywords, color, width: 2.2 }]}
          height={150}
          yLabels={[
            `${(kMax / 1000).toFixed(1)}k`,
            `${((kMax * 2) / 3000).toFixed(1)}k`,
            `${(kMax / 3000).toFixed(1)}k`,
            "0",
          ]}
          xLabels={ax}
          label="Searches they rank for"
        />
      </Panel>
      <Panel title="Open roles" sub="Their job board">
        <div className="flex h-[150px] items-end gap-1.5 border-b border-border">
          {p.growth.roles.map((r, i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: one bar per month
              key={i}
              className="flex-1 rounded-t"
              style={{
                height: `${(r / (Math.max(...p.growth.roles) * 1.1)) * 100}%`,
                background: color,
              }}
            />
          ))}
        </div>
        <div className="mt-2 text-[13px] text-text-2">{p.rolesSplit}</div>
      </Panel>
    </div>
  );
}

export function ProfileSample({
  p,
  s,
  c,
  tab,
}: {
  p: CompetitorProfile;
  s: Sample;
  c: CompetitorSample;
  tab: ProfileTab;
}) {
  const color = companyColor(p.name);
  if (tab === "changes")
    return (
      <Panel
        title="Everything they changed"
        sub="Last 90 days · website, pricing, product, hiring, ads"
      >
        <Timeline events={p.events} />
      </Panel>
    );
  if (tab === "growth") return <GrowthCharts p={p} months={c.months} />;
  if (tab === "pricing")
    return (
      <Two cols="lg:grid-cols-[1fr_1.2fr]">
        <Panel
          title="Their plans today"
          sub="From their pricing page, checked daily"
          right={<Sure kind="Exact" />}
        >
          <Table
            head={["Plan", "Price", "Note"]}
            widths={[30, 30, 40]}
            rows={p.prices.map((x) => [
              <b key="p">{x.plan}</b>,
              <span key="n">
                {x.now}
                {x.before && (
                  <span className="ml-1.5 text-xs text-bad line-through">{x.before}</span>
                )}
              </span>,
              <span key="o" className="text-text-2">
                {x.note}
              </span>,
            ])}
          />
        </Panel>
        <Panel title="Cheapest paid plan, 6 months" sub="Theirs vs yours">
          <Legend
            items={[
              { label: p.name, color },
              { label: "You", color: "var(--brand)" },
            ]}
          />
          <LineChart
            series={[
              { values: p.priceHistory, color, width: 2 },
              {
                values: Array.from({ length: 26 }, (_, i) => (i >= 22 ? 58 : 49)),
                color: "var(--brand)",
                width: 2.5,
              },
            ]}
            height={170}
            yLabels={["$64", "$43", "$21", "$0"]}
            xLabels={[c.months[0] ?? "", c.months[3] ?? "", c.months[6] ?? ""]}
            label="Cheapest paid plan over 6 months"
          />
        </Panel>
      </Two>
    );
  if (tab === "search")
    return (
      <Two cols="lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Searches where they rank" sub="Google · the ones you also care about">
          <Table
            head={["Search", "Searches / mo", p.name, "You"]}
            widths={[40, 20, 20, 20]}
            rows={p.searches.map((x) => [x.search, x.volume, x.them, x.you])}
          />
        </Panel>
        <Panel
          title="Do AI assistants name them?"
          sub="“Best analytics tool for a startup” · weekly check"
          right={<Sure kind="Sampled" />}
        >
          {p.ai.map((a) => (
            <div
              key={a.assistant}
              className="flex items-center justify-between border-t border-border py-2 text-sm"
            >
              {a.assistant}
              {a.names ? <Chip tone="good">Names them</Chip> : <Chip>Doesn't</Chip>}
            </div>
          ))}
        </Panel>
      </Two>
    );
  if (tab === "ads") {
    const ads = s.ads.rivalAds.filter((a) => a.who === p.name);
    return (
      <Panel
        title="Ads they're running"
        sub="Meta Ad Library (EU and UK) and Google Ads Transparency Center"
        right={<Sure kind="Sampled" />}
      >
        {ads.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-2">No ads seen in the last 30 days.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {ads.map((ad) => (
              <div key={ad.headline} className="overflow-hidden rounded-xl border border-border">
                <div
                  className="flex h-28 items-center justify-center px-4 text-center text-base font-bold"
                  style={{ background: `linear-gradient(135deg, ${color}22, ${color}55)` }}
                >
                  {ad.headline}
                </div>
                <div className="px-3 py-2.5 text-[13px]">{ad.text}</div>
                <div className="border-t border-border bg-muted/50 px-3 py-2 text-xs text-text-2">
                  <b className="text-text">Running {ad.days} days</b> · {ad.note}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    );
  }
  if (tab === "people")
    return (
      <Panel
        title="What people say about them"
        sub={`Hacker News, Reddit, blogs · ${p.people.count} mentions, 90 days`}
        right={<Sure kind="Sampled" />}
      >
        <PeopleSay p={p} />
      </Panel>
    );

  // Overview
  return (
    <div className="flex flex-col gap-4">
      <VsStrip p={p} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.2fr]">
        <section className="card px-5 py-4">
          <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-brand">
            <Sparkles size={15} /> What's going on with {p.name}
          </div>
          <ul>
            {p.take.map((t, i) => (
              <li key={t.title} className={`py-2 ${i ? "border-t border-border" : ""}`}>
                <b className="text-sm">{t.title}</b>
                <div className="mt-0.5 text-[13px] text-text-2">{t.detail}</div>
              </li>
            ))}
          </ul>
        </section>
        <Panel title="Head to head">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            {[
              { title: `Where ${p.name} beats you`, rows: p.beatsYou, tone: "var(--bad)" },
              { title: `Where you beat ${p.name}`, rows: p.youBeat, tone: "var(--good)" },
            ].map((col) => (
              <div key={col.title}>
                <div className="mb-1.5 text-sm font-semibold" style={{ color: col.tone }}>
                  {col.title}
                </div>
                {col.rows.map((r) => (
                  <div key={r.title} className="border-t border-border py-2">
                    <b className="text-sm">{r.title}</b>
                    <div className="text-[13px] text-text-2">{r.detail}</div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <GrowthCharts p={p} months={c.months} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Panel
          title="Latest changes"
          sub="All sources"
          right={
            <Link href={`?tab=changes`} className="text-[13px] text-brand hover:underline">
              See all →
            </Link>
          }
        >
          <Timeline events={p.events} limit={4} />
        </Panel>
        <div className="flex flex-col gap-4">
          <Panel
            title="What people say about them"
            sub={`${p.people.count} mentions, 90 days · sampled`}
          >
            <PeopleSay p={p} />
          </Panel>
          <Panel
            title={`How to win against ${p.name}`}
            sub="Written by AI from everything above · updated with each change"
            right={<Copy size={15} className="text-text-2" aria-hidden="true" />}
          >
            {p.win.map((w, i) => (
              <div key={w.title} className={`py-2.5 ${i ? "border-t border-border" : ""}`}>
                <b className="text-sm">{w.title}</b>
                <div className="mt-0.5 text-[13px] text-text-2">{w.detail}</div>
              </div>
            ))}
          </Panel>
        </div>
      </div>
      <p className="text-xs text-text-2">
        Sources: their website and pricing page (daily), job boards, Meta Ad Library, Google Ads
        Transparency Center, search rankings, AI assistant checks (weekly), Product Hunt, Hacker
        News, Reddit. Visits are estimates.
      </p>
    </div>
  );
}
