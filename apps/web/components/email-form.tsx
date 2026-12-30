"use client";

import { useActionState, useState } from "react";
import { type EmailFormState, saveEmailAction, testEmailAction } from "@/app/email-actions";

type Status = {
  ready: boolean;
  provider: "resend" | "smtp" | null;
  from: string;
  source: "env" | "settings" | null;
  smtpHost: string | null;
};

function Note({ state }: { state: EmailFormState }) {
  if (state?.ok) return <p className="text-sm text-good">{state.ok}</p>;
  if (state?.error) return <p className="text-sm text-bad">{state.error}</p>;
  return null;
}

export function EmailForm({ status, admin }: { status: Status; admin: boolean }) {
  const [saved, save, saving] = useActionState(saveEmailAction, undefined);
  const [tested, test, testing] = useActionState(testEmailAction, undefined);
  const [provider, setProvider] = useState<string>(status.provider ?? "off");

  if (status.source === "env")
    return (
      <div className="space-y-2 text-sm">
        <p>
          Set on the server:{" "}
          {status.provider === "resend" ? "Resend" : `SMTP (${status.smtpHost ?? "server"})`}, from{" "}
          <code>{status.from}</code>.
        </p>
        <form action={test}>
          <button type="submit" className="btn btn-secondary btn-sm" disabled={!admin || testing}>
            {testing ? "Sending…" : "Send me a test email"}
          </button>
        </form>
        <Note state={tested} />
      </div>
    );

  return (
    <div className="space-y-3">
      <form action={save} className="flex flex-col gap-3">
        <label className="label w-56">
          Sender
          <select
            name="provider"
            className="input"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            disabled={!admin}
          >
            <option value="off">Off: invites give a link to copy</option>
            <option value="resend">Resend</option>
            <option value="smtp">SMTP server</option>
          </select>
        </label>
        {provider !== "off" && (
          <>
            <label className="label max-w-md">
              From
              <input
                name="from"
                className="input"
                defaultValue={status.from}
                placeholder="Signalyst <team@yourdomain.com>"
                disabled={!admin}
              />
            </label>
            <label className="label max-w-md">
              {provider === "resend" ? "Resend API key" : "SMTP URL"}
              <input
                name="secret"
                type="password"
                autoComplete="off"
                className="input"
                placeholder={
                  status.provider === provider
                    ? "Saved. Leave blank to keep it."
                    : provider === "resend"
                      ? "re_..."
                      : "smtps://user:password@smtp.example.com:465"
                }
                disabled={!admin}
              />
            </label>
            <p className="text-xs text-text-2">
              {provider === "resend"
                ? "Free tier: 3,000 emails a month. Verify your domain in Resend first so invites don't land in spam."
                : "Any mail server works (Gmail with an app password, Zoho, SES, Postmark). Saved encrypted."}
            </p>
          </>
        )}
        <div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={!admin || saving}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
        <Note state={saved} />
      </form>
      {status.ready && (
        <form action={test}>
          <button type="submit" className="btn btn-secondary btn-sm" disabled={!admin || testing}>
            {testing ? "Sending…" : "Send me a test email"}
          </button>
          <Note state={tested} />
        </form>
      )}
    </div>
  );
}
