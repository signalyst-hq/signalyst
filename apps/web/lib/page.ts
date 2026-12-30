import "server-only";
import { period } from "./data";
import { parsePlatform } from "./platform";
import { compareOn, parseRange } from "./range";
import { projectOr404 } from "./server";

export type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    range?: string;
    compare?: string;
    m?: string;
    tab?: string;
    view?: string;
    display?: string;
    platform?: string;
    /** Read the selected metric from this tool instead of the usual one. */
    src?: string;
  }>;
};

/** Everything a project data page needs from its URL. */
export async function projectPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const sp = await searchParams;
  const project = await projectOr404(id);
  const range = parseRange(sp.range);
  const p = period(range.id);
  const compare = compareOn(sp.compare);
  const compareLabel = `previous ${range.label.replace("Last ", "")}`;
  const { cookies } = await import("next/headers");
  const platform = parsePlatform(sp.platform ?? (await cookies()).get("signalyst_platform")?.value);
  const query = new URLSearchParams();
  if (sp.range) query.set("range", sp.range);
  if (sp.compare) query.set("compare", sp.compare);
  if (platform) query.set("platform", platform);
  return { project, range, p, compare, compareLabel, sp, query, platform };
}
