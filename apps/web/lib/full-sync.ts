import "server-only";
import { getSetting, listCompetitors, listConnections, setSetting } from "@signalyst/db";
import { syncConnection } from "@signalyst/jobs";
import { addDays, todayIso } from "@signalyst/shared";
import { aiStatus } from "@/lib/ai/engine";
import { db, deps } from "@/lib/server";
import { pool } from "@/lib/web-checks";

/**
 * Sync everything for one project, in the order each step needs: fresh numbers
 * from every connected tool, the site scan, then every AI read in three parallel
 * tracks (site, numbers, competitors), then the to-do list is regrouped.
 * Progress is saved after every step so the page can show it.
 */

export type StepStatus = "waiting" | "running" | "done" | "error" | "skipped";
export interface SyncStep {
  id: string;
  label: string;
  status: StepStatus;
  note?: string;
}
export interface FullSync {
  status: "running" | "done";
  startedAt: string;
  finishedAt?: string;
  steps: SyncStep[];
}

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

const STEPS: { id: string; label: string }[] = [
  { id: "data", label: "Numbers from your connected tools" },
  { id: "scan", label: "Site scan" },
  { id: "profile", label: "Product profile" },
  { id: "insights", label: "Insights" },
  { id: "features", label: "Features" },
  { id: "competitors", label: "Competitors" },
  { id: "gtm", label: "GTM plan" },
  { id: "visibility", label: "Visibility" },
  { id: "mentions", label: "Mentions" },
  { id: "opportunities", label: "Opportunities" },
  { id: "actions", label: "Actions list" },
];

const key = (pid: string) => `full_sync:${pid}`;
const running = new Set<string>();

export async function fullSyncState(p: { id: string; workspaceId: string }) {
  const s = await getSetting<FullSync | null>(db(), p.workspaceId, key(p.id));
  // A sync cut short by a restart shows as finished, not stuck.
  if (s?.status === "running" && !running.has(p.id))
    return {
      ...s,
      status: "done" as const,
      steps: s.steps.map((x) =>
        x.status === "running" || x.status === "waiting"
          ? { ...x, status: "error" as const, note: "Stopped by a restart" }
          : x,
      ),
    };
  return s;
}

/** Waits until a background job leaves "running" (or 20 minutes pass). */
async function settle(read: () => Promise<{ status?: string } | null | undefined>) {
  await new Promise((r) => setTimeout(r, 1500));
  const end = Date.now() + 20 * 60_000;
  while (Date.now() < end) {
    const s = await read();
    if (s?.status !== "running") return s;
    await new Promise((r) => setTimeout(r, 5000));
  }
  return { status: "error" };
}

export async function startFullSync(p: P) {
  if (running.has(p.id)) return;
  running.add(p.id);
  const state: FullSync = {
    status: "running",
    startedAt: new Date().toISOString(),
    steps: STEPS.map((s) => ({ ...s, status: "waiting" })),
  };
  const save = () => setSetting(db(), p.workspaceId, key(p.id), state);
  const set = async (id: string, status: StepStatus, note?: string) => {
    const s = state.steps.find((x) => x.id === id);
    if (s) Object.assign(s, { status, note });
    await save();
  };
  /** Runs one step; a job's own error is shown on the step and the sync goes on. */
  const step = async (id: string, run: () => Promise<unknown>) => {
    await set(id, "running");
    try {
      const r = (await run()) as { status?: string; error?: string } | null | undefined;
      if (state.steps.find((x) => x.id === id)?.status === "skipped") return;
      if (r && r.status === "error") await set(id, "error", r.error ?? "Failed");
      else await set(id, "done");
    } catch (err) {
      await set(id, "error", err instanceof Error ? err.message.slice(0, 160) : "Failed");
    }
  };
  await save();

  void (async () => {
    try {
      const ai = (await aiStatus(p.workspaceId)).ready;
      const J = await import("@/lib/ai/jobs");

      await step("data", async () => {
        const conns = await listConnections(db(), p.id);
        if (!conns.length) return void (await set("data", "skipped", "No tools connected"));
        const d = await deps();
        const to = todayIso();
        let failed = 0;
        for (const c of conns) {
          const from = c.lastSyncAt ? addDays(c.lastSyncAt.slice(0, 10), -3) : addDays(to, -89);
          await syncConnection(d, c.id, { from, to }).catch(() => failed++);
        }
        if (failed)
          return {
            status: "error",
            error: `${failed} of ${conns.length} tools failed. See Sources.`,
          };
      });
      const { siteScan, startSiteScan } = await import("@/lib/site-scan");
      if (p.url)
        await step("scan", async () => {
          await startSiteScan(p);
          return settle(() => siteScan(p.workspaceId, p.id));
        });
      else await set("scan", "skipped", "No website on this project");

      const aiSteps = [
        "profile",
        "insights",
        "features",
        "competitors",
        "gtm",
        "visibility",
        "mentions",
        "opportunities",
      ];
      if (!ai) {
        for (const id of aiSteps) await set(id, "skipped", "Connect an AI in Settings");
      } else {
        const webNeeded = (id: string) =>
          !p.url && ["profile", "gtm", "visibility", "mentions", "opportunities"].includes(id);
        for (const id of aiSteps)
          if (webNeeded(id)) await set(id, "skipped", "No website on this project");

        const [F, M, C, R] = await Promise.all([
          import("@/lib/ai/features"),
          import("@/lib/ai/mentions"),
          import("@/lib/ai/community"),
          import("@/lib/ai/rivals"),
        ]);
        // Three tracks side by side. The site track runs the product profile first,
        // because the plan, visibility, mentions and opportunities read it. Numbers
        // and competitors don't wait for it.
        const site = async () => {
          if (!p.url) return;
          await step("profile", async () => {
            await J.startProductProfile(p);
            return settle(() => J.jobState(p, "product_profile"));
          });
          await Promise.all([
            step("gtm", async () => {
              await J.startGtmPlan(p);
              return settle(() => J.jobState(p, "gtm_plan"));
            }),
            step("visibility", async () => {
              await J.startVisibility(p);
              return settle(() => J.jobState(p, "visibility"));
            }),
            step("mentions", async () => {
              await M.startMentions(p);
              return settle(() => M.mentionsState(p));
            }),
            step("opportunities", async () => {
              await C.startCommunity(p);
              return settle(() => C.communityState(p));
            }),
          ]);
        };
        const numbers = () =>
          Promise.all([
            step("insights", async () => {
              await J.startInsights(p);
              return settle(() => J.jobState(p, "ai_insights"));
            }),
            step("features", async () => {
              await F.startFeatures(p);
              return settle(() => F.featuresState(p));
            }),
          ]);
        const rivals = () =>
          step("competitors", async () => {
            const list = await listCompetitors(db(), p.id);
            if (!list.length)
              return void (await set("competitors", "skipped", "No competitors added"));
            let n = 0;
            const note = () => set("competitors", "running", `${n} of ${list.length} pulled`);
            await note();
            await pool(list, 3, async (r) => {
              await R.pullRival(p, r);
              n++;
              await note();
            });
            await J.startCompetitorWatch(p);
            return settle(() => J.jobState(p, "competitor_watch"));
          });
        await Promise.all([site(), numbers(), rivals()]);
      }

      await step("actions", async () => {
        const { collectActions } = await import("@/lib/actions");
        await collectActions(p);
        return settle(() => J.jobState(p, "todos"));
      });
    } finally {
      state.status = "done";
      state.finishedAt = new Date().toISOString();
      await save();
      running.delete(p.id);
    }
  })();
}
