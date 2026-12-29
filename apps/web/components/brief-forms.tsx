"use client";

import { useActionState } from "react";
import { saveSlackWebhookAction, sendBriefSlackAction } from "@/app/actions";

export function SendToSlack({ projectId, briefId }: { projectId: string; briefId: string }) {
  const [state, send, pending] = useActionState(sendBriefSlackAction, undefined);
  return (
    <form action={send} className="flex items-center gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="briefId" value={briefId} />
      <button type="submit" className="btn btn-secondary btn-sm" disabled={pending}>
        {pending ? "Sending…" : "Send to Slack"}
      </button>
      {state?.ok && <span className="text-xs text-good">{state.ok}</span>}
      {state?.error && <span className="text-xs text-bad">{state.error}</span>}
    </form>
  );
}

export function SlackWebhookForm({ projectId, hasUrl }: { projectId: string; hasUrl: boolean }) {
  const [state, save, pending] = useActionState(saveSlackWebhookAction, undefined);
  return (
    <form action={save} className="flex flex-col gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <input
        name="url"
        type="password"
        className="input"
        placeholder={
          hasUrl
            ? "Saved. Paste a new URL to replace, or leave empty to remove"
            : "https://hooks.slack.com/services/…"
        }
        autoComplete="off"
      />
      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        {state?.ok && <span className="text-sm text-good">{state.ok}</span>}
        {state?.error && <span className="text-sm text-bad">{state.error}</span>}
      </div>
    </form>
  );
}
