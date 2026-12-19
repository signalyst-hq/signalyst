import {
  ArrowRight,
  Bug,
  Eye,
  ListChecks,
  Lock,
  Megaphone,
  MessageSquare,
  Radar,
  ServerCog,
  Sparkles,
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
      "Checks in every 6 hours, full re-research every week",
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
    body: "Analytics, errors and payments sit in different tools. Signalyst lines them up, so a deploy that broke checkout shows up as one story: errors up, failed payments up, upgrades down, with the fix and a prompt for your coding agent.",
    points: [
      "Signups, activation and active users from Amplitude or PostHog",
      "Errors from Sentry next to failed payments from Stripe",
      "Loose ends ranked by how much money or growth they cost",
    ],
    soon: "Soon: a page per feature, with its own usage, errors and conversion",
    shot: "/demo/insights.png",
    path: "?tab=insights",
  },
  {
    id: "signals",
    icon: Megaphone,
    eyebrow: "Signals",
    title: "Hear what the internet says about you, and about them.",
    body: "Where you're listed and where you're missing, who links to your competitors but not to you, whether AI assistants mention you, what people praise and complain about in your competitors' reviews, and every Hacker News thread about you.",
    points: [
      "Listings: Product Hunt, AlternativeTo, directories, launch sites",
      "Google positions from Search Console, and AI answer checks",
      "Competitor praise and complaints, so you know what buyers want",
    ],
    soon: "Soon: Reddit and X mentions, and your own reviews in one place",
    shot: "/demo/signals.png",
    path: "/discovery?tab=visibility",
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

function Shot({ src, alt, href }: { src: string; alt: string; href: string }) {
  return (
    <Link href={href} className="block overflow-hidden rounded-xl border border-border shadow-lg">
      {/* biome-ignore lint/performance/noImgElement: static screenshot */}
      <img src={src} alt={alt} className="w-full" loading="lazy" />
    </Link>
  );
}

export function Landing({ mode, projectId }: { mode: LandingMode; projectId?: string | null }) {
  const demo = mode === "demo";
  /** Where "see it" links go: into the demo project, or to the hosted demo. */
  const see = (path: string) =>
    demo ? (projectId ? `/p/${projectId}${path}` : "/app") : `${DEMO}/app`;
  const primary =
    mode === "demo" ? (
      <Link href={see("")} className="btn btn-primary h-11 px-5 text-[15px]">
        Open the live demo <ArrowRight className="h-4 w-4" />
      </Link>
    ) : mode === "signedIn" ? (
      <Link href="/app" className="btn btn-primary h-11 px-5 text-[15px]">
        Open your dashboard <ArrowRight className="h-4 w-4" />
      </Link>
    ) : mode === "local" ? (
      <form action={skipLoginAction}>
        <button type="submit" className="btn btn-primary h-11 px-5 text-[15px]">
          Open the dashboard <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    ) : (
      <Link href="/signup" className="btn btn-primary h-11 px-5 text-[15px]">
        Get started free <ArrowRight className="h-4 w-4" />
      </Link>
    );

  return (
    <div className="min-h-screen bg-bg">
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

      <header className="sticky top-0 z-30 border-b border-border bg-bg/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5">
          <Link href="/">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-text-2 md:flex">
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
          <div className="ml-auto flex items-center gap-2 text-sm">
            <a href={GITHUB} className="btn btn-ghost hidden sm:inline-flex">
              <GithubIcon /> GitHub
            </a>
            {demo ? (
              <span
                className="btn btn-ghost cursor-not-allowed opacity-50"
                title="Sign up and login are turned off in this demo"
                aria-disabled
              >
                Log in
              </span>
            ) : mode === "signedIn" ? null : (
              <Link href="/login" className="btn btn-ghost">
                Log in
              </Link>
            )}
            {demo ? (
              <Link href={see("")} className="btn btn-primary">
                Open the live demo <ArrowRight className="h-4 w-4" />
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

      <section className="mx-auto max-w-4xl px-6 pt-16 pb-10 text-center">
        <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-text-2">
          {demo
            ? "Live demo · read only · made-up company"
            : "Open source · self-hosted · AI-first"}
        </p>
        <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
          Your AI growth analyst, watching everything that moves your numbers
        </h1>
        <ul className="mx-auto mt-7 flex max-w-2xl flex-col gap-3 text-left text-lg text-text-2">
          <li className="flex gap-3">
            <Radar className="mt-1 h-5 w-5 shrink-0 text-brand" />
            <span>
              <b className="text-text">Competitors, around the clock.</b> Know their next move
              before it costs you a deal, and get the action that wins it back.
            </span>
          </li>
          <li className="flex gap-3">
            <Bug className="mt-1 h-5 w-5 shrink-0 text-brand" />
            <span>
              <b className="text-text">Your product, end to end.</b> Analytics, errors and payments
              lined up, so you see what's working and what's quietly breaking.
            </span>
          </li>
          <li className="flex gap-3">
            <Megaphone className="mt-1 h-5 w-5 shrink-0 text-brand" />
            <span>
              <b className="text-text">Signals from the web.</b> Where you're seen, where you're
              missing, and what people say about you and your rivals.
            </span>
          </li>
        </ul>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          {primary}
          {demo ? (
            <a href={SELF_HOST} className="btn btn-secondary h-11 px-5 text-[15px]">
              <GithubIcon /> Self-host it
            </a>
          ) : (
            <a href={DEMO} className="btn btn-secondary h-11 px-5 text-[15px]">
              <Eye className="h-4 w-4" /> Try the live demo
            </a>
          )}
        </div>
        <p className="mt-4 text-sm text-text-2">
          {demo
            ? "Sign up and login are turned off in this demo. Self-host Signalyst to use your own data."
            : mode === "local"
              ? "Running on this machine, so there's no sign-up. Your data stays in one file here."
              : "Free and open source. Runs on your own computer or server."}
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-8">
        <Shot
          src="/demo/overview.png"
          alt="Signalyst overview: key numbers, the three things to do first, visibility and competitors"
          href={see("")}
        />
      </section>

      {PILLARS.map((p, i) => (
        <section key={p.id} id={p.id} className="mx-auto max-w-6xl scroll-mt-20 px-6 py-16">
          <div
            className={`grid items-center gap-10 md:grid-cols-5 ${i % 2 ? "md:[&>*:first-child]:order-2" : ""}`}
          >
            <div className="md:col-span-2">
              <p className="flex items-center gap-2 text-sm font-medium text-brand">
                <p.icon className="h-4 w-4" /> {p.eyebrow}
              </p>
              <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight">{p.title}</h2>
              <p className="mt-4 text-text-2">{p.body}</p>
              <ul className="mt-5 flex flex-col gap-2 text-sm">
                {p.points.map((t) => (
                  <li key={t} className="flex gap-2">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> {t}
                  </li>
                ))}
              </ul>
              {p.soon && <p className="mt-4 text-xs text-text-2">{p.soon}</p>}
              <Link
                href={see(p.path)}
                className="mt-5 inline-flex items-center gap-1 text-sm text-brand"
              >
                See it in the demo <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="md:col-span-3">
              <Shot src={p.shot} alt={`${p.eyebrow} in Signalyst`} href={see(p.path)} />
            </div>
          </div>
        </section>
      ))}

      <section className="border-y border-border bg-surface/60 py-16">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 md:grid-cols-2">
          <div>
            <p className="flex items-center gap-2 text-sm font-medium text-brand">
              <ListChecks className="h-4 w-4" /> Actions
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">
              Every insight becomes a task, with the prompt to do it.
            </h2>
            <p className="mt-3 text-text-2">
              One ranked list from every page. Open any item for what it is, why it matters, the
              steps, a time estimate and a prompt to paste into Claude Code, Cursor or ChatGPT. Mark
              it done or ignore it.
            </p>
            <div className="mt-5">
              <Shot src="/demo/actions.png" alt="Actions in Signalyst" href={see("/actions")} />
            </div>
          </div>
          <div>
            <p className="flex items-center gap-2 text-sm font-medium text-brand">
              <MessageSquare className="h-4 w-4" /> Ask AI and GTM
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">
              Ask anything, and get a launch plan built on your numbers.
            </h2>
            <p className="mt-3 text-text-2">
              Ask why signups dropped or where your next $500 of ads should go. The GTM page writes
              a 90-day go-to-market plan from your real data, with this week's tasks.
            </p>
            <div className="mt-5">
              <Shot src="/demo/gtm.png" alt="GTM plan in Signalyst" href={see("/strategy")} />
            </div>
          </div>
        </div>
      </section>

      <section id="sources" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-16">
        <h2 className="text-center text-3xl font-semibold tracking-tight">
          Connect what you already use
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-text-2">
          Google sources take one sign-in. The rest take a read-only key. Competitor and visibility
          data comes from public sources with no keys at all.
        </p>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SOURCES.map(([id, name]) => (
            <div
              key={id}
              className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4"
            >
              <SourceIcon source={id} />
              <span className="text-sm font-medium">{name}</span>
            </div>
          ))}
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-surface p-5">
            <p className="text-sm font-medium">Public sources, no keys</p>
            <ul className="mt-3 grid gap-1.5 text-sm text-text-2">
              {PUBLIC_SOURCES.map((s) => (
                <li key={s}>· {s}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-border bg-surface p-5">
            <p className="flex items-center gap-2 text-sm font-medium">
              <ServerCog className="h-4 w-4" /> Bring your own AI
            </p>
            <ul className="mt-3 grid gap-1.5 text-sm text-text-2">
              <li>· Claude Code or Gemini CLI: uses the sign-in you already have</li>
              <li>· Anthropic or Gemini API key, for servers</li>
              <li>· Ollama, fully offline</li>
            </ul>
            <p className="mt-4 flex items-center gap-2 text-sm text-text-2">
              <Lock className="h-4 w-4" /> Read-only keys, encrypted. The AI only sees totals.
            </p>
          </div>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-6 py-16">
        <h2 className="text-center text-3xl font-semibold tracking-tight">Questions</h2>
        <div className="mt-8 divide-y divide-border rounded-xl border border-border bg-surface">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group p-5">
              <summary className="cursor-pointer list-none font-medium">{q}</summary>
              <p className="mt-2 text-sm text-text-2">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-20 text-center">
        <h2 className="text-2xl font-semibold tracking-tight">Run it on your own data</h2>
        <p className="mt-3 text-text-2">
          Free and open source (AGPL-3.0). Clone it, start it, and connect your tools.
        </p>
        <pre className="mx-auto mt-6 max-w-md overflow-x-auto rounded-lg border border-border bg-surface p-4 text-left text-sm">
          {`git clone ${GITHUB}.git
cd signalyst && pnpm install
pnpm build && pnpm start`}
        </pre>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {demo ? (
            <a href={SELF_HOST} className="btn btn-primary">
              Self-hosting guide
            </a>
          ) : (
            primary
          )}
          <a href={GITHUB} className="btn btn-secondary">
            <GithubIcon /> Star on GitHub
          </a>
        </div>
      </section>

      <footer className="border-t border-border py-6 text-center text-xs text-text-2">
        {demo
          ? "Acme and its competitors are made up. Every number in this demo is generated."
          : "Signalyst is open source under AGPL-3.0. Connectors are MIT."}
      </footer>
    </div>
  );
}
