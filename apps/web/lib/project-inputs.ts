import "server-only";
import { getSetting, setSetting } from "@signalyst/db";
import { db } from "./server";

/** Optional answers from the founder that Opportunities can't read from data. */
export interface ProjectInputs {
  /** YYYY-MM-DD; a future date means not launched yet. */
  launched?: string;
  users?: string;
  revenue?: string;
  goal?: string;
  audience?: string;
  /** Channels and brand they already have: newsletter, X following, communities… */
  channels?: string;
}

export const INPUT_FIELDS: {
  key: keyof ProjectInputs;
  label: string;
  placeholder: string;
  type?: "date";
}[] = [
  { key: "launched", label: "Launch date", placeholder: "", type: "date" },
  { key: "users", label: "Users today", placeholder: "e.g. 40 weekly active, 300 signups" },
  { key: "revenue", label: "Revenue today", placeholder: "e.g. none yet, ₹20k MRR" },
  { key: "goal", label: "Main goal right now", placeholder: "e.g. first 100 paying users" },
  { key: "audience", label: "Who it's for", placeholder: "e.g. consultants who live in Zoom" },
  {
    key: "channels",
    label: "Channels and brand you already have",
    placeholder: "e.g. 2k on X, a newsletter, active in r/macapps",
  },
];

const key = (projectId: string) => `inputs:${projectId}`;

export async function projectInputs(p: { id: string; workspaceId: string }) {
  return (await getSetting<ProjectInputs | null>(db(), p.workspaceId, key(p.id))) ?? {};
}

export async function saveProjectInputs(
  p: { id: string; workspaceId: string },
  inputs: ProjectInputs,
) {
  await setSetting(db(), p.workspaceId, key(p.id), inputs);
}

/** The answers as lines for a prompt; empty when none are given. */
export function inputLines(i: ProjectInputs): string[] {
  return INPUT_FIELDS.filter((f) => i[f.key]?.trim()).map((f) => `${f.label}: ${i[f.key]?.trim()}`);
}
