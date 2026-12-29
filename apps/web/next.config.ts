import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: [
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
