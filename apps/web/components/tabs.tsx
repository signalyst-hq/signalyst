import Link from "next/link";

export interface TabDef {
  /** Link somewhere else instead of ?tab= (tabs that are separate pages). */
  href?: string;
  id: string;
  label: string;
  /** Small count or "new" next to the label. */
  badge?: string;
}

/** Tabs as links (?tab=…), so every tab has its own URL and the back button works. */
export function Tabs({
  base,
  tabs,
  active,
  query,
}: {
  base: string;
  tabs: TabDef[];
  active: string;
  /** Other search params to keep, e.g. range. */
  query?: URLSearchParams;
}) {
  return (
    <div role="tablist" className="-mt-1 mb-5 flex gap-6 overflow-x-auto border-b border-border">
      {tabs.map((t, i) => {
        const on = t.id === active;
        const q = new URLSearchParams(query);
        if (i === 0) q.delete("tab");
        else q.set("tab", t.id);
        const qs = q.toString();
        return (
          <Link
            key={t.id}
            role="tab"
            aria-selected={on}
            href={t.href ?? `${base}${qs ? `?${qs}` : ""}`}
            scroll={false}
            className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-0.5 py-2.5 text-sm ${
              on
                ? "border-brand font-semibold text-text"
                : "border-transparent font-medium text-text-2 hover:text-text"
            }`}
          >
            {t.label}
            {t.badge && (
              <span
                className={`rounded-full px-1.5 text-[11px] font-semibold ${on ? "bg-brand-soft text-brand" : "bg-muted text-text-2"}`}
              >
                {t.badge}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

export function pickTab<T extends string>(tabs: readonly { id: T }[], value?: string): T {
  const found = tabs.find((t) => t.id === value) ?? tabs[0];
  if (!found) throw new Error("No tabs");
  return found.id;
}
