import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { projectPage } from "@/lib/plugins";
import { projectOr404 } from "@/lib/server";

/** Pages added by plugins: /p/<project>/x/<slug>/… (see docs/PLUGINS.md). */
export default async function PluginPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; slug: string[] }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id, slug } = await params;
  const [user, project] = await Promise.all([requireUser(), projectOr404(id)]);
  const [name, ...rest] = slug;
  // These now live as tabs elsewhere.
  if (name === "kpi-report") redirect(`/p/${id}?tab=kpi`);
  if (name === "battlecards") redirect(`/p/${id}/competitors?tab=battlecards`);
  const page = name ? projectPage(name, user.workspaceId) : undefined;
  if (!page) notFound();
  return page.render({
    project,
    user,
    rest,
    searchParams: await searchParams,
  }) as React.ReactNode;
}
