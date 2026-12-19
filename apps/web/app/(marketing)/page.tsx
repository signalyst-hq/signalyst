import {
  ArrowRight,
  BellRing,
  Bug,
  Check,
  Code2,
  CreditCard,
  KeyRound,
  LineChart,
  Lock,
  Megaphone,
  Newspaper,
  Plug,
  Rocket,
  ServerCog,
  Sparkles,
  Target,
  TrendingDown,
  Users,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { skipLoginAction } from "@/app/(auth)/actions";
import { DemoLanding } from "@/components/demo-landing";
import { GithubIcon, Logo } from "@/components/logo";
import { SourceIcon } from "@/components/ui";
import { currentUser, landingEnabled, localBypassAllowed } from "@/lib/auth";
import { demoMode } from "@/lib/demo";
import { projectsList } from "@/lib/server";

export async function generateMetadata() {
  if (!demoMode()) return { title: "Signalyst · Know why your numbers moved" };
  const title = "Signalyst live demo · Open-source, self-hosted AI analytics";
  const description =
    "Try Signalyst without signing up: an open-source, self-hosted AI growth analyst that reads GA4, Search Console, Stripe and more, explains what changed and tracks competitors. A free alternative to Databox.";
  return {
    title,
    description,
    keywords: [
      "open source analytics",
      "self-hosted analytics",
      "AI analytics",
      "Databox alternative",
      "open source Databox alternative",
      "Geckoboard alternative",
      "KPI dashboard",
      "startup metrics",
    ],
    openGraph: { title, description, type: "website", images: ["/demo/overview.png"] },
    twitter: { card: "summary_large_image", title, description, images: ["/demo/overview.png"] },
  };
}

const GITHUB = "https://github.com/signalyst-hq/signalyst";

const INTEGRATIONS = [
  ["stripe", "Stripe"],
  ["ga4", "Google Analytics"],
  ["gsc", "Search Console"],
  ["amplitude", "Amplitude"],
  ["posthog", "PostHog"],
  ["cloudflare", "Cloudflare"],
  ["sentry", "Sentry"],
  ["hn", "Hacker News"],
] as const;

const FAQ = [
  [
    "Is it really free?",
    "Yes. The self-hosted version is open source under AGPL and has no limits. A hosted cloud version, for people who don't want to run a server, comes later.",
  ],
  [
    "What does the AI see?",
    "Daily totals and top-10 lists, like “visits from Google: 412”. Never customer names, emails, raw events or stack traces.",
  ],
  [
    "Which AI model does it use?",
    "Bring your own key: Claude, OpenAI, or a local model through Ollama. Without a key you still get every chart and alert.",
  ],
  [
    "Can it change anything in my tools?",
    "No. Every connection uses a read-only key, stored encrypted on your server.",
  ],
  [
    "How is this different from a dashboard tool?",
    "Dashboards show what happened. Signalyst lines up your tools by date and tells you why it happened, how sure it is, and what to do.",
  ],
] as const;

function Nav({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5">
        <Link href="/">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-text-2 md:flex">
          <a href="#product" className="hover:text-text">
            Product
          </a>
          <a href="#integrations" className="hover:text-text">
            Integrations
          </a>
          <a href="#pricing" className="hover:text-text">
            Pricing
          </a>
          <a href="#faq" className="hover:text-text">
            FAQ
          </a>
          <a href={GITHUB} className="hover:text-text">
            Docs
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a href={GITHUB} className="btn btn-ghost hidden sm:inline-flex">
            <GithubIcon size={16} /> GitHub
          </a>
          {signedIn ? (
            <Link href="/app" className="btn btn-primary">
              Open app <ArrowRight size={14} />
            </Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost">
                Log in
              </Link>
              <Link href="/signup" className="btn btn-primary">
                Get started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/** The product, drawn in HTML with sample numbers. */
function ProductPicture() {
  const bars = [
    38, 42, 40, 47, 30, 28, 45, 49, 52, 48, 55, 36, 33, 50, 54, 58, 53, 60, 41, 38, 56, 51, 47, 44,
    49, 35, 31, 42,
  ];
  return (
    <div className="card overflow-hidden text-left shadow-2xl">
      <div className="flex items-center gap-1.5 border-b border-border bg-muted/60 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-text-2/25" />
        <span className="h-2.5 w-2.5 rounded-full bg-text-2/25" />
        <span className="h-2.5 w-2.5 rounded-full bg-text-2/25" />
        <span className="ml-3 text-xs text-text-2">Acme · Overview</span>
      </div>
      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[1fr_1.3fr]">
        <div className="rounded-lg border border-border p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-brand">
            <Sparkles size={13} /> This week
          </div>
          <p className="mt-2 text-[15px] leading-snug font-semibold">
            Revenue is healthy, but checkout errors and a search drop need you.
          </p>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-text-2">
            <li className="flex gap-2">
              <span className="badge badge-bad shrink-0">Errors ×7</span> since Monday's deploy,
              failed payments up too
            </li>
            <li className="flex gap-2">
              <span className="badge badge-bad shrink-0">−18%</span> search clicks, one query
              slipped from #4 to #9
            </li>
            <li className="flex gap-2">
              <span className="badge badge-good shrink-0">+4.1%</span> MRR, new pricing is working
            </li>
          </ul>
        </div>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-border bg-border">
            {[
              ["MRR", "$14.6k", "+4.1%", true],
              ["Visits", "61.2k", "−6.3%", false],
              ["Signups", "1,642", "−9.4%", false],
            ].map(([l, v, c, good]) => (
              <div key={String(l)} className="bg-surface p-3">
                <div className="text-xs text-text-2">{l}</div>
                <div className="num mt-0.5 text-lg font-semibold">{v}</div>
                <span className={`badge num mt-1 ${good ? "badge-good" : "badge-bad"}`}>{c}</span>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-border p-3">
            <div className="mb-2 flex justify-between text-xs text-text-2">
              <span className="font-medium text-text">Visits per day</span>
              <span>Last 28 days</span>
            </div>
            <div className="flex h-24 items-end gap-[3px]">
              {bars.map((h, i) => (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: static chart
                  key={i}
                  className="flex-1 rounded-t-sm bg-brand"
                  style={{ height: `${h * 1.6}%`, opacity: i > 20 ? 0.55 : 0.85 }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center">
      <div className="mb-3 text-sm font-medium text-brand">{eyebrow}</div>
      <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {body && <p className="mt-4 text-lg text-text-2">{body}</p>}
    </div>
  );
}

function SkipLink() {
  return (
    <form action={skipLoginAction} className="inline">
      <button type="submit" className="font-medium text-brand hover:underline">
        Skip sign-up and look around
      </button>
    </form>
  );
}

export default async function LandingPage() {
  if (demoMode()) {
    await currentUser();
    return <DemoLanding projectId={(await projectsList())[0]?.id ?? null} />;
  }
  const user = await currentUser();
  if (!landingEnabled()) redirect(user ? "/app" : "/login");

  return (
    <div className="bg-bg">
      <Nav signedIn={Boolean(user)} />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px]"
          style={{
            background:
              "radial-gradient(60% 50% at 50% 0%, color-mix(in srgb, var(--brand) 12%, transparent), transparent)",
          }}
        />
        <div className="relative mx-auto max-w-6xl px-5 pt-20 pb-16 text-center sm:pt-28">
          <a
            href={GITHUB}
            className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-sm text-text-2 hover:text-text"
          >
            <span className="badge badge-brand">New</span> Open source and self-hostable
            <ArrowRight size={13} />
          </a>
          <h1 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
            Know why your numbers moved.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-text-2 sm:text-xl">
            Signalyst connects Stripe, Google Analytics, Search Console and the rest of your stack,
            then tells you in plain English what changed this week, why, and what to do next.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link
              href={user ? "/app" : "/signup"}
              className="btn btn-primary h-11 px-5 text-[15px]"
            >
              Get started free <ArrowRight size={16} />
            </Link>
            <a href={GITHUB} className="btn btn-secondary h-11 px-5 text-[15px]">
              <GithubIcon size={16} /> Self-host on GitHub
            </a>
          </div>
          <p className="mt-4 text-sm text-text-2">
            Free forever when you host it · No credit card
            {!user && localBypassAllowed() && (
              <>
                {" · "}
                <SkipLink />
              </>
            )}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            {[
              "Why did signups drop on Tuesday?",
              "Which channel brings paying customers?",
              "Is anything broken?",
            ].map((q) => (
              <span key={q} className="badge px-3 py-1 text-sm">
                <Sparkles size={12} className="text-brand" /> {q}
              </span>
            ))}
          </div>
          <div className="mx-auto mt-14 max-w-5xl">
            <ProductPicture />
          </div>
        </div>
      </section>

      {/* Integrations */}
      <section id="integrations" className="border-y border-border bg-surface/60 py-12">
        <div className="mx-auto max-w-6xl px-5">
          <p className="mb-6 text-center text-sm text-text-2">
            Connects to the tools you already use, with read-only keys
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {INTEGRATIONS.map(([id, name]) => (
              <div key={id} className="flex flex-col items-center gap-2 text-center">
                <SourceIcon source={id} size={18} />
                <span className="text-xs text-text-2">{name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="product" className="mx-auto max-w-6xl px-5 py-24">
        <SectionTitle
          eyebrow="How it works"
          title="Ten minutes to set up. Then it watches for you."
        />
        <div className="grid gap-5 md:grid-cols-3">
          {[
            [
              Plug,
              "Connect your tools",
              "Paste read-only keys for Stripe, Google, Amplitude and the rest. Signalyst pulls up to two years of history.",
            ],
            [
              LineChart,
              "It checks every day",
              "Each number is compared with its own normal, and lined up with your launches, deploys and price changes.",
            ],
            [
              Newspaper,
              "Read the Monday brief",
              "What changed, the likely reason, how sure it is, and what to do this week. Five minutes, not an afternoon.",
            ],
          ].map(([Icon, title, body], i) => {
            const I = Icon as typeof Plug;
            return (
              <div key={String(title)} className="card p-6">
                <div className="mb-4 flex items-center gap-3">
                  <span className="icon-tile">
                    <I size={17} />
                  </span>
                  <span className="text-sm text-text-2">Step {i + 1}</span>
                </div>
                <h3 className="text-lg font-semibold">{String(title)}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-text-2">{String(body)}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Features */}
      <section className="border-t border-border bg-surface/60 py-24">
        <div className="mx-auto max-w-6xl px-5">
          <SectionTitle
            eyebrow="What you get"
            title="An analyst, not another dashboard"
            body="Charts are still there when you want them. Most weeks you won't need them."
          />
          <div className="grid gap-5 md:grid-cols-3">
            {[
              [
                Newspaper,
                "Weekly growth brief",
                "Every Monday: the three things that mattered, in plain words, with the numbers to back them.",
              ],
              [
                BellRing,
                "Alerts when it breaks",
                "Errors spike after a deploy, payments start failing, a top page drops out of Google. You hear the same day.",
              ],
              [
                Sparkles,
                "Ask anything",
                "“Which channel brings paying customers?” Answers cite the tools and numbers they used.",
              ],
            ].map(([Icon, title, body]) => {
              const I = Icon as typeof Plug;
              return (
                <div key={String(title)} className="card p-6">
                  <span className="icon-tile mb-4">
                    <I size={17} />
                  </span>
                  <h3 className="text-lg font-semibold">{String(title)}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-text-2">{String(body)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Why it changed */}
      <section className="mx-auto max-w-6xl px-5 py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <div className="mb-3 text-sm font-medium text-brand">Why it changed</div>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              One story across all your tools
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-text-2">
              Each tool sees one piece. Signalyst lines them up by date, so a deploy in Sentry, a
              dip in Stripe and a drop in signups become one explanation instead of three mysteries.
            </p>
            <ul className="mt-6 flex flex-col gap-3 text-[15px]">
              {[
                "Every claim says how sure it is: confirmed, likely or possible",
                "Two tools must agree before it says “confirmed”",
                "Tell it when it's wrong, and it learns your business",
              ].map((t) => (
                <li key={t} className="flex gap-2.5">
                  <Check size={18} className="mt-0.5 shrink-0 text-good" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="card p-6">
            <ol className="relative flex flex-col gap-5 border-l border-border pl-6">
              {[
                [Rocket, "Mon 10:02", "Deploy v2.14.0: new checkout", ""],
                [Bug, "Mon 10:40", "Sentry errors 120 → 940 a day", "bad"],
                [CreditCard, "Mon–Wed", "Stripe failed payments 1 → 7 a day", "bad"],
                [
                  TrendingDown,
                  "Wed",
                  "Signalyst: checkout is the likely cause. Roll back before the billing run.",
                  "brand",
                ],
              ].map(([Icon, when, what, tone]) => {
                const I = Icon as typeof Plug;
                return (
                  <li key={String(when)} className="relative">
                    <span
                      className={`absolute top-0 -left-[37px] flex h-6 w-6 items-center justify-center rounded-full border border-border bg-surface ${
                        tone === "bad"
                          ? "text-bad"
                          : tone === "brand"
                            ? "text-brand"
                            : "text-text-2"
                      }`}
                    >
                      <I size={13} />
                    </span>
                    <div className="text-xs text-text-2">{String(when)}</div>
                    <div className={`text-[15px] ${tone === "brand" ? "font-medium" : ""}`}>
                      {String(what)}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      {/* Who */}
      <section className="border-t border-border bg-surface/60 py-24">
        <div className="mx-auto max-w-6xl px-5">
          <SectionTitle eyebrow="Who it's for" title="Everyone who asks “how are we doing?”" />
          <div className="grid gap-5 md:grid-cols-3">
            {[
              [
                Target,
                "Founders",
                "One place for revenue, traffic and product. Know what to fix before your Monday stand-up.",
              ],
              [
                Megaphone,
                "Marketing",
                "See which channel, page and search term moved signups, and which launch actually worked.",
              ],
              [
                Users,
                "Sales",
                "Spot trial spikes, pricing effects and churn early, with the reason attached.",
              ],
            ].map(([Icon, title, body]) => {
              const I = Icon as typeof Plug;
              return (
                <div key={String(title)} className="card p-6">
                  <span className="icon-tile mb-4">
                    <I size={17} />
                  </span>
                  <h3 className="text-lg font-semibold">{String(title)}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-text-2">{String(body)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Open source */}
      <section className="mx-auto max-w-6xl px-5 py-24">
        <SectionTitle
          eyebrow="Open source and private"
          title="Your numbers stay on your server"
          body="Run it on your laptop or a $5 server. Nothing leaves except the totals you choose to send to your own AI key."
        />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [Code2, "AGPL open source", "Read every line. Fork it. No feature walls."],
            [KeyRound, "Read-only keys", "Signalyst can look. It can never change anything."],
            [Lock, "Encrypted at rest", "Keys are sealed with AES-256 on your machine."],
            [ServerCog, "One command", "Docker or npx. SQLite inside, nothing else to run."],
          ].map(([Icon, title, body]) => {
            const I = Icon as typeof Plug;
            return (
              <div key={String(title)} className="card p-5">
                <I size={18} className="mb-3 text-brand" />
                <h3 className="font-semibold">{String(title)}</h3>
                <p className="mt-1 text-sm leading-relaxed text-text-2">{String(body)}</p>
              </div>
            );
          })}
        </div>
        <div className="mx-auto mt-8 max-w-xl rounded-lg border border-border bg-surface px-4 py-3 font-mono text-sm">
          <span className="text-text-2">$</span> docker run -p 4500:4500 signalyst/signalyst
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-t border-border bg-surface/60 py-24">
        <div className="mx-auto max-w-4xl px-5">
          <SectionTitle eyebrow="Pricing" title="Free to host. Cloud when you'd rather not." />
          <div className="grid gap-5 md:grid-cols-2">
            <div className="card flex flex-col p-7">
              <h3 className="text-lg font-semibold">Self-hosted</h3>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-4xl font-semibold">$0</span>
                <span className="text-text-2">forever</span>
              </div>
              <ul className="mt-6 flex flex-1 flex-col gap-2.5 text-[15px]">
                {[
                  "Every connector and feature",
                  "Unlimited projects and teammates",
                  "Bring your own AI key",
                  "Community support",
                ].map((t) => (
                  <li key={t} className="flex gap-2">
                    <Check size={17} className="mt-0.5 text-good" /> {t}
                  </li>
                ))}
              </ul>
              <a href={GITHUB} className="btn btn-secondary mt-7 h-10">
                <GithubIcon size={15} /> Get it on GitHub
              </a>
            </div>
            <div className="card relative flex flex-col p-7 ring-2 ring-brand">
              <span className="badge badge-brand absolute top-5 right-5">Coming soon</span>
              <h3 className="text-lg font-semibold">Cloud</h3>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-4xl font-semibold">Early access</span>
              </div>
              <ul className="mt-6 flex flex-1 flex-col gap-2.5 text-[15px]">
                {[
                  "We run and update it",
                  "AI included, no key needed",
                  "Brief by email and Slack",
                  "Google sign-in for your team",
                ].map((t) => (
                  <li key={t} className="flex gap-2">
                    <Check size={17} className="mt-0.5 text-good" /> {t}
                  </li>
                ))}
              </ul>
              <Link href="/signup" className="btn btn-primary mt-7 h-10">
                Start free
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-5 py-24">
        <SectionTitle eyebrow="FAQ" title="Questions people ask" />
        <div className="card divide-y divide-border">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group px-5 py-4">
              <summary className="flex cursor-pointer items-center justify-between gap-4 text-[15px] font-medium">
                {q}
                <span className="text-text-2 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-[15px] leading-relaxed text-text-2">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-5 pb-24">
        <div className="card mx-auto max-w-4xl px-6 py-14 text-center">
          <h2 className="text-3xl font-semibold tracking-tight">
            Stop guessing why the graph dipped.
          </h2>
          <p className="mt-3 text-lg text-text-2">
            Connect two tools and read your first brief today.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href={user ? "/app" : "/signup"}
              className="btn btn-primary h-11 px-5 text-[15px]"
            >
              Get started free <ArrowRight size={16} />
            </Link>
            <a href={GITHUB} className="btn btn-secondary h-11 px-5 text-[15px]">
              <GithubIcon size={16} /> Star on GitHub
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <Logo />
            <p className="mt-3 max-w-xs text-sm text-text-2">
              The open-source growth analyst for startups.
            </p>
          </div>
          {[
            [
              "Product",
              [
                ["Overview", "#product"],
                ["Integrations", "#integrations"],
                ["Pricing", "#pricing"],
              ],
            ],
            [
              "Resources",
              [
                ["Docs", GITHUB],
                ["Self-hosting", GITHUB],
                ["Changelog", GITHUB],
              ],
            ],
            [
              "Project",
              [
                ["GitHub", GITHUB],
                ["Licence (AGPL)", GITHUB],
                ["Log in", "/login"],
              ],
            ],
          ].map(([title, links]) => (
            <div key={String(title)}>
              <div className="mb-3 text-sm font-medium">{String(title)}</div>
              <ul className="flex flex-col gap-2 text-sm text-text-2">
                {(links as string[][]).map(([label, href]) => (
                  <li key={label}>
                    <a href={href} className="hover:text-text">
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-border py-5 text-center text-xs text-text-2">
          © {new Date().getFullYear()} Signalyst · Open source under AGPL-3.0
        </div>
      </footer>
    </div>
  );
}
