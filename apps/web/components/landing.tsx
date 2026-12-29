import {
  ArrowRight,
  Bug,
  Check,
  ChevronDown,
  Eye,
  KeyRound,
  ListChecks,
  Lock,
  Megaphone,
  MessageSquare,
  Radar,
  ServerCog,
  Star,
} from "lucide-react";
import Link from "next/link";
import { skipLoginAction } from "@/app/(auth)/actions";
import { GithubIcon, Logo } from "@/components/logo";
import { SourceIcon } from "@/components/ui";

export const GITHUB = "https://github.com/signalyst-hq/signalyst";
const SELF_HOST = `${GITHUB}#run-it`;
export const DEMO = "https://signalyst.dataotto.com";

/**
 * Who is looking at the landing page decides only the buttons:
 * demo = the public read-only demo (no login), signedIn = open the app,
 * local = this machine only (skip sign-up), public = sign up / log in.
 */
export type LandingMode = "demo" | "signedIn" | "local" | "public";

const SOURCES = [
  ["ga4", "Google Analytics"],
  ["gsc", "Search Console"],
  ["stripe", "Stripe"],
  ["amplitude", "Amplitude"],
  ["posthog", "PostHog"],
  ["sentry", "Sentry"],
  ["cloudflare", "Cloudflare"],
  ["hn", "Hacker News"],
] as const;

const PUBLIC_SOURCES = [
  "Competitor websites and pricing pages",
  "App Store ratings",
  "Greenhouse, Lever and Ashby job boards",
  "Blog and RSS feeds",
  "Hacker News search",
  "GitHub, Bluesky and Discord",
  "Domain age and traffic rank",
];

const PILLARS = [
  {
    id: "competitors",
    icon: Radar,
    eyebrow: "Competitor intelligence",
    title: "Know every move your competitors make, and answer it first.",
    body: "Signalyst finds your competitors and keeps watching them around the clock: pricing, launches, hiring, reviews, listings and search. It scores you against each one in eight areas, so you stop competing blind, and turns every move into an action that helps you win the deal.",
    points: [
      "Re-checks on the schedule you pick, or when you click",
      "Monitoring feed with links: price cuts, launches, new pages, sales hires",
      "Ahead or behind, area by area, with what to do about each",
    ],
    shot: "/demo/competitors.png",
    path: "/competitors",
  },
  {
    id: "product",
    icon: Bug,
    eyebrow: "Product performance",
    title: "See what's working in your product, and what's quietly breaking it.",
    body: "Analytics, errors and payments sit in different tools. Signalyst groups your events, pages and errors into the features you'd name, like Sign up, Checkout or Search, and shows how each one is doing. A deploy that broke checkout shows up as one story: errors up, completed checkouts down, with the fix and a prompt for your coding agent.",
    points: [
      "A card per feature: usage, page visits, errors and goal completions",
      "Status for each: healthy, watch, broken or barely used",
      "Loose ends, like a new error or a step people drop at, with the next step",
    ],
    shot: "/demo/features.png",
    path: "/features",
  },
  {
    id: "signals",
    icon: Megaphone,
    eyebrow: "Signals",
    title: "Hear what the internet says about you, and about them.",
    body: "Mentions of you on Hacker News, Reddit, X, Bluesky, blogs and YouTube, your ratings on the App Store, Product Hunt and G2, and what people praise, complain about and ask for. Plus threads on Reddit, forums and Hacker News where your product answers someone's question, where you're listed and missing, and whether AI assistants name you.",
    points: [
      "Every mention with a link, marked praise, complaint, question or request",
      "Your ratings and review counts in one place",
      "Open threads where people ask for what you make, and posts worth writing",
      "Listings, Search Console positions and AI answer checks",
    ],
    shot: "/demo/mentions.png",
    path: "/discovery?tab=mentions",
  },
];

const FAQ: [string, string][] = [
  [
    "Is it really free?",
    "Yes. Signalyst is open source under AGPL-3.0 and has no limits when you host it yourself. A hosted cloud version comes later for people who don't want to run a server.",
  ],
  [
    "Which AI does it use?",
    "Yours. It runs on the Claude Code or Gemini CLI sign-in you already have, an Anthropic or Gemini API key, or fully offline with Ollama.",
  ],
  [
    "What does the AI see?",
    "Daily totals and top lists, like “visits from Google: 412”. Never customer names, emails or raw events.",
  ],
  [
    "Can it change anything in my tools?",
    "No. Every connection uses a read-only key, stored encrypted on your own machine.",
  ],
  [
    "How is it different from Databox or Semrush?",
    "Those show you charts and rankings and leave the reading to you. Signalyst reads your numbers, your competitors and the web together, tells you what changed and why, and hands you the next action. And it's free.",
  ],
];

/** Stars on the public repo, cached for an hour. Null when GitHub can't be reached. */
async function githubStars(): Promise<number | null> {
  try {
    const res = await fetch("https://api.github.com/repos/signalyst-hq/signalyst", {
      headers: { accept: "application/vnd.github+json", "user-agent": "SignalystBot/0.1" },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { stargazers_count?: number };
    return typeof j.stargazers_count === "number" ? j.stargazers_count : null;
  } catch {
    return null;
  }
}

const fmtStars = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : `${n}`;

/** "Star on GitHub" with the live count, the way open-source products show it. */
function GithubButton({ stars, size = "md" }: { stars: number | null; size?: "sm" | "md" }) {
  const big = size === "md";
  return (
    <a
      href={GITHUB}
      className={`btn btn-secondary ${big ? "h-11! px-4! text-[15px]!" : "h-9! px-3!"} gap-2`}
      aria-label="Star Signalyst on GitHub"
    >
      <GithubIcon size={big ? 18 : 16} />
      <span>Star on GitHub</span>
      {stars !== null && stars >= 10 && (
        <span className="ml-0.5 inline-flex items-center gap-1 border-l border-border pl-2 text-text-2">
          <Star className="h-3.5 w-3.5" /> {fmtStars(stars)}
        </span>
      )}
    </a>
  );
}

/**
 * A screenshot of the app in a browser window. crop hides the app's own sidebar
 * and top bar so the part that matters is big enough to read.
 */
function Shot({
  src,
  alt,
  href,
  url,
  crop = false,
  priority = false,
}: {
  src: string;
  alt: string;
  href: string;
  url: string;
  crop?: boolean;
  priority?: boolean;
}) {
  return (
    <Link
      href={href}
      className="group block overflow-hidden rounded-xl border border-border bg-surface shadow-[0_24px_60px_-28px_rgb(15_23_42/0.35)] ring-1 ring-black/[0.02] transition-transform duration-300 hover:-translate-y-0.5"
    >
      <div className="flex h-9 items-center gap-1.5 border-b border-border bg-muted/70 px-3.5">
        <span className="h-2.5 w-2.5 rounded-full bg-text-2/20" />
        <span className="h-2.5 w-2.5 rounded-full bg-text-2/20" />
        <span className="h-2.5 w-2.5 rounded-full bg-text-2/20" />
        <span className="mx-auto hidden max-w-[60%] truncate rounded-md bg-surface px-3 py-0.5 text-[11px] text-text-2 sm:block">
          {url}
        </span>
      </div>
      {crop ? (
        // The screenshots are 1440×900; the content area starts 248px in and 56px down.
        <div className="aspect-[1192/844] overflow-hidden">
          {/* biome-ignore lint/performance/noImgElement: static screenshot */}
          <img
            src={src}
            alt={alt}
            loading={priority ? "eager" : "lazy"}
            className="block max-w-none"
            style={{ width: "120.805%", marginLeft: "-20.805%", marginTop: "-4.698%" }}
          />
        </div>
      ) : (
        // biome-ignore lint/performance/noImgElement: static screenshot
        <img src={src} alt={alt} loading={priority ? "eager" : "lazy"} className="block w-full" />
      )}
    </Link>
  );
}

function Eyebrow({ icon: Icon, children }: { icon: typeof Radar; children: React.ReactNode }) {
  return (
    <p className="inline-flex w-fit items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand">
      <Icon className="h-3.5 w-3.5" /> {children}
    </p>
  );
}

export async function Landing({
  mode,
  projectId,
}: {
  mode: LandingMode;
  projectId?: string | null;
}) {
  const demo = mode === "demo";
  const stars = await githubStars();
  /** Where "see it" links go: into the demo project, or to the hosted demo. */
  const see = (path: string) =>
    demo ? (projectId ? `/p/${projectId}${path}` : "/app") : `${DEMO}/app`;
  const big = "btn btn-primary h-11! w-full px-5! text-[15px]! sm:w-auto";
  const primary =
    mode === "demo" ? (
      <Link href={see("")} className={big}>
        Open the live demo <ArrowRight className="h-4 w-4" />
      </Link>
    ) : mode === "signedIn" ? (
      <Link href="/app" className={big}>
        Open your dashboard <ArrowRight className="h-4 w-4" />
      </Link>
    ) : mode === "local" ? (
      <form action={skipLoginAction} className="w-full sm:w-auto">
        <button type="submit" className={big}>
          Open the dashboard <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    ) : (
      <Link href="/signup" className={big}>
        Get started free <ArrowRight className="h-4 w-4" />
      </Link>
    );
  const host = "signalyst.dataotto.com";

  return (
    <div className="min-h-screen overflow-x-clip bg-bg">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static JSON-LD for search engines
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "Signalyst",
            applicationCategory: "BusinessApplication",
            operatingSystem: "macOS, Linux, Windows (self-hosted, Node.js)",
            description:
              "Open-source, self-hosted AI growth analyst: competitor intelligence around the clock, product performance from your analytics, errors and payments, and signals about what people say about you.",
            license: "https://www.gnu.org/licenses/agpl-3.0.html",
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            codeRepository: GITHUB,
            url: DEMO,
          }),
        }}
      />

      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-border bg-bg/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5 sm:px-6">
          <Link href="/" className="shrink-0">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-text-2 lg:flex">
            <a href="#competitors" className="hover:text-text">
              Competitors
            </a>
            <a href="#product" className="hover:text-text">
              Product
            </a>
            <a href="#signals" className="hover:text-text">
              Signals
            </a>
            <a href="#sources" className="hover:text-text">
              Sources
            </a>
            <a href="#faq" className="hover:text-text">
              FAQ
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-1.5 text-sm sm:gap-2">
            <a
              href={GITHUB}
              className="btn btn-ghost gap-1.5 px-2.5!"
              aria-label="Signalyst on GitHub"
            >
              <GithubIcon size={17} />
              <span className="hidden sm:inline">GitHub</span>
              {stars !== null && stars >= 10 && (
                <span className="hidden text-xs text-text-2 sm:inline">{fmtStars(stars)}</span>
              )}
            </a>
            {demo ? (
              <span
                className="btn btn-ghost hidden! cursor-not-allowed opacity-50 sm:inline-flex!"
                title="Sign up and login are turned off in this demo"
                aria-disabled
              >
                Log in
              </span>
            ) : mode === "signedIn" ? null : (
              <Link href="/login" className="btn btn-ghost hidden! sm:inline-flex!">
                Log in
              </Link>
            )}
            {demo ? (
              <Link href={see("")} className="btn btn-primary">
                <span className="sm:hidden">Open demo</span>
                <span className="hidden sm:inline">Open the live demo</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : mode === "signedIn" ? (
              <Link href="/app" className="btn btn-primary">
                Open app <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link href="/signup" className="btn btn-primary">
                Get started
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[640px] bg-[radial-gradient(60%_50%_at_50%_0%,var(--brand-soft),transparent)]"
        />
        <div className="relative mx-auto max-w-5xl px-5 pt-14 text-center sm:px-6 sm:pt-20">
          <a
            href={GITHUB}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-surface py-1 pr-3 pl-1.5 text-xs text-text-2 shadow-[var(--shadow-sm)] transition-colors hover:text-text"
          >
            <span className="inline-flex items-center gap-1 rounded-full bg-text px-2 py-0.5 font-medium whitespace-nowrap text-bg">
              <GithubIcon size={12} /> Open source
            </span>
            <span className="whitespace-nowrap sm:hidden">
              {demo ? "Live demo · read only" : "AGPL-3.0 · self-hosted"}
            </span>
            <span className="hidden whitespace-nowrap sm:inline">
              {demo
                ? "Live demo · read only · made-up company"
                : "AGPL-3.0 · self-hosted · AI-first"}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
          <h1 className="mx-auto mt-6 max-w-5xl text-balance text-[38px] leading-[1.08] font-semibold tracking-tight sm:text-[56px]">
            Your AI growth analyst, watching everything that moves your numbers
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-balance text-lg text-text-2 sm:text-xl">
            Signalyst reads your analytics, revenue, search and competitors, then tells you what
            changed and what to do this week.
          </p>
          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            {primary}
            <GithubButton stars={stars} />
          </div>
          <p className="mt-4 text-sm text-text-2">
            {demo ? (
              <>
                Sign up and login are turned off in this demo.{" "}
                <a href={SELF_HOST} className="text-brand hover:underline">
                  Self-host Signalyst
                </a>{" "}
                to use your own data.
              </>
            ) : mode === "local" ? (
              <>
                Running on this machine, so there's no sign-up.{" "}
                <a href={DEMO} className="text-brand hover:underline">
                  Or try the live demo
                </a>
              </>
            ) : (
              <>
                Free and open source. Runs on your own computer or server.{" "}
                <a
                  href={DEMO}
                  className="inline-flex items-center gap-1 text-brand hover:underline"
                >
                  <Eye className="h-3.5 w-3.5" /> Try the live demo
                </a>
              </>
            )}
          </p>
          <p className="mx-auto mt-7 max-w-3xl text-[13px] leading-relaxed text-text-2">
            <span className="mr-1.5 inline-block text-text-2/70">Connects to</span>
            {SOURCES.map(([id, name], i) => (
              <span key={id} className="inline-block whitespace-nowrap">
                <span className="font-medium text-text/80">{name}</span>
                {i < SOURCES.length - 1 && <span className="mx-1.5 text-text-2/40">·</span>}
              </span>
            ))}
          </p>
        </div>

        <div className="relative mx-auto mt-12 max-w-6xl px-5 sm:mt-14 sm:px-6">
          <div className="max-h-[640px] overflow-hidden rounded-xl [mask-image:linear-gradient(to_bottom,black_75%,transparent)]">
            <Shot
              src="/demo/overview.png"
              alt="Signalyst overview: key numbers, the three things to do first, visibility and competitors"
              href={see("")}
              url={`${host}/overview`}
              priority
            />
          </div>
        </div>

        {/* The three pillars, at a glance */}
        <div className="mx-auto -mt-4 grid max-w-6xl gap-4 px-5 sm:px-6 md:grid-cols-3">
          {[
            {
              icon: Radar,
              href: "#competitors",
              title: "Competitors, around the clock.",
              text: "Know their next move before it costs you a deal, and get the action that wins it back.",
            },
            {
              icon: Bug,
              href: "#product",
              title: "Your product, end to end.",
              text: "Analytics, errors and payments lined up, so you see what's working and what's quietly breaking.",
            },
            {
              icon: Megaphone,
              href: "#signals",
              title: "Signals from the web.",
              text: "Where you're seen, where you're missing, what people say about you, and threads where you can help.",
            },
          ].map((c) => (
            <a
              key={c.title}
              href={c.href}
              className="group rounded-xl border border-border bg-surface p-5 shadow-[0_8px_24px_-16px_rgb(15_23_42/0.25)] transition-colors hover:border-brand/40"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                <c.icon className="h-[18px] w-[18px]" />
              </span>
              <p className="mt-3 font-semibold">{c.title}</p>
              <p className="mt-1 text-sm text-text-2">{c.text}</p>
            </a>
          ))}
        </div>
      </section>

      {/* Pillars */}
      <div className="mt-10 sm:mt-16">
        {PILLARS.map((p, i) => (
          <section
            key={p.id}
            id={p.id}
            className={`scroll-mt-16 py-16 sm:py-20 ${i % 2 ? "border-y border-border bg-surface/60" : ""}`}
          >
            <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 sm:px-6 lg:grid-cols-12 lg:gap-14">
              <div className={`lg:col-span-5 ${i % 2 ? "lg:order-2" : ""}`}>
                <Eyebrow icon={p.icon}>{p.eyebrow}</Eyebrow>
                <h2 className="mt-4 text-balance text-3xl leading-tight font-semibold tracking-tight sm:text-[34px]">
                  {p.title}
                </h2>
                <p className="mt-4 text-text-2">{p.body}</p>
                <ul className="mt-6 flex flex-col gap-3 text-sm">
                  {p.points.map((t) => (
                    <li key={t} className="flex gap-3">
                      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      {t}
                    </li>
                  ))}
                </ul>
                <div className="mt-6">
                  <Link
                    href={see(p.path)}
                    className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
                  >
                    See it in the demo <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
              <div className={`lg:col-span-7 ${i % 2 ? "lg:order-1" : ""}`}>
                <Shot
                  src={p.shot}
                  alt={`${p.eyebrow} in Signalyst`}
                  href={see(p.path)}
                  url={`${host}${p.path.startsWith("?") ? "" : p.path.split("?")[0]}`}
                  crop
                />
              </div>
            </div>
          </section>
        ))}
      </div>

      {/* Actions + Ask AI */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              From insight to done, without leaving the page
            </h2>
          </div>
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            {[
              {
                icon: ListChecks,
                eyebrow: "Actions",
                title: "Every insight becomes a task, with the prompt to do it.",
                text: "One ranked list from every page. Open any item for what it is, why it matters, the steps, a time estimate and a prompt to paste into Claude Code, Cursor or ChatGPT. Mark it done or ignore it.",
                shot: "/demo/actions.png",
                path: "/actions",
                url: "actions",
              },
              {
                icon: MessageSquare,
                eyebrow: "Ask AI and GTM",
                title: "Ask anything, and get a launch plan built on your numbers.",
                text: "Ask why signups dropped or where your next $500 of ads should go. The GTM page writes a 90-day go-to-market plan from your real data, with this week's tasks.",
                shot: "/demo/gtm.png",
                path: "/strategy",
                url: "gtm",
              },
            ].map((c) => (
              <div
                key={c.eyebrow}
                className="flex flex-col rounded-2xl border border-border bg-surface p-6 sm:p-8"
              >
                <Eyebrow icon={c.icon}>{c.eyebrow}</Eyebrow>
                <h3 className="mt-4 text-xl font-semibold tracking-tight sm:text-2xl">{c.title}</h3>
                <p className="mt-3 text-text-2">{c.text}</p>
                <div className="mt-6 flex-1" />
                <Shot
                  src={c.shot}
                  alt={`${c.eyebrow} in Signalyst`}
                  href={see(c.path)}
                  url={`${host}/${c.url}`}
                  crop
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sources */}
      <section
        id="sources"
        className="scroll-mt-16 border-y border-border bg-surface/60 py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-5 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Connect what you already use
            </h2>
            <p className="mt-4 text-text-2">
              Google sources take one sign-in. The rest take a read-only key. Competitor and
              visibility data comes from public sources with no keys at all.
            </p>
          </div>
          <div className="mt-12 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SOURCES.map(([id, name]) => (
              <div
                key={id}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3.5"
              >
                <SourceIcon source={id} />
                <span className="truncate text-sm font-medium">{name}</span>
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface p-6">
              <p className="flex items-center gap-2 font-medium">
                <KeyRound className="h-4 w-4 text-brand" /> Public sources, no keys
              </p>
              <ul className="mt-4 grid gap-x-6 gap-y-2.5 text-sm text-text-2 sm:grid-cols-2">
                {PUBLIC_SOURCES.map((s) => (
                  <li key={s} className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> {s}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col rounded-xl border border-border bg-surface p-6">
              <p className="flex items-center gap-2 font-medium">
                <ServerCog className="h-4 w-4 text-brand" /> Bring your own AI
              </p>
              <ul className="mt-4 grid gap-2.5 text-sm text-text-2">
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> Claude Code or Gemini
                  CLI: uses the sign-in you already have
                </li>
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> Anthropic or Gemini API
                  key, for servers
                </li>
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> Ollama, fully offline
                </li>
              </ul>
              <p className="mt-auto flex items-center gap-2 border-t border-border pt-4 text-sm text-text-2">
                <Lock className="h-4 w-4 shrink-0" /> Read-only keys, encrypted. The AI only sees
                totals.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-16 py-16 sm:py-20">
        <div className="mx-auto max-w-3xl px-5 sm:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight sm:text-4xl">
            Questions
          </h2>
          <div className="mt-10 divide-y divide-border rounded-2xl border border-border bg-surface">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown className="h-4 w-4 shrink-0 text-text-2 transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-text-2">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Self-host */}
      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-6 sm:pb-24">
        <div className="grid items-center gap-10 rounded-2xl border border-border bg-surface p-7 sm:p-10 lg:grid-cols-2">
          <div>
            <h2 className="text-balance text-3xl font-semibold tracking-tight">
              Run it on your own data
            </h2>
            <p className="mt-3 text-text-2">
              Free and open source (AGPL-3.0). Clone it, start it, and connect your tools.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              {demo ? (
                <a href={SELF_HOST} className={big}>
                  Self-hosting guide <ArrowRight className="h-4 w-4" />
                </a>
              ) : (
                primary
              )}
              <GithubButton stars={stars} />
            </div>
          </div>
          <pre className="overflow-x-auto rounded-xl border border-border bg-muted/60 p-5 text-left text-[13px] leading-relaxed">
            <span className="text-text-2"># Node 22+ and pnpm</span>
            {`
git clone ${GITHUB}.git
cd signalyst && pnpm install
pnpm build && pnpm start`}
          </pre>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-text-2 sm:flex-row sm:px-6">
          <div className="flex items-center gap-3">
            <Logo />
          </div>
          <p className="text-center text-xs">
            {demo
              ? "Acme and its competitors are made up. Every number in this demo is generated."
              : "Signalyst is open source under AGPL-3.0. Connectors are MIT."}
          </p>
          <div className="flex items-center gap-4">
            <a href={GITHUB} className="hover:text-text">
              GitHub
            </a>
            <a href={DEMO} className="hover:text-text">
              Demo
            </a>
            <a href={`${GITHUB}/blob/main/LICENSE`} className="hover:text-text">
              License
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
