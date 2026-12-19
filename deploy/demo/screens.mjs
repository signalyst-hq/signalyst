#!/usr/bin/env node
// Screenshots of the demo for its landing page and the README.
// Usage (demo server running): node deploy/demo/screens.mjs http://127.0.0.1:4600
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const BASE = process.argv[2] ?? "http://127.0.0.1:4600";
const ROOT = join(import.meta.dirname, "..", "..");
// puppeteer-core is a dependency of the web app, so load it from there.
const puppeteer = createRequire(join(ROOT, "apps", "web", "package.json"))("puppeteer-core");
const OUT = join(ROOT, "apps", "web", "public", "demo");
const README = join(ROOT, ".github", "assets", "screens");
mkdirSync(OUT, { recursive: true });
mkdirSync(README, { recursive: true });

const pid = new URL(
  (await fetch(`${BASE}/app`, { redirect: "manual" })).headers.get("location"),
  BASE,
).pathname.split("/")[2];
const SHOTS = [
  ["overview", `/p/${pid}`],
  ["insights", `/p/${pid}?tab=insights`],
  ["actions", `/p/${pid}/actions`],
  ["competitors", `/p/${pid}/competitors`],
  ["gtm", `/p/${pid}/strategy`],
  ["ask", `/p/${pid}/ask`],
  ["signals", `/p/${pid}/discovery?tab=visibility`],
  ["features", `/p/${pid}/features`],
  ["mentions", `/p/${pid}/discovery?tab=mentions`],
];

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: [`--user-data-dir=${join(ROOT, "data", ".shot-profile")}`],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
for (const [name, path] of SHOTS) {
  await page.goto(BASE + path, { waitUntil: "networkidle0" });
  // The demo banner is for visitors of the live demo, not for screenshots.
  await page.evaluate(() => document.querySelector("[data-demo-banner]")?.remove());
  await new Promise((r) => setTimeout(r, 400));
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file });
  copyFileSync(file, join(README, `${name}.png`));
  console.log(name);
}
await browser.close();
