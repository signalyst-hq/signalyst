import { addDays } from "@signalyst/shared";
import { z } from "zod";
import type { Connector, SyncRow } from "../types";
import { errorMessage, fetchJson, optionalText } from "../util";

const configSchema = z.object({
  terms: optionalText,
});
type HnConfig = z.infer<typeof configSchema>;

interface Hit {
  objectID: string;
  title?: string | null;
  story_title?: string | null;
  comment_text?: string | null;
  url?: string | null;
  points?: number | null;
  created_at: string;
  _tags: string[];
}

function searchTerms(config: HnConfig, url?: string | null, name?: string): string[] {
  if (config.terms)
    return config.terms
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  const out: string[] = [];
  if (url) {
    try {
      out.push(new URL(url).hostname.replace(/^www\./, ""));
    } catch {
      // ignore bad URL
    }
  }
  if (!out.length && name) out.push(name);
  return out;
}

export const hnConnector: Connector<HnConfig> = {
  id: "hn",
  name: "Hacker News",
  description: "Stories and comments that mention your product or domain.",
  fields: [
    {
      key: "terms",
      label: "What to look for",
      type: "text",
      optional: true,
      placeholder: "acme.com, Acme",
      help: "Comma separated. Leave empty to use your project's website domain.",
    },
  ],
  configSchema,
  setup: ["No key needed. Signalyst searches Hacker News (via Algolia) once a day."],
  docsUrl: "https://hn.algolia.com/api",
  maxBackfillDays: 365,
  metrics: ["signals.mentions"],

  async test() {
    try {
      await fetchJson("https://hn.algolia.com/api/v1/search?query=test&hitsPerPage=1");
      return { ok: true, account: "Hacker News" };
    } catch (err) {
      return { ok: false, error: errorMessage(err) };
    }
  },

  async *sync(config, range, ctx): AsyncIterable<SyncRow> {
    const terms = searchTerms(config, ctx.url, ctx.projectName);
    if (!terms.length) return;
    const from = Date.parse(`${range.from}T00:00:00Z`) / 1000;
    const to = Date.parse(`${addDays(range.to, 1)}T00:00:00Z`) / 1000;
    const seen = new Set<string>();
    const perDay = new Map<string, number>();

    for (const term of terms) {
      for (let page = 0; page < 5; page++) {
        const qs = new URLSearchParams({
          query: `"${term}"`,
          tags: "(story,comment)",
          numericFilters: `created_at_i>=${from},created_at_i<${to}`,
          hitsPerPage: "100",
          page: String(page),
        });
        const res = await fetchJson<{ hits: Hit[]; nbPages: number }>(
          `https://hn.algolia.com/api/v1/search_by_date?${qs}`,
        );
        for (const h of res.hits) {
          if (seen.has(h.objectID)) continue;
          seen.add(h.objectID);
          const date = h.created_at.slice(0, 10);
          perDay.set(date, (perDay.get(date) ?? 0) + 1);
          const isStory = h._tags.includes("story");
          yield {
            type: "signal",
            externalId: h.objectID,
            kind: isStory ? "hn_story" : "hn_comment",
            title: (isStory ? h.title : h.story_title) ?? "Hacker News mention",
            url: `https://news.ycombinator.com/item?id=${h.objectID}`,
            score: h.points ?? undefined,
            occurredAt: h.created_at,
          };
        }
        if (page + 1 >= res.nbPages) break;
      }
    }

    for (let date = range.from; date <= range.to; date = addDays(date, 1)) {
      yield { type: "metric", metric: "signals.mentions", date, value: perDay.get(date) ?? 0 };
    }
  },
};
