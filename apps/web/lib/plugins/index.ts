import "server-only";
import "./core";
import "@/plugins";
import "./installed";

/**
 * Importing this module registers every plugin: the core app, the plugins that
 * ship in this repo (apps/web/plugins) and outside ones (SIGNALYST_PLUGINS).
 */
export {
  apiRoute,
  can,
  competitorTabs,
  featureDecl,
  isEnabled,
  isProvided,
  jobs,
  lockedFeature,
  mcpOpportunityProviders,
  mcpTools,
  navEntries,
  opportunitySteps,
  opportunityTabs,
  projectPage,
  runHook,
  settingsSections,
  settingsTabs,
  todoProviders,
} from "@signalyst/plugins";
