#!/usr/bin/env node
// Save a Desktop-type Google OAuth client into apps/web/.env.local (never committed),
// so people running Signalyst locally can "Connect with Google" without setup.
// Google treats desktop client secrets as public (they ship inside apps).
// Usage: node scripts/google-default.mjs [path/to/client_secret_….json]
// With no path, takes the newest client_secret_*.json in ~/Downloads.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

let file = process.argv[2];
if (!file) {
  const dir = join(homedir(), "Downloads");
  const found = readdirSync(dir)
    .filter((f) => /^client_secret_.*\.json$/.test(f))
    .map((f) => join(dir, f))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  file = found[0];
}
if (!file) {
  console.error("No client_secret_*.json found in ~/Downloads. Pass the path.");
  process.exit(1);
}
const json = JSON.parse(readFileSync(file, "utf8"));
const c = json.installed;
if (!c?.client_id || !c?.client_secret) {
  console.error('That file is not a Desktop-app OAuth client (expected an "installed" block).');
  process.exit(1);
}
const out = join(import.meta.dirname, "..", "apps", "web", ".env.local");
let env = "";
try {
  env = readFileSync(out, "utf8");
} catch {}
env = env
  .split("\n")
  .filter((l) => !/^SIGNALYST_GOOGLE_CLIENT_(ID|SECRET)=/.test(l))
  .join("\n")
  .trimEnd();
writeFileSync(
  out,
  `${env ? `${env}\n` : ""}SIGNALYST_GOOGLE_CLIENT_ID=${c.client_id}\nSIGNALYST_GOOGLE_CLIENT_SECRET=${c.client_secret}\n`,
);
console.log(`Wrote the Google client (${c.client_id.split("-")[0]}…) to apps/web/.env.local`);
