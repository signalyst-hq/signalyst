"use client";

import { useActionState } from "react";
import { startReportAction } from "./actions";

export function ReportForm({ url }: { url?: string }) {
  const [state, start, pending] = useActionState(startReportAction, undefined);
  return (
    <form action={start} className="card flex flex-col gap-3 p-5">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Your website</span>
        <input
          name="url"
          required
          defaultValue={url}
          placeholder="yourproduct.com"
          className="input"
          autoComplete="url"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-text-2">Email (optional, if you want us to follow up)</span>
        <input name="email" type="email" placeholder="you@company.com" className="input" />
      </label>
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Starting…" : "Get my free report"}
      </button>
      {state?.error && <p className="text-sm text-bad">{state.error}</p>}
      <p className="text-xs text-text-2">
        Takes 2 to 4 minutes. Signalyst reads your site and searches the web for your closest
        competitors, their pricing and recent launches.
      </p>
    </form>
  );
}
