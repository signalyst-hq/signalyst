# Contributing to Signalyst

Thanks for helping out. Bug reports, fixes and new connectors are all welcome.

## Set up

You need Node 22 or newer and pnpm.

```bash
git clone https://github.com/signalyst-hq/signalyst.git
cd signalyst
pnpm install
cp .env.example .env   # optional, the defaults work
pnpm dev
```

The dev server runs at http://127.0.0.1:4500. On first run Signalyst creates `./data` with the SQLite file and an encryption key. Delete that folder if you want a clean start. The sample project is handy when you need numbers without connecting anything.

## Commands

Run these from the repo root:

| Command | What it does |
| --- | --- |
| `pnpm dev` | Starts the Next.js app in development mode |
| `pnpm build` | Builds every package and the app (Turborepo) |
| `pnpm start` | Serves the production build |
| `pnpm typecheck` | Runs `tsc` in every package |
| `pnpm test` | Runs the vitest suites |
| `pnpm lint` | Runs Biome checks (lint and format) |
| `pnpm format` | Rewrites files with Biome's formatter |
| `pnpm db:generate` | Generates a Drizzle migration after a schema change |

## Project layout

- `apps/web`: the Next.js app (App Router, server actions, Tailwind)
- `packages/connectors`: one folder per data source, all with the same interface
- `packages/db`: Drizzle schema and migrations on SQLite
- `packages/jobs`: syncs, backfills and the scheduler
- `packages/shared`: metric keys, themes, config and encryption helpers

## Adding a connector

A connector lives in `packages/connectors/src/<id>/index.ts` and exports an object that implements `Connector` from `packages/connectors/src/types.ts`. `hn` is the smallest one and a good place to copy from.

Each connector declares:

- `id`, `name`, `description`
- `fields`: what the user types into the connect form
- `configSchema`: a zod schema for those fields
- `setup`: short steps for getting a key, shown under the form
- `maxBackfillDays` and the `metrics` it can produce
- `test(config)`: checks the credentials and returns `{ ok, account }` or `{ ok: false, error }`
- `sync(config, range, ctx)`: an async generator that yields `metric`, `breakdown` or `signal` rows for the date range

Then wire it up:

1. Add the id to `SourceId` in `types.ts`.
2. Register it in `CONNECTORS` and `ORDER` in `packages/connectors/src/index.ts`.
3. Use metric keys from `packages/shared/src/metrics.ts`. Add a new key there only if no existing one fits.
4. Give it an icon and label in `apps/web/components/ui.tsx` and a group in `apps/web/app/(app)/p/[id]/sources/add/page.tsx`.

Ask for read-only access in the setup steps. Keep any parsing or mapping logic in plain functions so you can test it without calling the real API (see `amplitude/index.test.ts` and `stripe/math.test.ts`).

## Pull requests

- Keep each PR small and about one thing. Open an issue first for larger changes so we can agree on the approach.
- Add tests for new connectors and for any logic you change in one.
- Run `pnpm lint`, `pnpm typecheck` and `pnpm test` before you push.
- Describe what changed and how you checked it. Screenshots help for UI changes.
- Never commit `.env`, the `data` folder or real API keys.

## Contributor License Agreement

Contributions need a signed [Contributor License Agreement](CLA.md). You keep the copyright in your work; the CLA lets the project use your contribution under any licence, including a future paid version of Signalyst. Signing takes one comment: on your first pull request a bot links the CLA, you reply with the line it asks for, and that covers all your later pull requests.

## Licenses

The app is AGPL-3.0 (see `LICENSE`). Code in `packages/connectors` is MIT (see `packages/connectors/LICENSE`), so connectors can be reused in other projects. Your contribution is released under the license of the part of the repo it touches, and the CLA also lets the project license it on other terms.
