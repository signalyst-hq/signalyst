"use client";

import { useActionState } from "react";
import { generateGapActionsAction } from "@/app/actions";

export function GapActionsButton({
  projectId,
  competitorId,
  again,
}: {
  projectId: string;
  competitorId: string;
  again: boolean;
}) {
  const [state, run, pending] = useActionState(generateGapActionsAction, undefined);
  return (
    <form action={run} className="flex items-center gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="competitorId" value={competitorId} />
      <button
        type="submit"
        className="btn btn-secondary btn-sm"
        disabled={pending}
        title="One AI call, no web search"
      >
        {pending ? "Thinking… (about a minute)" : again ? "Refresh" : "Suggest next steps"}
      </button>
      {state?.error && <span className="text-xs text-bad">{state.error}</span>}
    </form>
  );
}
