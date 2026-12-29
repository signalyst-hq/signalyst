"use client";

import { Check, Pencil, X } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { createMcpTokenAction, renameMcpTokenAction, revokeMcpTokenAction } from "@/app/actions";
import { CopyText } from "@/components/copy-text";

const defaultName = () =>
  `Claude Desktop – ${new Date().toLocaleDateString("en", { month: "short", day: "numeric" })}`;

/** Step 1: name it. Step 2: copy it once. */
export function McpTokenForm({ origin }: { origin: string }) {
  const [state, create, pending] = useActionState(createMcpTokenAction, undefined);
  const [shown, setShown] = useState<string | null>(null);
  const [name, setName] = useState("");
  useEffect(() => setName(defaultName()), []);
  useEffect(() => {
    if (state?.link) setShown(state.link);
  }, [state]);
  const cmd = shown
    ? `claude mcp add --transport http signalyst ${origin}/api/mcp --header "Authorization: Bearer ${shown}"`
    : "";

  if (shown)
    return (
      <div className="rounded-lg border border-warn/50 bg-warn/5 p-4 text-sm">
        <p className="font-medium">Copy your new token now. It's shown only once.</p>
        <p className="mt-0.5 text-xs text-text-2">
          Signalyst keeps only a hash, so it can't show it again. Lost it? Revoke it and make a new
          one.
        </p>
        <code className="mt-3 block break-all rounded-md border border-border bg-surface px-3 py-2 font-mono text-xs">
          {shown}
        </code>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <CopyText text={shown} label="Copy token" />
          <CopyText text={cmd} label="Copy Claude Code command" />
          <button
            type="button"
            className="btn btn-primary btn-sm ml-auto"
            onClick={() => {
              setShown(null);
              setName(defaultName());
            }}
          >
            I've copied it
          </button>
        </div>
      </div>
    );

  return (
    <form action={create} className="flex flex-col gap-2 rounded-lg border border-border p-4">
      <label className="text-sm font-medium" htmlFor="token-name">
        New token
      </label>
      <p className="text-xs text-text-2">
        Name it after where you'll use it, so you can tell tokens apart.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="token-name"
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="input w-72"
          maxLength={60}
          required
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending || !name.trim()}>
          {pending ? "Creating…" : "Create token"}
        </button>
      </div>
    </form>
  );
}

/** One token in the list: rename in place, revoke. */
export function TokenRow({ id, name, meta }: { id: string; name: string; meta: string }) {
  const [editing, setEditing] = useState(false);
  return (
    <li className="flex items-center gap-3 px-4 py-3 text-sm">
      <div className="min-w-0 flex-1">
        {editing ? (
          <form
            action={async (fd) => {
              await renameMcpTokenAction(fd);
              setEditing(false);
            }}
            className="flex items-center gap-1.5"
          >
            <input type="hidden" name="id" value={id} />
            <input
              name="name"
              defaultValue={name}
              className="input h-8 w-64"
              maxLength={60}
              required
            />
            <button type="submit" className="btn btn-secondary btn-sm" aria-label="Save name">
              <Check size={14} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label="Cancel"
              onClick={() => setEditing(false)}
            >
              <X size={14} />
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-1.5">
            <span className="font-medium">{name}</span>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="text-text-2 hover:text-text"
              aria-label={`Rename ${name}`}
              title="Rename"
            >
              <Pencil size={13} />
            </button>
          </div>
        )}
        <div className="text-xs text-text-2">{meta}</div>
      </div>
      <form action={revokeMcpTokenAction}>
        <input type="hidden" name="id" value={id} />
        <button type="submit" className="btn btn-secondary btn-sm">
          Revoke
        </button>
      </form>
    </li>
  );
}
