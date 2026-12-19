import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import type * as schema from "./schema";

export * from "./queries";
export * as schema from "./schema";

/** Works for better-sqlite3 (sync) and D1 (async) drivers alike. */
// biome-ignore lint/suspicious/noExplicitAny: driver-agnostic handle
export type Db = BaseSQLiteDatabase<any, any, typeof schema>;
export * from "./accounts";
export * from "./competitors";
export * from "./demo";
export * from "./reads";
