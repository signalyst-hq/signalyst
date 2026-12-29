"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { projectsList } from "@/lib/server";
import { battlecard, generateBattlecard, saveBattlecard, toggleShare } from "./lib";

async function own(form: FormData) {
  await requireUser();
  const p = (await projectsList()).find((x) => x.id === String(form.get("projectId") ?? ""));
  if (!p) throw new Error("Project not found");
  return { p, cid: String(form.get("competitorId") ?? "") };
}

export type BcState = { error?: string; ok?: string } | undefined;

export async function generateBattlecardAction(_: BcState, form: FormData): Promise<BcState> {
  const { p, cid } = await own(form);
  try {
    await generateBattlecard(p, cid);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Couldn't build the battlecard." };
  }
  revalidatePath(`/p/${p.id}/x/battlecards`);
  return { ok: "Battlecard updated." };
}

export async function saveBattlecardAction(_: BcState, form: FormData): Promise<BcState> {
  const { p, cid } = await own(form);
  const b = await battlecard(p, cid);
  if (!b) return { error: "Generate the battlecard first." };
  b.markdown = String(form.get("markdown") ?? "").slice(0, 20000);
  b.editedAt = new Date().toISOString();
  await saveBattlecard(p, b);
  revalidatePath(`/p/${p.id}/x/battlecards`);
  return { ok: "Saved." };
}

export async function toggleShareAction(form: FormData): Promise<void> {
  const { p, cid } = await own(form);
  await toggleShare(p, cid);
  revalidatePath(`/p/${p.id}/x/battlecards`);
}
