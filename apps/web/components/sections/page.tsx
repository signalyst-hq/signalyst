import { FlaskConical } from "lucide-react";
import Link from "next/link";
import { openSampleAction } from "@/app/actions";
import { pickTab, Tabs } from "@/components/tabs";
import { SOURCE_NAMES, SourceIcon } from "@/components/ui";
import { Lead } from "@/components/viz";
import { type Sample, sample } from "@/lib/sample";
import { SECTION_BY_KEY, type SectionKey } from "@/lib/sections";
import { projectOr404, projectsList } from "@/lib/server";

/** Connectors that exist today; the rest are listed as coming. */
const CONNECTABLE = new Set(Object.keys(SOURCE_NAMES));

async function SectionEmpty({ projectId, section }: { projectId: string; section: SectionKey }) {
  const def = SECTION_BY_KEY[section];
  const sampleProject = (await projectsList()).find((p) => p.demo);
  const ready = def.needs.filter((s) => CONNECTABLE.has(s));
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      {ready.length > 0 && (
        <div className="mb-4 flex gap-1.5">
          {ready.map((s) => (
            <SourceIcon key={s} source={s} />
          ))}
        </div>
      )}
      <h2 className="text-lg font-semibold">{def.connectTitle}</h2>
      <p className="mt-1 mb-6 max-w-md text-sm text-text-2">{def.connectBody}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {ready.map((s) => (
          <Link key={s} href={`/p/${projectId}/connect/${s}`} className="btn btn-secondary">
            Connect {SOURCE_NAMES[s]}
          </Link>
        ))}
        {sampleProject ? (
          <Link href={`/p/${sampleProject.id}/${section}`} className="btn btn-ghost">
            <FlaskConical size={15} /> See it with sample data
          </Link>
        ) : (
          <form action={openSampleAction}>
            <button type="submit" className="btn btn-ghost">
              <FlaskConical size={15} /> See it with sample data
            </button>
          </form>
        )}
      </div>
      <p className="mt-4 text-xs text-text-2">
        None of these is connected to this project yet, so there's nothing to sync.{" "}
        <Link href={`/p/${projectId}/sources`} className="font-medium text-brand hover:underline">
          Open Sources
        </Link>
      </p>
    </div>
  );
}

/**
 * A section page: title, purpose and tabs, then the sample story for the sample
 * project, or what to connect for a real one.
 */
export async function SectionPage({
  params,
  searchParams,
  section,
  Sample: SampleView,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ tab?: string }>;
  section: SectionKey;
  Sample: (props: { s: Sample; projectId: string; tab?: string }) => React.ReactNode;
}) {
  const { id } = await params;
  const sp = (await searchParams) ?? {};
  const project = await projectOr404(id);
  const def = SECTION_BY_KEY[section];
  const tab = pickTab(def.tabs, sp.tab);
  return (
    <>
      <header className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight">{def.label}</h1>
      </header>
      <Lead>{def.purpose}</Lead>
      {project.demo ? (
        <>
          <Tabs
            base={`/p/${project.id}/${section}`}
            active={tab}
            tabs={def.tabs.map((t) => ({ id: t.id, label: t.label, badge: t.sampleBadge }))}
          />
          <SampleView s={sample()} projectId={project.id} tab={tab} />
        </>
      ) : (
        <SectionEmpty projectId={project.id} section={section} />
      )}
    </>
  );
}
