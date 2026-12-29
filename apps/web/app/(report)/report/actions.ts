"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { startReport } from "@/lib/report";

export type ReportFormState = { error?: string } | undefined;

export async function startReportAction(
  _: ReportFormState,
  form: FormData,
): Promise<ReportFormState> {
  const url = String(form.get("url") ?? "").slice(0, 300);
  const email = String(form.get("email") ?? "").trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { error: "Check the email address." };
  const h = await headers();
  const who = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
  const r = await startReport(url, who, email || undefined);
  if (!r.ok) return { error: r.error };
  redirect(`/r/${r.id}`);
}
