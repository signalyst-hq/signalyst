import "server-only";
import { getSetting, setSetting } from "@signalyst/db";
import { decryptJson, encryptJson } from "@signalyst/shared";
import { db, key } from "./server";

/**
 * Outgoing email, off until configured. Two built-in senders:
 * - Resend (HTTP API, free tier): RESEND_API_KEY
 * - Any SMTP server: SMTP_URL, e.g. smtps://user:pass@smtp.example.com:465
 * Set SIGNALYST_EMAIL_FROM too ("Signalyst <team@example.com>"). Env vars win;
 * otherwise an org admin can set one in Settings → Organization → Email.
 * Nothing here is required: invites always give a link to copy.
 */

export type EmailSender =
  | { provider: "resend"; from: string; apiKey: string }
  | { provider: "smtp"; from: string; url: string };

export interface Email {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

const SETTING = "email_sender";

function fromEnv(): EmailSender | null {
  const from = process.env.SIGNALYST_EMAIL_FROM?.trim();
  if (!from) return null;
  if (process.env.RESEND_API_KEY)
    return { provider: "resend", from, apiKey: process.env.RESEND_API_KEY };
  if (process.env.SMTP_URL) return { provider: "smtp", from, url: process.env.SMTP_URL };
  return null;
}

export async function emailSender(workspaceId: string): Promise<EmailSender | null> {
  const env = fromEnv();
  if (env) return env;
  const saved = await getSetting<{ data: string } | null>(db(), workspaceId, SETTING);
  if (!saved?.data) return null;
  try {
    return await decryptJson<EmailSender>(await key(), saved.data);
  } catch {
    return null;
  }
}

/** What Settings shows: never the key or the SMTP password. */
export async function emailStatus(workspaceId: string) {
  const env = fromEnv();
  const s = env ?? (await emailSender(workspaceId));
  return {
    ready: Boolean(s),
    provider: s?.provider ?? null,
    from: s?.from ?? "",
    source: env ? ("env" as const) : s ? ("settings" as const) : null,
    smtpHost: s?.provider === "smtp" ? safeHost(s.url) : null,
  };
}

const safeHost = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
};

export async function saveEmailSender(workspaceId: string, s: EmailSender | null) {
  await setSetting(
    db(),
    workspaceId,
    SETTING,
    s ? { data: await encryptJson(await key(), s) } : null,
  );
}

/** Send one email. Never throws; returns why it didn't go. */
export async function sendEmail(
  workspaceId: string,
  email: Email,
  sender?: EmailSender | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const s = sender ?? (await emailSender(workspaceId));
  if (!s) return { ok: false, error: "Email isn't set up." };
  try {
    if (s.provider === "resend") {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${s.apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          from: s.from,
          to: [email.to],
          subject: email.subject,
          text: email.text,
          html: email.html,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        return {
          ok: false,
          error: `Resend said: ${(body.message ?? res.statusText).slice(0, 160)}`,
        };
      }
      return { ok: true };
    }
    const nodemailer = await import("nodemailer");
    const t = nodemailer.createTransport(s.url);
    await t.sendMail({
      from: s.from,
      to: email.to,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
    return { ok: true };
  } catch (err) {
    // Don't echo SMTP URLs (they hold passwords) back to the page.
    const msg =
      err instanceof Error ? err.message.replace(/\w+:\/\/[^\s]+/g, "[server]") : "unknown error";
    return { ok: false, error: `Could not send: ${msg.slice(0, 160)}` };
  }
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The invite email. Plain and short; the link is the whole point. */
export function inviteEmail(p: { to: string; org: string; inviter: string; link: string }): Email {
  const subject = `${p.inviter} invited you to ${p.org} on Signalyst`;
  const text = `${p.inviter} invited you to join ${p.org} on Signalyst.\n\nAccept the invite: ${p.link}\n\nThe link works for 7 days. If you weren't expecting this, ignore this email.`;
  const html = `<p>${esc(p.inviter)} invited you to join <strong>${esc(p.org)}</strong> on Signalyst.</p><p><a href="${esc(p.link)}">Accept the invite</a></p><p style="color:#666;font-size:13px">The link works for 7 days. If you weren't expecting this, ignore this email.</p>`;
  return { to: p.to, subject, text, html };
}
