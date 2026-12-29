"use client";

import { useActionState } from "react";
import { saveReportScheduleAction } from "@/app/actions";

export function ReportScheduleForm({ projectId, value }: { projectId: string; value: string }) {
  const [state, save, pending] = useActionState(saveReportScheduleAction, undefined);
  return (
    <form action={save} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="projectId" value={projectId} />
      <select name="every" defaultValue={value} className="input w-auto">
        <option value="off">Off</option>
        <option value="week">Weekly KPI report to Slack</option>
        <option value="month">Monthly KPI report to Slack</option>
      </select>
      <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </button>
      {state?.ok && <span className="text-sm text-good">{state.ok}</span>}
    </form>
  );
}
