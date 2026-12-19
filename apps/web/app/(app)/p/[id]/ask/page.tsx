import { AskView } from "@/components/ask-page";
import { projectOr404 } from "@/lib/server";

export default async function AskPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { id } = await params;
  const { q } = await searchParams;
  const project = await projectOr404(id);
  return (
    <AskView
      projectId={project.id}
      projectName={project.name}
      demo={project.demo}
      initialQuestion={q?.slice(0, 500)}
    />
  );
}
