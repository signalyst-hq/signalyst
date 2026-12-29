# Plugins

Signalyst reads its sidebar, settings tabs, extra Opportunities tabs, project pages, API routes, MCP tools and background jobs from one registry, `@signalyst/plugins`. The app's own pages register there too (`apps/web/lib/plugins/core.ts`), so a plugin adds to the app the same way a built-in feature does.

A private repo can build on Signalyst without forking it: add this repo as a git submodule, add your package to the pnpm workspace, and list the package in `SIGNALYST_PLUGINS`.

## What a plugin can add

| Key | What it adds | Where it shows up |
| --- | --- | --- |
| `nav` | Sidebar entries (`group`: main, grow, keep, watch, data, hidden) | The project sidebar |
| `settingsTabs` | A settings tab (`group`: project or org) | Settings |
| `settingsSections` | A section inside any settings tab | Settings, under that tab |
| `opportunityTabs` | A tab on Opportunities | `/p/<id>/opportunities?tab=<id>` |
| `projectPages` | A page for each project | `/p/<id>/x/<slug>` |
| `apiRoutes` | An HTTP handler | `/api/x/<path>` |
| `mcpTools` | A tool on the MCP server | `/api/mcp` |
| `jobs` | Background work per project | Runs only when automatic refresh is on for that project |
| `provides` | Feature ids the core declared (see below) | Replaces the "in Enterprise" locked screen with your tab |
| `competitorTabs` | A tab on Competitors | `/p/<id>/competitors?tab=<id>` |
| `opportunitySteps` | An extra step in the Opportunities job; its result is saved under its id | `communityState(p).items[0].extras[<id>]` |
| `todos` | Extra to-dos for a project | The to-do list and Overview |
| `mcpOpportunities` | Extra items for the MCP `list_opportunities` tool | `/api/mcp` |
| `aiEngines` | More assistants for AI answers | Discovery → AI answers |
| `publicPages` | A page anyone with the token can open | `/s/<token>` |
| `hooks.onAudit` | Every settings, source, member, token and project change | Your audit log |
| `authProviders` | A sign-in option | Exposed through `authProviders()` |
| `permissions` | Your rules for `can(user, action, resource)` | Every admin check |
| `entitlements` | Your rules for `isEnabled(feature, workspaceId)` | Hides entries whose `feature` is off |
| `hooks` | `onProjectCreate`, `onSignup` | Called after those events |

Two helpers decide access everywhere:

- `can(user, action, resource)` with action `read`, `write`, `manage` or `billing`. Plugins answer first. With none answering, owners and admins can do everything and members can read and write but not manage or bill.
- `isEnabled(feature, workspaceId)`: plugins answer first, and everything is on by default. Give a nav entry, tab, page or section a `feature` and it disappears where that feature is off.

## Declared features and the locked screen

The core declares places it has room for, with `declareFeature({ id, name, description, learnMoreUrl })` in `apps/web/lib/plugins/core.ts`: today `reach` and `backlinks` (Opportunities tabs), `battlecards` (a Competitors tab), `ai-engines` (AI answers), and Settings sections `share-links`, `scheduled-reports`, `sso`, `audit-log` and `roles` (declared with `settingsTab`, shown locked until provided). Actions that change something call `requireWriter()`, which asks `can(user, "write")`, so a plugin's role rules (a Viewer role) apply everywhere. When no plugin lists the id in `provides`, the tab shows a short "in Enterprise" screen with **Learn more** (`SIGNALYST_ENTERPRISE_URL`). A plugin that provides it registers the tab under the same id (`opportunityTabs` id `reach` or `links`, `competitorTabs` id `battlecards`).

## The plugin SDK

Plugins import what they need from the app through one entry, `@signalyst/web/sdk` (AI calls, link checks, Opportunities state, shared UI like `Chip`, `PlatformBadge`, `ListingRow`), plus `@signalyst/db`, `@signalyst/shared` and `@signalyst/plugins`. Keep to that surface so the app can change inside without breaking plugins.

## Loading plugins from another repo

`SIGNALYST_PLUGINS` takes package names or paths (relative to `SIGNALYST_WORKSPACE_ROOT`, or absolute) to a plugin's entry file. A private repo that includes this one as `core/` sets both:

```bash
SIGNALYST_WORKSPACE_ROOT=$PWD SIGNALYST_PLUGINS=./packages/ee/src/index.tsx pnpm -C core/apps/web build
```

`SIGNALYST_WORKSPACE_ROOT` also tells Next.js to compile files outside `apps/web`. The generated `apps/web/lib/plugins/installed.ts` is gitignored, so the private repo never edits `core/`.

## Example

A package `@acme/signalyst-hello` with one sidebar entry, its page, a settings section and an API route:

```tsx
// packages/hello/src/index.tsx
import { registerPlugin } from "@signalyst/plugins";

registerPlugin({
  id: "hello",
  nav: [{ path: "/x/hello", label: "Hello", icon: "Puzzle", group: "keep", feature: "hello" }],
  projectPages: [
    {
      slug: "hello",
      title: "Hello",
      render: ({ project }) => <h1 className="text-2xl font-semibold">Hello, {project.name}</h1>,
    },
  ],
  settingsSections: [
    {
      tab: "general",
      id: "hello-settings",
      title: "Hello",
      description: "Settings for the Hello plugin.",
      render: () => <p className="text-sm">Nothing to set yet.</p>,
    },
  ],
  apiRoutes: [
    {
      path: "hello",
      method: "GET",
      handler: async () => Response.json({ hello: "world" }),
    },
  ],
  entitlements: (feature, workspaceId) => (feature === "hello" ? true : undefined),
});
```

Then build with it:

```bash
SIGNALYST_PLUGINS=@acme/signalyst-hello pnpm build
```

`scripts/plugins.mjs` runs before every dev, build and typecheck and writes the gitignored `apps/web/lib/plugins/installed.ts` with one import per entry. The web app transpiles workspace packages, so a plugin can ship TypeScript and JSX as they are. Add the package to `transpilePackages` in `apps/web/next.config.ts` if it isn't under `@signalyst/`.

Icons are lucide names. The sidebar knows the ones the app uses plus `Shield`, `FileText`, `BarChart3` and `Puzzle`; unknown names show as `Puzzle`.

## Rules for plugins

- Add an extension point here first, then use it from the private repo. Never edit files under the submodule from the private repo.
- API routes sit behind the session check in `proxy.ts`. Check roles with `can()` inside the handler.
- Jobs and AI calls spend credits, so they never run unless the project turns on automatic refresh, or the user clicks.
