"use client";

import { useActionState } from "react";
import { saveProjectInputsAction } from "@/app/actions";

type Field = { key: string; label: string; placeholder: string; type?: "date" };

export function ProjectInputsForm({
  projectId,
  fields,
  values,
}: {
  projectId: string;
  fields: Field[];
  values: Record<string, string | undefined>;
}) {
  const [state, save, pending] = useActionState(saveProjectInputsAction, undefined);
  return (
    <form action={save} className="flex flex-col gap-3">
      <input type="hidden" name="projectId" value={projectId} />
      <div className="grid gap-3 md:grid-cols-2">
        {fields.map((f) => (
          <label key={f.key} className="flex flex-col gap-1 text-sm">
            <span className="text-text-2">{f.label}</span>
            <input
              name={f.key}
              type={f.type ?? "text"}
              defaultValue={values[f.key] ?? ""}
              placeholder={f.placeholder}
              maxLength={300}
              className="input"
            />
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
          {pending ? "Saving…" : "Save answers"}
        </button>
        {state?.ok && <span className="text-sm text-good">{state.ok}</span>}
        {state?.error && <span className="text-sm text-bad">{state.error}</span>}
      </div>
    </form>
  );
}
