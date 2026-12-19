import { z } from "zod";

/** Empty form fields arrive as "", treat them as missing. */
export const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined));

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** fetch + JSON with a readable error message. */
export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  if (!res.ok) {
    let detail = text.slice(0, 300);
    try {
      const body = JSON.parse(text);
      detail =
        body?.error?.message ??
        body?.detail ??
        body?.message ??
        body?.errors?.[0]?.message ??
        detail;
    } catch {
      // not JSON
    }
    throw new HttpError(res.status, `HTTP ${res.status}: ${detail}`);
  }
  return JSON.parse(text) as T;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** "20261201" → "2026-12-01" */
export function compactToIso(d: string): string {
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
}

/** "2026-12-01" → "20261201" */
export function isoToCompact(d: string): string {
  return d.replaceAll("-", "");
}

/** Keep the top N rows per date by value. */
export function topPerDate<T extends { date: string; value: number }>(rows: T[], n: number): T[] {
  const byDate = new Map<string, T[]>();
  for (const r of rows) {
    const list = byDate.get(r.date) ?? [];
    list.push(r);
    byDate.set(r.date, list);
  }
  const out: T[] = [];
  for (const list of byDate.values()) {
    list.sort((a, b) => b.value - a.value);
    out.push(...list.slice(0, n));
  }
  return out;
}
