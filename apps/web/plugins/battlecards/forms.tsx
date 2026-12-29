"use client";

import { useActionState } from "react";
import { type BcState, generateBattlecardAction, saveBattlecardAction } from "./actions";

export function GenerateButton({
  projectId,
  competitorId,
  label,
}: {
  projectId: string;
  competitorId: string;
  label: string;
}) {
  const [state, run, pending] = useActionState<BcState, FormData>(
    generateBattlecardAction,
    undefined,
  );
  return (
    <form action={run} className="flex items-center gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="competitorId" value={competitorId} />
      <button
        type="submit"
        className="btn btn-primary btn-sm"
        disabled={pending}
        title="One AI call, no web search: built from what Signalyst already knows"
      >
        {pending ? "Writing… (about a minute)" : label}
      </button>
      {state?.error && <span className="text-xs text-bad">{state.error}</span>}
    </form>
  );
}

export function EditForm({
  projectId,
  competitorId,
  markdown,
}: {
  projectId: string;
  competitorId: string;
  markdown: string;
}) {
  const [state, save, pending] = useActionState<BcState, FormData>(saveBattlecardAction, undefined);
  return (
    <form action={save} className="flex flex-col gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="competitorId" value={competitorId} />
      <textarea
        name="markdown"
        defaultValue={markdown}
        rows={24}
        className="input font-mono text-xs leading-relaxed"
      />
      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </button>
        {state?.ok && <span className="text-sm text-good">{state.ok}</span>}
        {state?.error && <span className="text-sm text-bad">{state.error}</span>}
      </div>
    </form>
  );
}

export function PrintButton() {
  return (
    <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
      Save as PDF
    </button>
  );
}
