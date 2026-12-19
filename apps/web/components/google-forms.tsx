"use client";

import { useActionState } from "react";
import { connectGoogleAction, type FormState, saveGoogleClientAction } from "@/app/actions";
import { FileTextarea } from "@/components/forms";

function Message({ state }: { state: FormState }) {
  if (state?.error) return <p className="text-sm text-bad">{state.error}</p>;
  if (state?.ok) return <p className="text-sm text-good">{state.ok}</p>;
  return null;
}

/** Settings: load the OAuth client JSON downloaded from Google Cloud. */
export function GoogleClientForm({ saved }: { saved?: string }) {
  const [state, action, pending] = useActionState(saveGoogleClientAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <FileTextarea
        name="client"
        placeholder={
          saved
            ? `Saved: ${saved}. Load a new file to replace it.`
            : '{ "installed": { "client_id": … } }'
        }
        required
      />
      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-secondary" disabled={pending}>
          {pending ? "Saving…" : "Save client"}
        </button>
        <Message state={state} />
      </div>
    </form>
  );
}

export interface PickChoice {
  value: string;
  label: string;
  sub?: string;
}

/** Connect page: pick a GA4 property or Search Console site from the signed-in account. */
export function GooglePickForm({
  source,
  projectId,
  choices,
  suggested,
}: {
  source: "ga4" | "gsc";
  projectId: string;
  choices: PickChoice[];
  suggested?: string;
}) {
  const [state, action, pending] = useActionState(connectGoogleAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="projectId" value={projectId} />
      <div className="flex max-h-80 flex-col gap-1.5 overflow-y-auto">
        {choices.map((c) => (
          <label
            key={c.value}
            className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2.5 has-[:checked]:border-brand has-[:checked]:bg-muted"
          >
            <input
              type="radio"
              name="choice"
              value={c.value}
              defaultChecked={c.value === suggested}
              required
            />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{c.label}</span>
              {c.sub && <span className="block truncate text-xs text-text-2">{c.sub}</span>}
            </span>
          </label>
        ))}
      </div>
      <Message state={state} />
      <div className="flex justify-end border-t border-border pt-4">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Testing connection…" : "Connect"}
        </button>
      </div>
    </form>
  );
}
