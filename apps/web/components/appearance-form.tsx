"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useActionState, useState } from "react";
import { saveAppearanceAction } from "@/app/actions";

const SCHEMES = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "system", label: "System", icon: Monitor },
] as const;

export interface StyleOption {
  id: string;
  name: string;
  description: string;
  /** Neon, Cyberpunk and Terminal only come in dark. */
  darkOnly: boolean;
}

export interface AccentOption {
  id: string;
  name: string;
  color: readonly string[] | null;
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 border-b border-border py-7 md:grid-cols-3">
      <div>
        <h2 className="text-[15px] font-medium">{title}</h2>
        <p className="mt-1 text-sm text-text-2">{description}</p>
      </div>
      <div className="md:col-span-2">{children}</div>
    </section>
  );
}

export function AppearanceForm({
  look,
  styles,
  accents,
}: {
  look: { style: string; accent: string; scheme: string };
  styles: StyleOption[];
  accents: AccentOption[];
}) {
  const [state, action, pending] = useActionState(saveAppearanceAction, undefined);
  const [style, setStyle] = useState(look.style);
  const chosen = styles.find((s) => s.id === style);
  const darkOnly = Boolean(chosen?.darkOnly);

  return (
    <form action={action}>
      <Section
        title="Theme"
        description={
          darkOnly ? (
            <>
              <b className="text-text">{chosen?.name}</b> only comes in dark. Pick another style
              below for light mode.
            </>
          ) : (
            "Light, dark, or follow your system."
          )
        }
      >
        <fieldset
          disabled={darkOnly}
          className={`inline-flex rounded-lg border border-border bg-muted p-0.5 ${darkOnly ? "opacity-50" : ""}`}
        >
          <legend className="sr-only">Theme</legend>
          {SCHEMES.map((s) => (
            <label
              key={s.id}
              className="flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-text-2 has-[:checked]:bg-surface has-[:checked]:text-text has-[:checked]:shadow-sm"
            >
              <input
                type="radio"
                name="scheme"
                value={s.id}
                defaultChecked={look.scheme === s.id}
                className="sr-only"
              />
              <s.icon size={14} />
              {s.label}
            </label>
          ))}
        </fieldset>
        {/* A disabled fieldset sends nothing; keep the saved choice for when a light style is picked again. */}
        {darkOnly && <input type="hidden" name="scheme" value={look.scheme} />}
      </Section>
      <Section title="Accent colour" description="Used for buttons, links and charts.">
        <div className="flex flex-wrap gap-2">
          {accents.map((a) => (
            <label
              key={a.id}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
            >
              <input
                type="radio"
                name="accent"
                value={a.id}
                defaultChecked={look.accent === a.id}
                className="sr-only"
              />
              <span
                className="h-3.5 w-3.5 rounded-full border border-border"
                style={{
                  background: a.color
                    ? `linear-gradient(135deg, ${a.color[0]} 50%, ${a.color[1]} 50%)`
                    : "var(--text)",
                }}
              />
              {a.name}
            </label>
          ))}
        </div>
      </Section>
      <Section title="Style" description="How the whole app looks. Minimal is the default.">
        <div className="grid gap-2 sm:grid-cols-2">
          {styles.map((s) => (
            <label
              key={s.id}
              className="flex cursor-pointer gap-3 rounded-lg border border-border p-3 hover:bg-muted has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
            >
              <input
                type="radio"
                name="style"
                value={s.id}
                defaultChecked={look.style === s.id}
                onChange={() => setStyle(s.id)}
                className="mt-0.5 accent-[var(--brand)]"
              />
              <span>
                <span className="flex items-center gap-2 text-sm font-medium">
                  {s.name}
                  {s.darkOnly && (
                    <span className="rounded-full bg-muted px-1.5 text-[11px] font-medium text-text-2">
                      Dark only
                    </span>
                  )}
                </span>
                <span className="block text-sm text-text-2">{s.description}</span>
              </span>
            </label>
          ))}
        </div>
      </Section>
      <div className="flex items-center justify-end gap-3 pt-6">
        {state?.ok && !pending && (
          <span className="text-sm text-good" role="status">
            {state.ok}
          </span>
        )}
        {state?.error && (
          <span className="text-sm text-bad" role="alert">
            {state.error}
          </span>
        )}
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
