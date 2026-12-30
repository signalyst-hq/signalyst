import "server-only";
import "./core";
import "@/plugins";
import "./installed";

/**
 * Importing this module registers every plugin: the core app, the plugins that
 * ship in this repo (apps/web/plugins) and outside ones (SIGNALYST_PLUGINS).
 */
export {
  aiEngines,
  apiRoute,
  authProviders,
  can,
  changeLogEntries,
  changeLogTops,
  competitorBadges,
  competitorTabs,
  featureDecl,
  isEnabled,
  isProvided,
  jobs,
  lockedFeature,
  lockedSettings,
  mcpOpportunityProviders,
  mcpTools,
  navEntries,
  opportunitySteps,
  opportunityTabs,
  projectPage,
  publicPages,
  runHook,
  settingsSections,
  settingsTabs,
  todoProviders,
} from "@signalyst/plugins";
