/**
 * Node-only platform helpers (self-host). A Cloudflare version of these lives
 * next to it later; app code must not import node:* modules directly.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { generateKeyBase64, readEnv } from "../index";

export function dataDir(): string {
  const env = readEnv(process.env);
  const dir = resolve(env.SIGNALYST_DATA_DIR);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * The encryption key for stored credentials. Uses SIGNALYST_ENCRYPTION_KEY when set,
 * otherwise creates one in the data folder on first run (like Metabase's
 * MB_ENCRYPTION_SECRET_KEY, but generated for you). Losing it makes saved keys unreadable.
 */
export function encryptionKeyBase64(): string {
  const env = readEnv(process.env);
  if (env.SIGNALYST_ENCRYPTION_KEY) return env.SIGNALYST_ENCRYPTION_KEY;
  const file = join(dataDir(), "encryption.key");
  if (existsSync(file)) return readFileSync(file, "utf8").trim();
  const key = generateKeyBase64();
  writeFileSync(file, `${key}\n`, { mode: 0o600 });
  console.warn(`[signalyst] Created a new encryption key at ${file}. Back it up.`);
  return key;
}
