import { Ban, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { ActionRow, GroupedActions, SOURCES } from "@/components/action-list";
import { Meter } from "@/components/bits";
import { PageHeader } from "@/components/ui";
import { type ActionSource, inSources, projectActions } from "@/lib/actions";
import { projectOr404 } from "@/lib/server";

const STATUS = [
  { id: "open", label: "To do" },
  { id: "done", label: "Done" },
  { id: "ignored", label: "Ignored" },
] as const;

export default async function ActionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ src?: string; status?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const project = await projectOr404(id);
  const all = project.demo ? [] : await projectActions(project.id);
  const src = SOURCES.find((s) => s.id === sp.src)?.id;
  const status = STATUS.find((s) => s.id === sp.status)?.id ?? "open";
  const has = (a: (typeof all)[number], s?: ActionSource) => inSources(a, s ? [s] : undefined);
  const inSrc = all.filter((a) => has(a, src));
  const shown = inSrc.filter((a) => a.status === status);
  const live = all.filter((a) => a.status !== "ignored");
  const done = live.filter((a) => a.status === "done").length;
  const base = `/p/${project.id}/actions`;
  const q = (o: { src?: string; status?: string }) => {
    const u = new URLSearchParams();
    const s1 = "src" in o ? o.src : src;
    const s2 = "status" in o ? o.status : status;
    if (s1) u.set("src", s1);
    if (s2 && s2 !== "open") u.set("status", s2);
    const qs = u.toString();
    return qs ? `${base}?${qs}` : base;
  };
  const count = (s?: ActionSource) => all.filter((a) => a.status === "open" && has(a, s)).length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="To-do list"
        description="Everything Signalyst suggests, from every page, in one list. The same job suggested on two pages shows once, and ticking it anywhere ticks it everywhere."
      />

      <section className="card flex flex-wrap items-center gap-5 px-5 py-4">
        <div className="min-w-[220px] flex-1">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium">
              {done} of {live.length} done
            </span>
            <span className="text-xs text-text-2">{all.length - live.length} ignored</span>
          </div>
          <div className="mt-2">
            <Meter value={done} max={live.length} tone="good" />
          </div>
        </div>
        <div className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
          {STATUS.map((s) => (
            <Link
              key={s.id}
              href={q({ status: s.id })}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1 ${
                status === s.id ? "bg-surface font-medium shadow-sm" : "text-text-2 hover:text-text"
              }`}
            >
              {s.id === "done" && <CheckCircle2 size={13} />}
              {s.id === "ignored" && <Ban size={12} />}
              {s.label}
            </Link>
          ))}
        </div>
      </section>

      <nav className="flex flex-wrap gap-2">
        <Link
          href={q({ src: undefined })}
          className={`rounded-full border px-3 py-1 text-sm ${!src ? "border-brand bg-brand/10 font-medium text-brand" : "border-border text-text-2 hover:text-text"}`}
        >
          All <span className="ml-1 opacity-70">{count()}</span>
        </Link>
        {SOURCES.map(({ id: s, label, icon: Icon }) => (
          <Link
            key={s}
            href={q({ src: s })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${src === s ? "border-brand bg-brand/10 font-medium text-brand" : "border-border text-text-2 hover:text-text"}`}
          >
            <Icon size={13} /> {label} <span className="opacity-70">{count(s)}</span>
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <p className="card px-5 py-10 text-center text-sm text-text-2">
          {project.demo
            ? "Actions are written from a real project's data. Open a real project to see yours."
            : status === "open"
              ? all.length
                ? "Nothing left here. Nice."
                : "No actions yet. They appear as Signalyst scans your site, reads your numbers and checks your competitors."
              : `Nothing ${status} yet.`}
        </p>
      ) : status === "open" ? (
        <GroupedActions items={shown} projectId={project.id} />
      ) : (
        <section className="card overflow-hidden">
          <ul className="divide-y divide-border">
            {shown.map((a) => (
              <ActionRow key={a.k} a={a} projectId={project.id} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
