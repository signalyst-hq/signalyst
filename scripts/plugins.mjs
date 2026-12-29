#!/usr/bin/env node
/**
 * Writes apps/web/lib/plugins/installed.ts from SIGNALYST_PLUGINS, a comma-separated
 * list of package names (for example "@acme/signalyst-billing"). Each package is
 * imported once and registers itself with registerPlugin(). Run before `next build`.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "apps", "web", "lib", "plugins", "installed.ts");
// biome-ignore lint/suspicious/noUndeclaredEnvVars: read at build time on purpose
const names = (process.env.SIGNALYST_PLUGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter((s) => /^(@[a-z0-9-]+\/)?[a-z0-9][a-z0-9._-]*$/.test(s));

const head = `// Plugins from outside packages. Written by scripts/plugins.mjs from
// SIGNALYST_PLUGINS (a comma-separated list of package names) before each build.
`;
const body = names.length
  ? `${names.map((n) => `import "${n}";`).join("\n")}\n`
  : "// With no plugins set, this file imports nothing.\nexport {};\n";
writeFileSync(out, head + body);
console.log(names.length ? `[plugins] ${names.join(", ")}` : "[plugins] none");
