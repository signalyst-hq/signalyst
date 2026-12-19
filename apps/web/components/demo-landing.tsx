import {
  ArrowRight,
  BookOpen,
  Eye,
  ListChecks,
  Lock,
  MessageSquare,
  Rocket,
  Search,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { GithubIcon, Logo } from "@/components/logo";

const GITHUB = "https://github.com/signalyst-hq/signalyst";
const SELF_HOST = `${GITHUB}#run-it`;

const FEATURES = [
  {
    icon: Sparkles,
    title: "Insights",
    text: "The AI reads your analytics, revenue, search and errors together and tells you what changed and why.",
    shot: "/demo/insights.png",
    href: "/app?tab=insights",
  },
  {
    icon: ListChecks,
    title: "Actions",
    text: "Every suggestion in one ranked list. Each one opens with a plain explanation and a prompt to paste into your coding agent.",
    shot: "/demo/actions.png",
    href: "/actions",
  },
  {
    icon: Eye,
    title: "Competitors",
    text: "The same facts for each rival as for you: pricing, ratings, hiring, listings, search. You see where you're ahead or behind, and what changed.",
    shot: "/demo/competitors.png",
    href: "/competitors",
  },
  {
    icon: Rocket,
    title: "GTM plan",
    text: "A 90-day go-to-market plan built from your real numbers, with this week's tasks.",
    shot: "/demo/gtm.png",
    href: "/strategy",
  },
];

const MORE = [
  { icon: MessageSquare, text: "Ask AI about your own numbers in plain words." },
  { icon: Search, text: "Search Console rankings, listings and backlinks you're missing." },
  { icon: Lock, text: "Runs on your machine. Your data stays in one SQLite file." },
  {
    icon: BookOpen,
    text: "Bring your own AI: Claude Code, Gemini CLI, an API key, or Ollama offline.",
  },
];

/** The landing page of the read-only public demo (SIGNALYST_DEMO=1). */
export function DemoLanding({ projectId }: { projectId: string | null }) {
  const app = (path: string) =>
    projectId
      ? path.startsWith("/app")
        ? `/p/${projectId}${path.slice(4)}`
        : `/p/${projectId}${path}`
      : "/app";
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
              "Open-source, self-hosted AI analytics. An AI growth analyst that reads GA4, Search Console, Stripe, Amplitude and more, explains what changed and tracks competitors.",
            license: "https://www.gnu.org/licenses/agpl-3.0.html",
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            codeRepository: GITHUB,
            url: GITHUB,
          }),
        }}
      />
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2 text-sm">
          <a href={GITHUB} className="btn btn-ghost">
            <GithubIcon /> GitHub
          </a>
          <span
            className="btn btn-secondary cursor-not-allowed opacity-50"
            title="Sign up and login are turned off in this demo"
            aria-disabled
          >
            Log in
          </span>
          <Link href={app("/app")} className="btn btn-primary">
            Open the live demo <ArrowRight className="h-4 w-4" />
          </Link>
        </nav>
      </header>

      <section className="mx-auto max-w-4xl px-6 pt-14 pb-10 text-center">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-text-2">
          Live demo · read only · made-up company
        </p>
        <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
          Open-source, self-hosted, AI-first analytics
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-balance text-lg text-text-2">
          Signalyst connects to the tools a small product already uses, has an AI read them
          together, and tells you what changed and what to do this week.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={app("/app")} className="btn btn-primary h-11 px-5 text-[15px]">
            Open the live demo <ArrowRight className="h-4 w-4" />
          </Link>
          <a href={SELF_HOST} className="btn btn-secondary h-11 px-5 text-[15px]">
            <GithubIcon /> Self-host it
          </a>
        </div>
        <p className="mt-4 text-sm text-text-2">
          Sign up and login are turned off in this demo. Self-host Signalyst to use your own data.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-6">
        <Link
          href={app("/app")}
          className="block overflow-hidden rounded-2xl border border-border shadow-xl"
        >
          {/* biome-ignore lint/performance/noImgElement: static screenshot */}
          <img
            src="/demo/overview.png"
            alt="Signalyst overview of the demo company Acme"
            className="w-full"
          />
        </Link>
      </section>

      <section className="mx-auto max-w-6xl space-y-16 px-6 py-16">
        {FEATURES.map((f, i) => (
          <div
            key={f.title}
            className={`grid items-center gap-8 md:grid-cols-5 ${i % 2 ? "md:[&>*:first-child]:order-2" : ""}`}
          >
            <div className="md:col-span-2">
              <f.icon className="mb-3 h-6 w-6 text-brand" />
              <h2 className="text-2xl font-semibold tracking-tight">{f.title}</h2>
              <p className="mt-3 text-text-2">{f.text}</p>
              <Link
                href={app(f.href)}
                className="mt-4 inline-flex items-center gap-1 text-sm text-brand"
              >
                See it in the demo <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <Link
              href={app(f.href)}
              className="block overflow-hidden rounded-xl border border-border shadow-lg md:col-span-3"
            >
              {/* biome-ignore lint/performance/noImgElement: static screenshot */}
              <img src={f.shot} alt={`${f.title} in Signalyst`} className="w-full" />
            </Link>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MORE.map((m) => (
            <div key={m.text} className="rounded-xl border border-border bg-surface p-5">
              <m.icon className="mb-3 h-5 w-5 text-brand" />
              <p className="text-sm text-text-2">{m.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-20 text-center">
        <h2 className="text-2xl font-semibold tracking-tight">Run it on your own data</h2>
        <p className="mt-3 text-text-2">
          Free and open source (AGPL-3.0). Clone the repo, run two commands, and connect your tools
          with read-only keys.
        </p>
        <pre className="mx-auto mt-6 max-w-md overflow-x-auto rounded-lg border border-border bg-surface p-4 text-left text-sm">
          {`git clone ${GITHUB}.git
cd signalyst && pnpm install
pnpm build && pnpm start`}
        </pre>
        <div className="mt-6 flex justify-center gap-3">
          <a href={SELF_HOST} className="btn btn-primary">
            Self-hosting guide
          </a>
          <a href={GITHUB} className="btn btn-secondary">
            <GithubIcon /> Star on GitHub
          </a>
        </div>
      </section>

      <footer className="border-t border-border py-6 text-center text-xs text-text-2">
        Acme and its competitors are made up. Every number in this demo is generated.
      </footer>
    </div>
  );
}
