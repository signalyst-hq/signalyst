"use client";

import { Plus } from "lucide-react";
import { useActionState } from "react";
import { addCompetitorAction } from "@/app/actions";

export function AddCompetitorForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useActionState(addCompetitorAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="label min-w-40 flex-1">
          Name
          <input name="name" className="input" placeholder="Rival" required />
        </label>
        <label className="label min-w-48 flex-1">
          Website
          <input name="domain" className="input" placeholder="rival.com" required />
        </label>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          <Plus size={14} /> Add
        </button>
      </div>
      {state?.error && <p className="text-sm text-bad">{state.error}</p>}
      {state?.ok && <p className="text-sm text-good">{state.ok}</p>}
    </form>
  );
}
