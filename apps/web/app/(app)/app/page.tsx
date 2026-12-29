import { redirect } from "next/navigation";
import { aiStatus } from "@/lib/ai/engine";
import { requireUser } from "@/lib/auth";
import { currentProject } from "@/lib/server";

export default async function AppHome() {
  const project = await currentProject();
  // Land on the page that's useful from day one.
  if (project) redirect(`/p/${project.id}/opportunities`);
  // First visit: pick an AI before the first project, so the site scan can use it.
  const user = await requireUser();
  redirect((await aiStatus(user.workspaceId)).ready ? "/setup" : "/setup/ai");
}
