/**
 * What plugins outside this app can use, as one import:
 *   import { askAi, ListingRow, … } from "@signalyst/web/sdk";
 * Keeping plugins on this surface (plus @signalyst/db, @signalyst/shared and
 * @signalyst/plugins) lets the app change inside without breaking them.
 */
export { ActionOpen } from "@/components/action-open";
export { DoneToggle, Favicon, keyOf } from "@/components/bits";
export { CopyText } from "@/components/copy-text";
export { Markdown } from "@/components/markdown";
export { EffortChip, PlatformBadge, platformOf, When } from "@/components/opp-ui";
export { GapRow, gapTodo, ListingRow, listingTodo } from "@/components/opportunities";
export { Chip, type Tone } from "@/components/viz";
export { type Community, communityState, type Effort } from "@/lib/ai/community";
export { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
export { actionStatuses, jobState, type ProductProfile, visibility } from "@/lib/ai/jobs";
export { rivalState } from "@/lib/ai/rivals";
export {
  hashPassword,
  requireAdmin,
  requireUser,
  requireWriter,
  startSession,
  switchTeam,
  type Viewer,
} from "@/lib/auth";
export { eventLabels, sendBriefToSlack, slackWebhook } from "@/lib/decisions";
export { ago } from "@/lib/format";
export { citedWithoutYou, geoRuns } from "@/lib/geo";
export { googleClient } from "@/lib/google";
export { fmtKpi, kpiSnapshot } from "@/lib/kpi";
export { db, projectsList } from "@/lib/server";
export { checkLink, pool } from "@/lib/web-checks";
