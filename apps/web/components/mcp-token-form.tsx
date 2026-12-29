"use client";

import { useActionState } from "react";
import { createMcpTokenAction } from "@/app/actions";
import { CopyText } from "@/components/copy-text";

/** Makes a token and shows it once, with the line to paste into Claude Code. */
export function McpTokenForm({ origin }: { origin: string }) {
  const [state, create, pending] = useActionState(createMcpTokenAction, undefined);
  const token = state?.link;
  const cmd = token
    ? `claude mcp add --transport http signalyst ${origin}/api/mcp --header "Authorization: Bearer ${token}"`
    : "";
  return (
    <div className="flex flex-col gap-3">
      <form action={create} className="flex flex-wrap items-center gap-2">
        <input
          name="name"
          className="input w-56"
          placeholder="Name, e.g. Claude Code"
          maxLength={60}
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
          {pending ? "Creating…" : "Create token"}
        </button>
      </form>
      {token && (
        <div className="rounded-lg border border-border bg-muted p-3 text-sm">
          <p className="font-medium">{state?.ok}</p>
          <code className="mt-2 block break-all font-mono text-xs">{token}</code>
          <div className="mt-2 flex flex-wrap gap-2">
            <CopyText text={token} label="Copy token" />
            <CopyText text={cmd} label="Copy Claude Code command" />
          </div>
        </div>
      )}
    </div>
  );
}
