import { existsSync, readFileSync, statSync } from "node:fs";
import { listCompetitors } from "@signalyst/db";
import { currentUser } from "@/lib/auth";
import { db, projectsList } from "@/lib/server";
import { shotFile } from "@/lib/web-checks";

/** The picture of a project's homepage taken by the site scan's Chrome. */
export async function GET(_: Request, { params }: { params: Promise<{ pid: string }> }) {
  if (!(await currentUser())) return new Response("Sign in", { status: 401 });
  const { pid } = await params;
  const projects = await projectsList();
  // c-{competitorId}: a competitor's homepage, visible to anyone who can see its project.
  const owned = pid.startsWith("c-")
    ? (await Promise.all(projects.map((p) => listCompetitors(db(), p.id)))).some((rows) =>
        rows.some((r) => r.id === pid.slice(2)),
      )
    : projects.some((p) => p.id === pid);
  if (!owned) return new Response("Not found", { status: 404 });
  const file = shotFile(pid);
  if (!existsSync(file)) return new Response("No picture yet", { status: 404 });
  return new Response(readFileSync(file), {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "private, max-age=300",
      etag: String(statSync(file).mtimeMs),
    },
  });
}
