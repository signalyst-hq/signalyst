<p align="center">
  <img src=".github/assets/wordmark.svg" alt="Signalyst" height="56">
</p>

<p align="center">
  <b>Your AI growth analyst. Open source and self-hosted.</b><br>
  It reads your analytics, revenue, search and competitors, then tells you what changed and what to do this week.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-blue"></a>
  <a href="packages/connectors/LICENSE"><img alt="Connectors: MIT" src="https://img.shields.io/badge/connectors-MIT-green"></a>
  <img alt="Node 22+" src="https://img.shields.io/badge/node-%3E%3D22-informational">
</p>

Signalyst connects to the tools a small product already uses and has an AI read them together. When you open it you see which numbers moved, the likely reason, and the next three things to do about it.

It runs on your own computer or server. Your data stays in one SQLite file next to the app.

## What you get

- **Today.** Your key numbers with trend lines, and the top three things to do.
- **Insights.** Charts on the left, short suggestions on the right. Each one links to the number behind it, and you tick it off when it's done.
- **Ask AI.** Ask about your own numbers in plain words: "Why did signups drop on Tuesday?"
- **Actions.** Every suggestion from every page in one list, ranked. Open any item for a plain explanation and a ready-made prompt to paste into your coding agent. Mark it done or ignore it.
- **GTM.** A profile of your product, who buys it, and a 90-day go-to-market plan with this week's tasks.
- **Discovery.** Visitors, Google searches you show up for, where you're listed (Product Hunt, Hacker News, directories) and pages that link to your competitors but not to you.
- **Competitors.** Signalyst finds them, pulls the same facts for each one as for you (pricing, App Store ratings, open jobs, social accounts, listings, search) and shows where you're ahead or behind. It checks them again every week and lists what changed, with links.
- **Site scan.** Speed, SEO basics and a screenshot of your homepage, run when you add a project.

The visibility checks don't take the AI's word for anything. Hacker News posts come from HN's own search, Google positions come from Search Console, and every page the AI claims to have found is opened to confirm it mentions you.

## Bring your own AI

On first run Signalyst asks which AI to use. It finds what's already on your computer.

| AI | Key needed | Web search | Good for |
| --- | --- | --- | --- |
| Claude Code | No, uses your Claude sign-in | Yes | Running on your own computer |
| Gemini CLI | No, uses your Google sign-in (free) | Yes | Running on your own computer |
| Claude API | Anthropic key | Yes | Servers |
| Gemini API | Google AI Studio key (free tier) | Yes | Servers |
| Ollama | No | No | Keeping everything offline |

Claude Code and Gemini CLI run with no access to your files or shell. They're only offered when Signalyst runs on your own machine, never on a shared server.

The AI sees totals and top lists. It never sees customer records.

## Sources

| Source | What it brings |
| --- | --- |
| Google Analytics 4 | Visitors, sources, pages, conversions |
| Google Search Console | Searches, clicks, Google positions |
| Stripe | MRR, new and churned subscriptions, trials, refunds, failed payments |
| Amplitude | Signups, activations, active users |
| PostHog | Visits, signups, active users |
| Sentry | Errors |
| Cloudflare | Visits and page views |
| Hacker News | Mentions of your product |

Google sources connect with one "Sign in with Google" click. Every key is stored encrypted and only needs read access.

## Run it

You need Node 22 or newer and pnpm.

```bash
git clone https://github.com/signalyst-hq/signalyst.git
cd signalyst
pnpm install
pnpm build
pnpm start
```

Open http://localhost:4500, create your account, pick an AI and add your first project. There's also a sample project with six months of made-up numbers if you just want to look around.

Settings live in `.env` (see `.env.example`). By default Signalyst only listens on `127.0.0.1`. Your data and encryption key go in `./data`, so back that folder up.

## How it's built

A pnpm and Turborepo monorepo:

- `apps/web`: the Next.js app (App Router, server actions, Tailwind)
- `packages/connectors`: one folder per source, each with the same small interface
- `packages/db`: Drizzle ORM on SQLite
- `packages/jobs`: syncing and backfills
- `packages/shared`: metrics, themes and encryption helpers

```bash
pnpm dev         # run in development
pnpm typecheck
pnpm test
pnpm lint
```

## Contributing

New connectors are the most useful thing you can add. Copy a small one like `packages/connectors/src/hn`, fill in its `test` and `sync`, and open a pull request. Bug reports and ideas are welcome in Issues.

## License

The app is [AGPL-3.0](LICENSE). The connectors in `packages/connectors` are [MIT](packages/connectors/LICENSE), so you can reuse them anywhere.
