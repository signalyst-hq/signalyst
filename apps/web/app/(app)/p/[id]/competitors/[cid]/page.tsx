import { listCompetitors } from "@signalyst/db";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RivalProfilePage } from "@/components/rivals";
import { PROFILE_TABS, ProfileHero, ProfileSample } from "@/components/sections/competitors";
import { pickTab, Tabs } from "@/components/tabs";
import { sample } from "@/lib/sample";
import { competitorSample } from "@/lib/sample-competitors";
import { db, projectOr404 } from "@/lib/server";

export default async function CompetitorProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; cid: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id, cid } = await params;
  const sp = await searchParams;
  const project = await projectOr404(id);
  const rival = (await listCompetitors(db(), project.id)).find((r) => r.id === cid);
  if (!rival) notFound();
  const base = `/p/${project.id}/competitors`;
  const crumb = (
    <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1 text-sm text-text-2">
      <Link href={`${base}?tab=competitors`} className="hover:text-text">
        Competitors
      </Link>
      <ChevronRight size={14} />
      <span className="font-medium text-text">{rival.name}</span>
    </nav>
  );

  const s = project.demo ? sample() : null;
  const c = s ? competitorSample(s) : null;
  const profile = c?.profiles.find((p) => p.name === rival.name);
  if (s && c && profile) {
    const tab = pickTab(PROFILE_TABS, sp.tab);
    return (
      <>
        {crumb}
        <ProfileHero p={profile} projectId={project.id} />
        <div className="mt-4">
          <Tabs
            base={`${base}/${rival.id}`}
            active={tab}
            tabs={PROFILE_TABS.map((t) => ({
              ...t,
              badge: t.id === "changes" ? String(profile.events.length) : undefined,
            }))}
          />
        </div>
        <ProfileSample p={profile} s={s} c={c} tab={tab} />
      </>
    );
  }

  return (
    <>
      {crumb}
      <RivalProfilePage p={project} rival={rival} />
    </>
  );
}
