import type { MetricKey } from "@signalyst/shared";

/**
 * Onboarding templates: pick the stage once and Signalyst sets the Overview
 * numbers, the setup checklist and the starting point for Opportunities.
 */
export type TemplateId = "prelaunch" | "launched" | "revenue";

export interface StageTemplate {
  id: TemplateId;
  label: string;
  blurb: string;
  /** Overview tiles, in order. */
  tiles: MetricKey[];
  /** Setup steps beyond the basics, in order. */
  steps: {
    label: string;
    path: string;
    done?: "stripe" | "ga4" | "gsc" | "amplitude" | "competitors" | "geo";
  }[];
  /** What the founder questions start with, so Opportunities fit from day one. */
  inputs: Record<string, string>;
}

export const TEMPLATES: StageTemplate[] = [
  {
    id: "prelaunch",
    label: "Pre-launch",
    blurb:
      "Building, maybe a waitlist. Focus: get found, learn from competitors, collect early interest.",
    tiles: ["traffic.users", "search.impressions", "product.signups", "search.clicks"],
    steps: [
      { label: "Connect Search Console", path: "/sources/add", done: "gsc" },
      { label: "Add competitors", path: "/competitors", done: "competitors" },
      { label: "Write the questions buyers ask AI", path: "/discovery?tab=ai", done: "geo" },
    ],
    inputs: { revenue: "None yet (pre-launch)", users: "None yet" },
  },
  {
    id: "launched",
    label: "Just launched",
    blurb:
      "Live with first users, little revenue. Focus: visitors, signups, activation and where to show up.",
    tiles: ["traffic.users", "product.signups", "product.active_users", "search.clicks"],
    steps: [
      { label: "Connect Google Analytics", path: "/sources/add", done: "ga4" },
      {
        label: "Connect product analytics (Amplitude or PostHog)",
        path: "/sources/add",
        done: "amplitude",
      },
      { label: "Add competitors", path: "/competitors", done: "competitors" },
    ],
    inputs: {},
  },
  {
    id: "revenue",
    label: "Making revenue",
    blurb:
      "Paying customers. Focus: MRR, churn, revenue by channel and staying ahead of competitors.",
    tiles: ["revenue.mrr", "revenue.new_subs", "product.active_users", "traffic.users"],
    steps: [
      { label: "Connect Stripe", path: "/sources/add", done: "stripe" },
      { label: "Connect Google Analytics", path: "/sources/add", done: "ga4" },
      { label: "Add competitors", path: "/competitors", done: "competitors" },
    ],
    inputs: { revenue: "Paying customers" },
  },
];

export const templateOf = (id: string | null | undefined) =>
  TEMPLATES.find((t) => t.id === id) ?? (TEMPLATES[1] as StageTemplate);
