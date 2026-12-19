import "server-only";
import { period } from "./data";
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
  const query = new URLSearchParams();
  if (sp.range) query.set("range", sp.range);
  if (sp.compare) query.set("compare", sp.compare);
  return { project, range, p, compare, compareLabel, sp, query };
}
