import { z } from "zod";
import type { Connector, SyncRow } from "../types";
import { errorMessage, fetchJson, isoToCompact, optionalText } from "../util";

const configSchema = z.object({
  apiKey: z.string().trim().min(10, "Paste the project API key"),
  secretKey: z.string().trim().min(10, "Paste the project secret key"),
  region: z.enum(["us", "eu"]).default("us"),
  signupEvent: optionalText,
  activationEvent: optionalText,
});
type AmplitudeConfig = z.infer<typeof configSchema>;

interface SeriesResponse {
  data: { series: number[][]; xValues: string[] };
}

interface EventsListResponse {
  data: {
    value?: string;
    name?: string;
    totals?: number;
    deleted?: boolean;
    hidden?: boolean;
    non_active?: boolean;
  }[];
}

/** Most events synced per project, busiest first. */
const MAX_EVENTS = 40;

function host(config: AmplitudeConfig) {
  return config.region === "eu" ? "https://analytics.eu.amplitude.com" : "https://amplitude.com";
}

async function get<T = SeriesResponse>(
  config: AmplitudeConfig,
  path: string,
  params: Record<string, string> = {},
) {
  const auth = btoa(`${config.apiKey}:${config.secretKey}`);
  const qs = new URLSearchParams(params).toString();
  return fetchJson<T>(`${host(config)}${path}${qs ? `?${qs}` : ""}`, {
    headers: { authorization: `Basic ${auth}` },
  });
}

/** Live events in the project, busiest first (totals = last 7 days). */
async function listEvents(config: AmplitudeConfig): Promise<{ name: string; totals: number }[]> {
  const res = await get<EventsListResponse>(config, "/api/2/events/list");
  return (res.data ?? [])
    .filter((e) => !e.deleted && !e.hidden && !e.non_active)
    .map((e) => ({ name: e.value ?? e.name ?? "", totals: Number(e.totals ?? 0) }))
    .filter((e) => e.name)
    .sort((a, b) => b.totals - a.totals);
}

const SIGNUP =
  /^(sign[ _-]?up|signed[ _-]?up|user[ _-]?signed[ _-]?up|sign[ _-]?up[ _-]?completed|register(ed)?|registration[ _-]?completed|account[ _-]?created|create[ _-]?account|onboarding[ _-]?completed|completed[ _-]?onboarding)$/i;
const ACTIVATION_STRONG = /activat|^first[ _-]|aha/i;
const ACTIVATION_ACTION =
  /(created|recorded|generated|published|sent|uploaded|imported|connected|completed|added|invited|shared)$/i;
const NOT_ACTIVATION = /error|fail|snapshot|view|session|page|download|login|logout|sign[ _-]?in/i;

/** Pick the signup event by name; undefined means use Amplitude's new users. */
export function pickSignup(names: string[]): string | undefined {
  return names.find((n) => SIGNUP.test(n));
}

/**
 * Pick the activation event: an explicit "activated" / "first_…" event wins,
 * otherwise the busiest "did something" event (…_created, …_recorded, …).
 */
export function pickActivation(
  events: { name: string; totals: number }[],
  signup?: string,
): string | undefined {
  const pool = events.filter((e) => e.name !== signup && !NOT_ACTIVATION.test(e.name));
  return (
    pool.find((e) => ACTIVATION_STRONG.test(e.name))?.name ??
    pool.find((e) => ACTIVATION_ACTION.test(e.name))?.name
  );
}

/** Amplitude returns xValues as "YYYY-MM-DD" (sometimes with time). */
function zip(res: SeriesResponse): { date: string; value: number }[] {
  const values = res.data.series[0] ?? [];
  return res.data.xValues.map((x, i) => ({ date: x.slice(0, 10), value: values[i] ?? 0 }));
}

interface GroupedResponse {
  data: {
    series: number[][];
    xValues: string[];
    seriesLabels?: unknown[];
    seriesMeta?: unknown[];
  };
}

/** The group value in one of Amplitude's series labels, whatever shape it comes in. */
function labelOf(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return v.length ? labelOf(v[v.length - 1]) : "";
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return labelOf(o.label ?? o.value ?? o.groupValue ?? o.name ?? "");
  }
  return "";
}

/**
 * One daily series per group from a grouped call (g=platform). The users API
 * names groups in seriesMeta, segmentation in seriesLabels.
 */
export function zipGroups(res: GroupedResponse): { group: string; date: string; value: number }[] {
  const d = res.data;
  const names = d.seriesLabels ?? d.seriesMeta ?? [];
  const out: { group: string; date: string; value: number }[] = [];
  (d.series ?? []).forEach((s, i) => {
    const raw = labelOf(names[i]).trim();
    const group = !raw || raw === "(none)" ? "Unknown" : raw;
    d.xValues.forEach((x, j) => {
      const value = s[j] ?? 0;
      if (value) out.push({ group, date: x.slice(0, 10), value });
    });
  });
  return out;
}

export const amplitudeConnector: Connector<AmplitudeConfig> = {
  id: "amplitude",
  name: "Amplitude",
  description: "Active users, new users and every product event, split by platform.",
  fields: [
    { key: "apiKey", label: "API key", type: "password" },
    { key: "secretKey", label: "Secret key", type: "password" },
    {
      key: "region",
      label: "Data region",
      type: "select",
      defaultValue: "us",
      options: [
        { value: "us", label: "US (amplitude.com)" },
        { value: "eu", label: "EU (eu.amplitude.com)" },
      ],
    },
    {
      key: "signupEvent",
      label: "Signup event",
      type: "text",
      optional: true,
      editOnly: true,
      choicesFrom: { metric: "product.events", dimensionType: "event" },
      autoLabel: "Automatic",
      help: "Automatic picks an event like sign_up or onboarding_completed, else Amplitude's new users.",
    },
    {
      key: "activationEvent",
      label: "Activation event",
      type: "text",
      optional: true,
      editOnly: true,
      choicesFrom: { metric: "product.events", dimensionType: "event" },
      autoLabel: "Automatic",
      help: "The moment a user gets value. Automatic picks your busiest action event, like meeting_recorded.",
    },
  ],
  configSchema,
  setup: [
    "In Amplitude, open Settings → Organization settings → Projects → your project.",
    "Copy the API key and Secret key (General tab).",
    "That's it: Signalyst pulls every event and picks signup and activation itself. You can change them later under Sources → Edit.",
  ],
  docsUrl: "https://amplitude.com/docs/apis/analytics/dashboard-rest",
  maxBackfillDays: 365,
  metrics: ["product.active_users", "product.signups", "product.activations", "product.events"],

  async test(config) {
    try {
      const today = isoToCompact(new Date().toISOString().slice(0, 10));
      await get(config, "/api/2/users", { start: today, end: today, m: "active", i: "1" });
      return { ok: true, account: `Amplitude project (${config.region.toUpperCase()})` };
    } catch (err) {
      return { ok: false, error: errorMessage(err) };
    }
  },

  async *sync(config, range): AsyncIterable<SyncRow> {
    const span = { start: isoToCompact(range.from), end: isoToCompact(range.to), i: "1" };
    const segment = (event: string, m: "totals" | "uniques") =>
      get(config, "/api/2/events/segmentation", {
        ...span,
        m,
        e: JSON.stringify({ event_type: event }),
      });

    for (const p of zip(await get(config, "/api/2/users", { ...span, m: "active" }))) {
      yield { type: "metric", metric: "product.active_users", date: p.date, value: p.value };
    }

    const events = await listEvents(config);
    const names = events.map((e) => e.name);

    // Every event, as a daily count per event name, and per event and platform
    // (one grouped call per event; the per-event count is the sum of its groups).
    for (const e of events.slice(0, MAX_EVENTS)) {
      let grouped: { group: string; date: string; value: number }[] | null = null;
      try {
        grouped = zipGroups(
          await get<GroupedResponse>(config, "/api/2/events/segmentation", {
            ...span,
            m: "totals",
            e: JSON.stringify({ event_type: e.name }),
            g: "platform",
          }),
        );
      } catch {
        grouped = null;
      }
      const perDay = new Map<string, number>();
      if (grouped) {
        for (const g of grouped) {
          perDay.set(g.date, (perDay.get(g.date) ?? 0) + g.value);
          yield {
            type: "breakdown",
            metric: "product.events",
            date: g.date,
            dimensionType: "event_platform",
            dimensionValue: `${e.name}|${g.group}`,
            value: g.value,
          };
        }
      } else {
        for (const p of zip(await segment(e.name, "totals"))) perDay.set(p.date, p.value);
      }
      for (const [date, value] of perDay) {
        if (!value) continue;
        yield {
          type: "breakdown",
          metric: "product.events",
          date,
          dimensionType: "event",
          dimensionValue: e.name,
          value,
        };
      }
    }

    const signup = config.signupEvent ?? pickSignup(names);
    const signups = signup
      ? await segment(signup, "totals")
      : await get(config, "/api/2/users", { ...span, m: "new" });
    for (const p of zip(signups)) {
      yield { type: "metric", metric: "product.signups", date: p.date, value: p.value };
    }

    const activation = config.activationEvent ?? pickActivation(events, signup);
    if (activation) {
      for (const p of zip(await segment(activation, "uniques"))) {
        yield { type: "metric", metric: "product.activations", date: p.date, value: p.value };
      }
    }

    // The same numbers split by platform (iOS, Android, Web...), from the "platform"
    // property Amplitude's SDKs set. A failure here never breaks the sync.
    const byPlatform = async function* (
      metric: "product.active_users" | "product.signups" | "product.events",
      call: () => Promise<GroupedResponse>,
    ): AsyncGenerator<SyncRow> {
      let res: GroupedResponse;
      try {
        res = await call();
      } catch {
        return;
      }
      for (const p of zipGroups(res))
        yield {
          type: "breakdown",
          metric,
          date: p.date,
          dimensionType: "platform",
          dimensionValue: p.group,
          value: p.value,
        };
    };
    yield* byPlatform("product.active_users", () =>
      get<GroupedResponse>(config, "/api/2/users", { ...span, m: "active", g: "platform" }),
    );
    yield* byPlatform("product.signups", () =>
      signup
        ? get<GroupedResponse>(config, "/api/2/events/segmentation", {
            ...span,
            m: "totals",
            e: JSON.stringify({ event_type: signup }),
            g: "platform",
          })
        : get<GroupedResponse>(config, "/api/2/users", { ...span, m: "new", g: "platform" }),
    );
    yield* byPlatform("product.events", () =>
      get<GroupedResponse>(config, "/api/2/events/segmentation", {
        ...span,
        m: "totals",
        e: JSON.stringify({ event_type: "_all" }),
        g: "platform",
      }),
    );
  },
};
