import { redirect } from "next/navigation";

/** Old page, now part of a section. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/p/${id}/discovery?tab=visitors`);
}
