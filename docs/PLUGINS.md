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
| `authProviders` | A sign-in option | Exposed through `authProviders()` |
| `permissions` | Your rules for `can(user, action, resource)` | Every admin check |
| `entitlements` | Your rules for `isEnabled(feature, workspaceId)` | Hides entries whose `feature` is off |
| `hooks` | `onProjectCreate`, `onSignup` | Called after those events |

Two helpers decide access everywhere:

- `can(user, action, resource)` with action `read`, `write`, `manage` or `billing`. Plugins answer first. With none answering, owners and admins can do everything and members can read and write but not manage or bill.
- `isEnabled(feature, workspaceId)`: plugins answer first, and everything is on by default. Give a nav entry, tab, page or section a `feature` and it disappears where that feature is off.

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

`scripts/plugins.mjs` runs before every build and writes `apps/web/lib/plugins/installed.ts` with one import per package. The web app transpiles workspace packages, so a plugin can ship TypeScript and JSX as they are. Add the package to `transpilePackages` in `apps/web/next.config.ts` if it isn't under `@signalyst/`.

Icons are lucide names. The sidebar knows the ones the app uses plus `Shield`, `FileText`, `BarChart3` and `Puzzle`; unknown names show as `Puzzle`.

## Rules for plugins

- Add an extension point here first, then use it from the private repo. Never edit files under the submodule from the private repo.
- API routes sit behind the session check in `proxy.ts`. Check roles with `can()` inside the handler.
- Jobs and AI calls spend credits, so they never run unless the project turns on automatic refresh, or the user clicks.
