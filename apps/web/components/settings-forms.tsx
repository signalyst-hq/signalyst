"use client";

import { Check, Copy } from "lucide-react";
import { useActionState, useState } from "react";
import {
  type FormState,
  inviteAction,
  renameWorkspaceAction,
  updateProjectAction,
} from "@/app/actions";

function Note({ state }: { state: FormState }) {
  if (state?.error)
    return (
      <p className="text-sm text-bad" role="alert">
        {state.error}
      </p>
    );
  if (state?.ok) return <p className="text-sm text-good">{state.ok}</p>;
  return null;
}

const CURRENCIES = ["USD", "EUR", "GBP", "INR", "CAD", "AUD", "SGD", "JPY"];

export function WorkspaceForm({ name, disabled }: { name: string; disabled: boolean }) {
  const [state, action, pending] = useActionState(renameWorkspaceAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="label">
        Workspace name
        <input name="name" className="input" defaultValue={name} disabled={disabled} required />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-secondary" disabled={pending || disabled}>
          Save
        </button>
        <Note state={state} />
      </div>
    </form>
  );
}

export function ProjectSettingsForm({
  project,
  disabled,
}: {
  project: { id: string; name: string; url: string | null; timezone: string; currency: string };
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState(updateProjectAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="projectId" value={project.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="label">
          Name
          <input
            name="name"
            className="input"
            defaultValue={project.name}
            disabled={disabled}
            required
          />
        </label>
        <label className="label">
          Website
          <input
            name="url"
            className="input"
            defaultValue={project.url ?? ""}
            disabled={disabled}
          />
        </label>
        <label className="label">
          Timezone
          <input
            name="timezone"
            className="input"
            defaultValue={project.timezone}
            disabled={disabled}
          />
          <span className="hint">Sets when the Monday brief goes out.</span>
        </label>
        <label className="label">
          Currency
          <select
            name="currency"
            className="input"
            defaultValue={project.currency}
            disabled={disabled}
          >
            {[...new Set([project.currency, ...CURRENCIES])].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-secondary" disabled={pending || disabled}>
          Save project
        </button>
        <Note state={state} />
      </div>
    </form>
  );
}

export function InviteForm() {
  const [state, action, pending] = useActionState(inviteAction, undefined);
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-wrap items-end gap-2">
        <label className="label min-w-56 flex-1">
          Email
          <input
            name="email"
            type="email"
            className="input"
            placeholder="teammate@company.com"
            required
          />
        </label>
        <label className="label w-32">
          Role
          <select name="role" className="input" defaultValue="member">
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          Create invite
        </button>
      </form>
      <Note state={state} />
      {state?.link && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted p-2">
          <code className="min-w-0 flex-1 truncate px-1 text-xs">{state.link}</code>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              navigator.clipboard.writeText(state.link ?? "");
              setCopied(true);
            }}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      )}
      {state?.link && (
        <p className="hint">Send this link to them. It works once and expires in 7 days.</p>
      )}
    </div>
  );
}
