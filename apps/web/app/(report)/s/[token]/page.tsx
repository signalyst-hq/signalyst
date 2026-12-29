import { notFound } from "next/navigation";
import { publicPages } from "@/lib/plugins";

export const metadata = { robots: { index: false } };

/**
 * Public pages at /s/<token>, provided by plugins (Enterprise: read-only
 * dashboard links). The first plugin that recognises the token renders it.
 */
export default async function PublicPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  for (const p of publicPages()) {
    const out = await p.render(token, sp);
    if (out) return out as React.ReactNode;
  }
  notFound();
}
