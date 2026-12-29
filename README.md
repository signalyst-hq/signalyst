<p align="center">
  <img src=".github/assets/wordmark.svg" alt="Signalyst" height="56">
</p>

<p align="center">
  <b>Your AI growth analyst. Open source and self-hosted.</b>
</p>

<p align="center">
  An open-source Google Analytics and Databox alternative with an AI analyst: GA4, Search Console, Amplitude and Stripe in one dashboard.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-blue"></a>
  <a href="packages/connectors/LICENSE"><img alt="Connectors: MIT" src="https://img.shields.io/badge/connectors-MIT-green"></a>
  <img alt="Node 22+" src="https://img.shields.io/badge/node-%3E%3D22-informational">
</p>

<p align="center">
  <a href="https://signalyst.dataotto.com"><b>Try the live demo</b></a> (no sign-up, made-up data) · <a href="#run-it">Self-host it</a>
</p>

### Quick start

```bash
git clone https://github.com/signalyst-hq/signalyst.git && cd signalyst
pnpm install && pnpm build && pnpm start
```

Then open http://localhost:4500. You need Node 22+ and pnpm; [Run it](#run-it) has the details.

- **Competitors, around the clock.** Signalyst watches your competitors' pricing, launches, hiring, reviews and search, scores you against each one, and turns every move into an action that helps you win the deal.
- **Your product, end to end.** Analytics, errors and payments lined up per feature, so you see what's working, what's quietly breaking, and what each loose end costs.
- **Signals from the web.** Mentions of you on Hacker News, Reddit, X and Bluesky, your review ratings, threads where someone is asking for what you make, where you're listed and missing, and whether AI assistants name you.

Signalyst connects to the tools a small product already uses and has an AI read them together. When you open it you see which numbers moved, the likely reason, and the next three things to do about it.

It runs on your own computer or server. Your data stays in one SQLite file next to the app. If you've looked at Databox, Geckoboard, Klipfolio, Baremetrics or ChartMogul, Signalyst covers similar ground, and its search and competitor pages overlap with parts of Semrush and Similarweb. It's free and open source, you host it yourself, and an AI reads the charts for you.

<p align="center">
  <a href="https://signalyst.dataotto.com"><img src=".github/assets/screens/overview.png" alt="Signalyst overview: key numbers, the three things to do first, visibility and competitors"></a>
</p>

## How it works

1. **Connect your tools.** GA4 and Search Console take one "Sign in with Google" click. Stripe, Amplitude, PostHog, Sentry and Cloudflare take a read-only key. Signalyst pulls the last 90 days straight away, then keeps syncing on a schedule.
2. **It scans your site.** Up to 40 pages, the way Google and AI assistants read them: titles, meta tags, schema, sitemap, robots.txt, llms.txt, which AI crawlers you let in, and page speed.
3. **The AI reads everything together.** Revenue next to traffic, search next to signups, errors next to failed payments. You get four to six insights a week, each tied to the number behind it, ranked by how much money or growth it moves.
4. **Every insight becomes an action.** Open one and you get a plain explanation, the steps, a time estimate, and a prompt you can paste into Claude Code, Cursor or ChatGPT to do the work.
5. **It watches your competitors.** Signalyst finds them, pulls the same facts for each one as for you, scores you against them in eight areas and re-checks every week. When a rival cuts a price, ships a launch or starts hiring sales people, it shows up in Monitoring with a link.

## What you get

- **Today.** Your key numbers with trend lines, and the top three things to do.
- **Insights.** Charts on the left, short suggestions on the right. Each one links to the number behind it, and you tick it off when it's done.
- **Ask AI.** Ask about your own numbers in plain words: "Why did signups drop on Tuesday?"
- **Actions.** Every suggestion from every page in one list, ranked. When two pages suggest the same job in different words ("list on AlternativeTo" from the GTM plan and from Visibility), it shows once with both sources, and ticking it on any page ticks it everywhere. Open any item for a plain explanation and a ready-made prompt to paste into your coding agent.
- **GTM.** A profile of your product, who buys it, and a 90-day go-to-market plan with this week's tasks.
- **Discovery.** Visitors, Google searches you show up for, where you're listed (Product Hunt, Hacker News, directories), who mentions you, and whether AI assistants name you.
- **Competitors.** Signalyst finds them, pulls the same facts for each one as for you (pricing, App Store ratings, open jobs, social accounts, listings, search) and shows where you're ahead or behind. It checks them again every week and lists what changed, with links.
- **Features.** Your events, pages and errors grouped into the features you'd name (Sign up, Checkout, Search), each with usage, visits, errors, a status and its loose ends.
- **Mentions.** What people say about you on Hacker News, Reddit, X, Bluesky, blogs and YouTube, your ratings on the App Store, Product Hunt and G2, and the praise, complaints and requests in them.
- **Opportunities.** Places to show up and be useful, in four tabs. Help people: open threads on Reddit, Hacker News, Stack Exchange, Quora, forums and blog comments where someone asks for what you make, with what they want and how to answer helpfully. Posts to write: picked from what people search, not guessed. Each one targets a real search: one Google already shows you for but low on the page (from Search Console), one people type into Google (autocomplete), or a question asked in threads. It shows the proof, an outline, and which existing page to improve instead when you already have one. Get listed: directories and review sites you're missing from. Get on lists: "best of" lists and comparison articles that name your competitors but not you. Each item opens a prompt that drafts the reply, the post or the ask. Signalyst never posts anything for you.
- **Site scan.** Speed, SEO basics and a screenshot of your homepage, run when you add a project.

| Actions | Competitors |
| --- | --- |
| ![Actions: every suggestion in one ranked list](.github/assets/screens/actions.png) | ![Competitors: where you're ahead or behind, area by area](.github/assets/screens/competitors.png) |
| **GTM plan** | **Ask AI** |
| ![GTM: a 90-day plan with this week's tasks](.github/assets/screens/gtm.png) | ![Ask AI about your own numbers](.github/assets/screens/ask.png) |

The visibility checks don't take the AI's word for anything. Hacker News posts come from HN's own search, Google positions come from Search Console, and every page the AI claims to have found is opened to confirm it mentions you.

## Why it's different

- **It explains, then tells you what to do.** Dashboards show that signups fell. Signalyst says signups fell 12% because one search query slipped from position 4 to 9, and gives you the fix and a prompt for it.
- **Every claim is checked.** Google positions come from Search Console, Hacker News posts from HN's own search, App Store ratings from Apple's API, and every link the AI finds is opened to confirm it's real. Each fact on a competitor page carries a label saying where it came from.
- **Competitor research without a Semrush bill.** Pricing pages, job boards, App Store listings, blog feeds, social profiles, domain age and traffic rank all come from free public sources.
- **No AI bill if you don't want one.** It runs on the Claude Code or Gemini CLI sign-in you already have, or fully offline with Ollama.
- **Your data never leaves your machine.** One SQLite file, keys encrypted at rest, read-only access everywhere, and the AI only ever sees totals.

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

### Your tools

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

### Your website

The site scan reads up to 40 pages plus robots.txt, the sitemap and llms.txt. It checks search basics (titles, descriptions, headings, canonical tags, schema), AI search readiness (llms.txt, which AI crawlers are allowed), speed through Google PageSpeed, and the tools your site already runs, so it can suggest which ones to connect.

### Public sources (no keys)

Used for competitors and for checking where you're visible:

| Source | What it brings |
| --- | --- |
| Competitor websites | Headline, positioning, pricing page, social links |
| App Store | Apps, ratings, review counts, last update |
| Greenhouse, Lever, Ashby | Open jobs and job titles |
| Blog and RSS feeds | New posts and how often they publish |
| Hacker News search | Launches, Show HNs, points and comments, open threads on your topic |
| Stack Exchange | Open "what tool should I use" questions on your topic |
| GitHub, Bluesky, Discord | Followers, stars and community size |
| RDAP, Wayback Machine | Domain age and first time the site was seen |
| Tranco | Traffic rank among the top sites on the web |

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

To run the read-only demo yourself, start it with `SIGNALYST_DEMO=1`: it signs everyone in as a demo user, fills in a made-up company, refuses every write and answers AI questions from pre-written text. `deploy/demo` has the scripts that publish it to Cloudflare.

Settings live in `.env` (see `.env.example`). By default Signalyst only listens on `127.0.0.1`. Your data and encryption key go in `./data`, so back that folder up.

## How it compares

- **Databox, Geckoboard, Klipfolio.** Hosted dashboard tools with monthly plans. You build the charts and read them yourself. Signalyst is free, runs on your machine, and has an AI tell you what changed and what to do.
- **Semrush, Similarweb, Ahrefs.** Paid tools for search rankings, traffic estimates and competitor research. Signalyst uses your own Search Console data and public sources (pricing pages, job boards, app stores, Hacker News) to track a handful of direct competitors for free.
- **Metabase, Superset.** Open-source BI that queries your own database with SQL. Signalyst reads the SaaS tools you already pay for (GA4, Search Console, Stripe and others) and needs no SQL.
- **PostHog, Amplitude, Plausible.** These collect events on your site. Signalyst collects nothing itself. It reads from tools like these and puts their numbers next to revenue, search and competitors.

If you were searching for Databox open source, an open-source Geckoboard or Klipfolio, or a free self-hosted take on Baremetrics, ChartMogul or the competitor side of Semrush, Signalyst is meant for you.

## Use it from Claude (MCP)

Signalyst is also an MCP server, so Claude Code or Claude Desktop can read a project's numbers and opportunities and work on them directly.

1. In Signalyst, open **Settings → Organization → API tokens** and create a token. It's shown once; Signalyst keeps only a hash. The token acts as you.
2. Add the server.

Claude Code (talks to the running app over HTTP):

```bash
claude mcp add --transport http signalyst http://127.0.0.1:4500/api/mcp \
  --header "Authorization: Bearer sgl_your_token"
```

Claude Desktop (starts a small local bridge; add this to `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "signalyst": {
      "command": "node",
      "args": ["/path/to/signalyst/packages/mcp/bin/signalyst-mcp.mjs"],
      "env": { "SIGNALYST_TOKEN": "sgl_your_token", "SIGNALYST_URL": "http://127.0.0.1:4500" }
    }
  }
}
```

Signalyst has to be running for either one. The tools:

| Tool | What it returns |
| --- | --- |
| `list_projects` | Projects with their website and connected tools |
| `get_project_overview` | Key numbers for a date range next to the period before, plus each tool's sync status |
| `get_traffic` | Channels, landing pages, countries, devices, referrers and top pages |
| `get_search_console` | Clicks, impressions, position, top queries and pages |
| `list_opportunities` | Every opportunity with its drafts and details, filtered by tab, status, platform and effort (Enterprise adds Reach out and Backlinks) |
| `update_opportunity_status` | Marks one done, skipped or back to todo, with a note. The only tool that writes |
| `list_competitors` | Competitors and their latest changes |
| `get_pending_inputs` | The Overview questions: what's answered and what's missing |
| `list_sources` | Connected tools with status and last sync, tools not yet connected, and competitors. No keys or tokens |
| `add_source` | A link to open in your browser to connect a tool: Sign in with Google for GA4 and Search Console, an encrypted key form for the rest |
| `test_source` | Health check for one connected tool |
| `remove_source` | Disconnects a tool; refuses unless called with `confirm: true` |
| `add_competitor` | Starts tracking a competitor by URL |

Keys never travel over MCP: `add_source` doesn't accept them and says so if you send one. The tools that change something are `update_opportunity_status`, `remove_source` and `add_competitor`. Nothing over MCP starts a sync or an AI check.

## Enterprise

Signalyst is open core. Everything above is open source under AGPL-3.0. A few features are in Signalyst Enterprise: Reach out and Backlinks under Opportunities, Battlecards under Competitors, more AI assistants in AI answers (Perplexity, ChatGPT, Gemini, Google AI Overviews; the AI you connect stays free), read-only dashboard links and scheduled Slack reports, and team features (single sign-on, a Viewer role, an audit log). In the open-source app each one shows what it does and a Learn more link. Enterprise adds them through the same plugin system anyone can use (see [docs/PLUGINS.md](docs/PLUGINS.md)), on top of this repo, with no fork.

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

New connectors are the most useful thing you can add. Copy a small one like `packages/connectors/src/hn`, fill in its `test` and `sync`, and open a pull request. [CONTRIBUTING.md](CONTRIBUTING.md) has the details. Bug reports and ideas are welcome in Issues, and security problems go through [SECURITY.md](SECURITY.md).

## License

The app is [AGPL-3.0](LICENSE). The connectors in `packages/connectors` are [MIT](packages/connectors/LICENSE), so you can reuse them anywhere.
