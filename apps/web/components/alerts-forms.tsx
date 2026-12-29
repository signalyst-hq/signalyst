"use client";

import { useActionState } from "react";
import { saveGoalsAction, sendAlertsSlackAction } from "@/app/actions";

export function SlackAlertsButton({ projectId }: { projectId: string }) {
  const [state, send, pending] = useActionState(sendAlertsSlackAction, undefined);
  return (
    <form action={send} className="flex items-center gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <button type="submit" className="btn btn-secondary btn-sm" disabled={pending}>
        {pending ? "Sending…" : "Send new alerts to Slack"}
      </button>
      {state?.ok && <span className="text-xs text-good">{state.ok}</span>}
      {state?.error && <span className="text-xs text-bad">{state.error}</span>}
    </form>
  );
}

export function GoalsForm({
  projectId,
  metrics,
  goals,
}: {
  projectId: string;
  metrics: { value: string; label: string }[];
  goals: { metric: string; target: number; period: "week" | "month" }[];
}) {
  const [state, save, pending] = useActionState(saveGoalsAction, undefined);
  return (
    <form action={save} className="flex flex-col gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
          <select name={`metric${i}`} defaultValue={goals[i]?.metric ?? ""} className="input w-56">
            <option value="">No goal</option>
            {metrics.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          <input
            name={`target${i}`}
            type="number"
            min={0}
            step="any"
            defaultValue={goals[i]?.target ?? ""}
            placeholder="Target"
            className="input w-28"
          />
          <select
            name={`period${i}`}
            defaultValue={goals[i]?.period ?? "month"}
            className="input w-32"
          >
            <option value="week">per week</option>
            <option value="month">per month</option>
          </select>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
          {pending ? "Saving…" : "Save goals"}
        </button>
        {state?.ok && <span className="text-sm text-good">{state.ok}</span>}
      </div>
    </form>
  );
}
