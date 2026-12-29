"use client";

import { useActionState } from "react";
import { saveAutoRefreshAction } from "@/app/actions";

export function AutoRefreshForm({
  value,
  options,
  disabled,
  projectId,
}: {
  value: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  /** Set for a project override; left out for the organization default. */
  projectId?: string;
}) {
  const [state, save, pending] = useActionState(saveAutoRefreshAction, undefined);
  return (
    <form action={save} className="flex flex-wrap items-center gap-3">
      {projectId && <input type="hidden" name="projectId" value={projectId} />}
      <select name="every" defaultValue={value} className="input w-auto" disabled={disabled}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <button type="submit" className="btn btn-primary btn-sm" disabled={disabled || pending}>
        {pending ? "Saving…" : "Save"}
      </button>
      {state?.ok && <span className="text-sm text-good">{state.ok}</span>}
      {state?.error && <span className="text-sm text-bad">{state.error}</span>}
    </form>
  );
}
