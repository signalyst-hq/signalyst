"use client";

import { useActionState, useState } from "react";
import { saveFunnelAction } from "@/app/actions";

type Opt = { value: string; label: string };

/** Up to six steps, each a metric, a page or a product event. */
export function FunnelBuilder({
  projectId,
  options,
  initial,
}: {
  projectId: string;
  options: { metrics: Opt[]; pages: Opt[]; events: Opt[] };
  initial?: { id: string; name: string; steps: string[] };
}) {
  const [state, save, pending] = useActionState(saveFunnelAction, undefined);
  const [n, setN] = useState(Math.max(2, initial?.steps.length ?? 3));
  return (
    <form action={save} className="flex flex-col gap-3">
      <input type="hidden" name="projectId" value={projectId} />
      {initial && <input type="hidden" name="funnelId" value={initial.id} />}
      <input
        name="name"
        defaultValue={initial?.name ?? ""}
        placeholder="Funnel name"
        className="input"
        maxLength={80}
      />
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-2 text-sm">
          <span className="w-6 shrink-0 text-text-2">{i + 1}.</span>
          <select name={`step${i}`} defaultValue={initial?.steps[i] ?? ""} className="input">
            <option value="">Pick a step</option>
            <optgroup label="Numbers">
              {options.metrics.map((o) => (
                <option key={o.value} value={`metric|${o.value}`}>
                  {o.label}
                </option>
              ))}
            </optgroup>
            {options.pages.length > 0 && (
              <optgroup label="Pages (visits)">
                {options.pages.map((o) => (
                  <option key={o.value} value={`page|${o.value}`}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            )}
            {options.events.length > 0 && (
              <optgroup label="Product events (Amplitude)">
                {options.events.map((o) => (
                  <option key={o.value} value={`event|${o.value}`}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {n < 6 && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setN(n + 1)}>
            Add step
          </button>
        )}
        {n > 2 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setN(n - 1)}>
            Remove last
          </button>
        )}
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
          {pending ? "Saving…" : "Save funnel"}
        </button>
        {state?.error && <span className="text-sm text-bad">{state.error}</span>}
      </div>
    </form>
  );
}
