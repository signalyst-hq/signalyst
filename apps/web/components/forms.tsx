"use client";

import type { ConnectorField } from "@signalyst/connectors";
import { RefreshCw } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  connectAction,
  createProjectAction,
  type FormState,
  skipSetupAction,
  updateConnectionAction,
} from "@/app/actions";
import { TEMPLATES } from "@/lib/stage-templates";

function ErrorNote({ state }: { state: FormState }) {
  if (!state?.error) return null;
  return (
    <p
      className="rounded-md border border-bad/20 bg-bad/5 px-3 py-2 text-xs leading-relaxed text-bad"
      role="alert"
    >
      {state.error}
    </p>
  );
}

const CURRENCIES = ["USD", "EUR", "GBP", "INR", "CAD", "AUD", "SGD", "JPY"];

const STAGES = TEMPLATES.map(({ id, label, blurb }) => ({ id, label, blurb }));

export function ProjectForm() {
  const [state, action, pending] = useActionState(createProjectAction, undefined);
  const [timezone, setTimezone] = useState("UTC");
  useEffect(() => setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);

  return (
    <form action={action} className="flex flex-col gap-5">
      <label className="label">
        Project name
        <input name="name" className="input" placeholder="Acme" required autoFocus />
      </label>
      <label className="label">
        Website <span className="hint">(optional)</span>
        <input name="url" className="input" placeholder="acme.com" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="label">
          Timezone
          <input
            name="timezone"
            className="input"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
          />
        </label>
        <label className="label">
          Currency
          <select name="currency" className="input" defaultValue="USD">
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Where is it now?</legend>
        {STAGES.map((t) => (
          <label
            key={t.id}
            className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 has-[:checked]:border-brand has-[:checked]:bg-brand/5"
          >
            <input
              type="radio"
              name="stage"
              value={t.id}
              defaultChecked={t.id === "launched"}
              className="mt-1"
            />
            <span>
              <span className="block text-sm font-medium">{t.label}</span>
              <span className="block text-xs text-text-2">{t.blurb}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <ErrorNote state={state} />
      {/* Continue comes first in the DOM so Enter submits it; row-reverse puts it on the right. */}
      <div className="mt-2 flex flex-row-reverse flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Creating…" : "Continue"}
        </button>
        <button type="submit" formAction={skipSetupAction} formNoValidate className="btn btn-ghost">
          Skip to dashboard
        </button>
      </div>
    </form>
  );
}

export function ConnectForm({
  source,
  projectId,
  fields,
}: {
  source: string;
  projectId: string;
  fields: ConnectorField[];
}) {
  const [state, action, pending] = useActionState(connectAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="projectId" value={projectId} />
      {fields
        .filter((f) => !f.editOnly)
        .map((f) => (
          <label key={f.key} className="label">
            <span>
              {f.label}
              {f.optional && <span className="hint"> (optional)</span>}
            </span>
            {f.type === "select" ? (
              <select
                name={f.key}
                className="input"
                defaultValue={state?.values?.[f.key] ?? f.defaultValue}
              >
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <FileTextarea
                name={f.key}
                placeholder={f.placeholder}
                defaultValue={state?.values?.[f.key] ?? f.defaultValue}
                required={!f.optional}
              />
            ) : (
              <input
                name={f.key}
                type={f.type}
                className={`input ${f.type === "password" ? "font-mono" : ""}`}
                placeholder={f.placeholder}
                defaultValue={state?.values?.[f.key] ?? f.defaultValue}
                autoComplete="off"
                required={!f.optional}
              />
            )}
            {f.help && <span className="hint">{f.help}</span>}
          </label>
        ))}
      <ErrorNote state={state} />
      <div className="mt-2 flex items-center justify-between gap-3 border-t border-border pt-5">
        <span className="hint">We test the key before saving it.</span>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Testing connection…" : "Test and connect"}
        </button>
      </div>
    </form>
  );
}

/** Submit button for the Sources "Sync" form; spins while the sync runs. */
export function SyncButton({ disabled }: { disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-secondary btn-sm" disabled={disabled || pending}>
      <RefreshCw size={13} className={pending ? "animate-spin" : undefined} />
      {pending ? "Syncing…" : "Sync"}
    </button>
  );
}

export interface EditField extends ConnectorField {
  /** Current value for plain fields; secrets are never sent to the page. */
  value?: string;
  /** Choices for fields with choicesFrom (synced values, busiest first). */
  choices?: string[];
  /** A secret field that already has a saved value. */
  saved?: boolean;
}

/** Edit a connected source. Secret fields left empty keep their saved value. */
export function EditSourceForm({
  connectionId,
  fields,
}: {
  connectionId: string;
  fields: EditField[];
}) {
  const [state, action, pending] = useActionState(updateConnectionAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="connectionId" value={connectionId} />
      {fields.map((f) => {
        const secret = f.type === "password" || f.type === "textarea";
        return (
          <label key={f.key} className="label">
            <span>
              {f.label}
              {f.optional && <span className="hint"> (optional)</span>}
            </span>
            {f.choices ? (
              <select name={f.key} className="input" defaultValue={f.value ?? ""}>
                <option value="">{f.autoLabel ?? "None"}</option>
                {f.value && !f.choices.includes(f.value) && (
                  <option value={f.value}>{f.value}</option>
                )}
                {f.choices.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            ) : f.type === "select" ? (
              <select name={f.key} className="input" defaultValue={f.value ?? f.defaultValue}>
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <FileTextarea
                name={f.key}
                placeholder={f.saved ? "Saved. Leave empty to keep it." : f.placeholder}
              />
            ) : (
              <input
                name={f.key}
                type={f.type}
                className={`input ${f.type === "password" ? "font-mono" : ""}`}
                placeholder={
                  secret && f.saved ? "•••••••• saved. Leave empty to keep it." : f.placeholder
                }
                defaultValue={secret ? undefined : f.value}
                autoComplete="off"
              />
            )}
            {f.help && <span className="hint">{f.help}</span>}
          </label>
        );
      })}
      <ErrorNote state={state} />
      <div className="mt-2 flex items-center justify-between gap-3 border-t border-border pt-5">
        <span className="hint">We test the connection, save, then sync again.</span>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Saving and syncing…" : "Save"}
        </button>
      </div>
    </form>
  );
}

/** A key textarea with a "Choose .json file" button that loads the file into it. */
export function FileTextarea({
  name,
  placeholder,
  defaultValue,
  required,
}: {
  name: string;
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [file, setFile] = useState<string | null>(null);
  return (
    <span className="flex flex-col gap-2">
      <span className="flex items-center gap-3">
        <span className="btn btn-secondary btn-sm relative cursor-pointer">
          Choose .json file
          <input
            type="file"
            accept=".json,application/json"
            className="absolute inset-0 cursor-pointer opacity-0"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setValue(await f.text());
              setFile(f.name);
            }}
          />
        </span>
        <span className="hint">{file ? `Loaded ${file}` : "or paste it below"}</span>
      </span>
      <textarea
        name={name}
        className="input min-h-32 font-mono text-xs leading-relaxed"
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        spellCheck={false}
        required={required}
      />
    </span>
  );
}
