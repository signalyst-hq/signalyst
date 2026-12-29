import type { NextConfig } from "next";

// A workspace that includes this repo (e.g. signalyst-enterprise with this repo
// as core/) sets SIGNALYST_WORKSPACE_ROOT so plugins outside apps/web compile.
const workspaceRoot = process.env.SIGNALYST_WORKSPACE_ROOT;
// Plugins listed by package name need transpiling too.
const pluginPackages = (process.env.SIGNALYST_PLUGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter((s) => s && !s.startsWith(".") && !s.startsWith("/"));

const config: NextConfig = {
  ...(workspaceRoot ? { turbopack: { root: workspaceRoot }, outputFileTracingRoot: workspaceRoot } : {}),
  transpilePackages: [
    ...pluginPackages,
    "@signalyst/shared",
    "@signalyst/db",
    "@signalyst/connectors",
    "@signalyst/jobs",
    "@signalyst/mcp",
    "@signalyst/plugins",
  ],
  serverExternalPackages: ["better-sqlite3", "puppeteer-core"],
  poweredByHeader: false,
};

export default config;
