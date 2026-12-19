import type { IsoDate, MetricKey } from "@signalyst/shared";
import type { z } from "zod";

export type SourceId =
  "stripe" | "ga4" | "gsc" | "posthog" | "amplitude" | "sentry" | "cloudflare" | "hn";

export interface DateRange {
  /** Inclusive, YYYY-MM-DD (UTC). */
  from: IsoDate;
  /** Inclusive, YYYY-MM-DD (UTC). */
  to: IsoDate;
}

export interface SyncContext {
  /** Project currency (ISO, upper case). Money metrics are reported in it. */
  currency: string;
  /** Project website, used by signal sources such as Hacker News. */
  url?: string | null;
  projectName?: string;
}

export type SyncRow =
  | { type: "metric"; metric: MetricKey; date: IsoDate; value: number }
  | {
      type: "breakdown";
      metric: MetricKey;
      date: IsoDate;
      dimensionType: string;
      dimensionValue: string;
      value: number;
    }
  | {
      type: "signal";
      externalId: string;
      kind: string;
      title: string;
      url?: string;
      score?: number;
      occurredAt: string;
    };

export interface TestResult {
  ok: boolean;
  /** Human label for the connected account. */
  account?: string;
  /** Default currency of the account, when the source has one. */
  currency?: string;
  error?: string;
}

export interface ConnectorField {
  key: string;
  label: string;
  type: "password" | "text" | "textarea" | "select";
  placeholder?: string;
  help?: string;
  optional?: boolean;
  options?: { value: string; label: string }[];
  /** Pre-filled value. */
  defaultValue?: string;
  /** Hidden on the connect form; set later on the source's edit page. */
  editOnly?: boolean;
  /** On the edit page, offer the synced values of this breakdown as choices. */
  choicesFrom?: { metric: MetricKey; dimensionType: string };
  /** Label of the empty choice when choicesFrom is set. */
  autoLabel?: string;
}

export interface Connector<Config = unknown> {
  id: SourceId;
  name: string;
  description: string;
  /** What the user enters in the connect form. */
  fields: ConnectorField[];
  configSchema: z.ZodType<Config>;
  /** Step-by-step for getting the key, shown under the form. */
  setup: string[];
  docsUrl?: string;
  /** How far back a first sync may go. */
  maxBackfillDays: number;
  /** Metrics this connector can produce. */
  metrics: MetricKey[];
  test(config: Config): Promise<TestResult>;
  sync(config: Config, range: DateRange, ctx: SyncContext): AsyncIterable<SyncRow>;
}

export interface ConnectorListing {
  id: SourceId;
  name: string;
  description: string;
  status: "available" | "soon";
}
