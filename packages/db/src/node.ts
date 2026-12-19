import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { dataDir } from "@signalyst/shared/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

const here = dirname(fileURLToPath(import.meta.url));

function migrationsFolder(): string {
  return process.env.SIGNALYST_MIGRATIONS_DIR ?? join(here, "..", "drizzle");
}

type NodeDb = ReturnType<typeof open>;

function open() {
  const file = join(dataDir(), "signalyst.db");
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: migrationsFolder() });
  return db;
}

const globalForDb = globalThis as unknown as { __signalystDb?: NodeDb };

/** One shared connection per process (survives Next.js dev reloads). */
export function getDb(): NodeDb {
  if (!globalForDb.__signalystDb) globalForDb.__signalystDb = open();
  return globalForDb.__signalystDb;
}
