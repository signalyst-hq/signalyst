"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { type EmailSender, emailSender, saveEmailSender, sendEmail } from "@/lib/email";

export type EmailFormState = { ok?: string; error?: string } | undefined;

/** Settings → Organization → Email. A blank key or SMTP URL keeps the saved one. */
export async function saveEmailAction(_: EmailFormState, form: FormData): Promise<EmailFormState> {
  const user = await requireAdmin("changed the email sender", form);
  const provider = String(form.get("provider") ?? "off");
  if (provider === "off") {
    await saveEmailSender(user.workspaceId, null);
    revalidatePath("/settings");
    return { ok: "Email is off. Invites still give a link to copy." };
  }
  const from = z.string().trim().min(3).max(200).safeParse(form.get("from"));
  if (!from.success || !/@/.test(from.data))
    return { error: 'Enter a From address, like "Signalyst <team@yourdomain.com>".' };
  const secret = String(form.get("secret") ?? "").trim();
  const now = await emailSender(user.workspaceId);
  let s: EmailSender;
  if (provider === "resend") {
    const apiKey = secret || (now?.provider === "resend" ? now.apiKey : "");
    if (!apiKey.startsWith("re_")) return { error: "Paste a Resend API key (it starts with re_)." };
    s = { provider: "resend", from: from.data, apiKey };
  } else if (provider === "smtp") {
    const url = secret || (now?.provider === "smtp" ? now.url : "");
    if (!/^smtps?:\/\//.test(url))
      return { error: "Enter an SMTP URL, like smtps://user:pass@smtp.example.com:465." };
    s = { provider: "smtp", from: from.data, url };
  } else return { error: "Pick a sender." };
  await saveEmailSender(user.workspaceId, s);
  revalidatePath("/settings");
  return { ok: "Saved. Send yourself a test email to check it." };
}

export async function testEmailAction(_: EmailFormState, form: FormData): Promise<EmailFormState> {
  const user = await requireAdmin(undefined, form);
  const r = await sendEmail(user.workspaceId, {
    to: user.email,
    subject: "Signalyst test email",
    text: "If you can read this, Signalyst can send invites by email.",
  });
  return r.ok ? { ok: `Sent to ${user.email}. Check your inbox (and spam).` } : { error: r.error };
}
