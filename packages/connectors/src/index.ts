import { amplitudeConnector } from "./amplitude";
import { cloudflareConnector } from "./cloudflare";
import { ga4Connector } from "./ga4";
import { gscConnector } from "./gsc";

export { gscQueries, gscRows } from "./gsc";

import { hnConnector } from "./hn";
import { posthogConnector } from "./posthog";
import { sentryConnector } from "./sentry";
import { stripeConnector } from "./stripe";
import type { Connector, ConnectorListing, SourceId } from "./types";

export {
  GOOGLE_SCOPES,
  GOOGLE_SIGNIN_EXPIRED,
  type GoogleOAuth,
  googleUserToken,
  isGoogleSigninExpired,
} from "./google/auth";
export * from "./site/scan";
export * from "./types";

// biome-ignore lint/suspicious/noExplicitAny: registry holds connectors with different configs
const CONNECTORS: Record<SourceId, Connector<any>> = {
  stripe: stripeConnector,
  ga4: ga4Connector,
  gsc: gscConnector,
  amplitude: amplitudeConnector,
  posthog: posthogConnector,
  cloudflare: cloudflareConnector,
  sentry: sentryConnector,
  hn: hnConnector,
};

export function getConnector(id: string): Connector<unknown> | null {
  return (CONNECTORS as Record<string, Connector<unknown>>)[id] ?? null;
}

const ORDER: SourceId[] = [
  "stripe",
  "ga4",
  "gsc",
  "amplitude",
  "posthog",
  "cloudflare",
  "sentry",
  "hn",
];

/** Everything shown on the "Connect sources" screen, in order. */
export const CONNECTOR_LIST: ConnectorListing[] = ORDER.map((id) => ({
  id,
  name: CONNECTORS[id].name,
  description: CONNECTORS[id].description,
  status: "available",
}));

/**
 * When several sources report the same metric (visits from GA4 and Cloudflare),
 * use one of them instead of adding them up. First connected source wins.
 */
export const SOURCE_PREFERENCE: Record<string, SourceId[]> = {
  "traffic.visits": ["ga4", "cloudflare", "posthog"],
  "traffic.users": ["ga4"],
  "traffic.pageviews": ["ga4", "cloudflare", "posthog"],
  "product.active_users": ["amplitude", "posthog"],
  "product.signups": ["amplitude", "posthog"],
  "product.activations": ["amplitude", "posthog"],
};
