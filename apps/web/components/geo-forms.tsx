"use client";

import { useActionState } from "react";
import { saveGeoPromptsAction } from "@/app/actions";

export function GeoPromptsForm({
  projectId,
  prompts,
  suggested,
}: {
  projectId: string;
  prompts: string[];
  suggested: boolean;
}) {
  const [state, save, pending] = useActionState(saveGeoPromptsAction, undefined);
  return (
    <form action={save} className="flex flex-col gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <textarea
        name="prompts"
        rows={8}
        defaultValue={prompts.join("\n")}
        className="input text-sm leading-relaxed"
      />
      <div className="flex flex-wrap items-center gap-3 text-xs text-text-2">
        <button type="submit" className="btn btn-secondary btn-sm" disabled={pending}>
          {pending ? "Saving…" : "Save questions"}
        </button>
        <span>
          One question per line, 10 to 30.{" "}
          {suggested ? "These are suggestions from your product profile until you save." : ""}
        </span>
        {state?.ok && <span className="text-good">{state.ok}</span>}
      </div>
    </form>
  );
}
