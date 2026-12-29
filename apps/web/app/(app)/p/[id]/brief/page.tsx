import { redirect } from "next/navigation";

/** The weekly brief now lives on Overview → Weekly brief. */
export default async function BriefPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ b?: string }>;
}) {
  const { id } = await params;
  const { b } = await searchParams;
  redirect(`/p/${id}?tab=brief${b ? `&b=${b}` : ""}`);
}
