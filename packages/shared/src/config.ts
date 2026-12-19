import { z } from "zod";

const flag = z
  .string()
  .optional()
  .transform((v) => v === "1" || v === "true");

export const envSchema = z.object({
  SIGNALYST_DATA_DIR: z.string().default("./data"),
  SIGNALYST_ENCRYPTION_KEY: z.string().optional(),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().positive().default(4500),
  SIGNALYST_ALLOW_REMOTE: flag,
});

export type Env = z.infer<typeof envSchema>;

export function readEnv(source: Record<string, string | undefined>): Env {
  return envSchema.parse(source);
}

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

export function isLocalHost(host: string): boolean {
  return LOCAL_HOSTS.has(host);
}
