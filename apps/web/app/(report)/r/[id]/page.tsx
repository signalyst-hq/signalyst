import { ExternalLink, Loader2 } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { Favicon } from "@/components/bits";
import { CopyText } from "@/components/copy-text";
import { getReport, reportCta } from "@/lib/report";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const r = await getReport((await params).id);
  if (!r) return { title: "Report not found · Signalyst" };
  const title = `${r.product?.name ?? r.domain} vs ${
    r.competitors
      ?.map((c) => c.name)
      .slice(0, 3)
      .join(", ") || "competitors"
  } · Signalyst report`;
  const description =
    r.product?.summary ?? `Competitors, pricing and recent launches for ${r.domain}.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "article" },
    twitter: { card: "summary", title, description },
    robots: { index: false },
  };
}

export default async function SharedReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getReport(id);
  if (!r) notFound();
  const cta = reportCta();
  const h = await headers();
  const link = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? ""}/r/${r.id}`;

  if (r.status === "running")
    return (
      <section className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
        <AutoRefresh every={5000} />
        <Loader2 size={28} className="animate-spin text-brand" />
        <h1 className="text-lg font-semibold">Building the report for {r.domain}</h1>
        <p className="text-sm text-text-2">
          Reading the site and searching the web for competitors. This page updates by itself in 2
          to 4 minutes; you can keep it open or come back to this link.
        </p>
      </section>
    );

  if (r.status === "error")
    return (
      <section className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
        <h1 className="text-lg font-semibold">This report didn't finish</h1>
        <p className="text-sm text-text-2">{r.error}</p>
        <Link href={`/report?url=${encodeURIComponent(r.domain)}`} className="btn btn-primary">
          Try again
        </Link>
      </section>
    );

  const v = r.visibility;
  return (
    <article className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Favicon domain={r.domain} size={32} />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {r.product?.name ?? r.domain}: competitor report
            </h1>
            <p className="text-sm text-text-2">
              {r.product?.summary} · {new Date(r.finishedAt ?? r.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>
        <CopyText text={link} label="Copy share link" />
      </header>

      <section className="card">
        <h2 className="border-b border-border px-5 py-3 text-sm font-semibold">
          Who you're up against
        </h2>
        <ul className="divide-y divide-border">
          {(r.competitors ?? []).map((c) => (
            <li key={c.domain} className="flex gap-3 px-5 py-4">
              <Favicon domain={c.domain} size={20} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-2">
                  <a
                    href={`https://${c.domain}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium hover:underline"
                  >
                    {c.name}
                  </a>
                  <span className="text-xs text-text-2">{c.domain}</span>
                  {c.pricing && (
                    <span className="rounded-full border border-border px-2 py-0.5 text-xs">
                      {c.pricing}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-text-2">{c.offers}</p>
                {c.recent.length > 0 && (
                  <ul className="mt-2 flex flex-col gap-1 text-sm">
                    {c.recent.map((e) => (
                      <li key={e.title} className="flex flex-wrap items-baseline gap-1.5">
                        <span className="text-xs text-text-2">{e.date ?? "Recently"}</span>
                        {e.url ? (
                          <a
                            href={e.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 hover:underline"
                          >
                            {e.title} <ExternalLink size={11} className="text-text-2" />
                          </a>
                        ) : (
                          <span>{e.title}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {v && (
        <section className="card grid gap-5 p-5 md:grid-cols-2">
          <div>
            <h2 className="text-sm font-semibold">Search and AI visibility</h2>
            <p className="mt-2 text-sm">
              Site health score <span className="num font-semibold">{v.score}</span>/100 · llms.txt{" "}
              {v.llmsTxt ? "found" : "missing"}
              {v.aiBotsBlocked.length > 0 && ` · blocks ${v.aiBotsBlocked.join(", ")}`}
            </p>
            {v.issues.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-sm text-text-2">
                {v.issues.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h2 className="text-sm font-semibold">What AI assistants name</h2>
            <ul className="mt-2 flex flex-col gap-2 text-sm">
              {v.aiAnswers.map((a) => (
                <li key={a.question}>
                  <span className="text-text-2">"{a.question}"</span>
                  <br />
                  {a.named.join(", ") || "Nothing specific"}{" "}
                  <span className={a.mentionsYou ? "text-good" : "text-bad"}>
                    · {a.mentionsYou ? "you're named" : "you're not named"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {(r.opportunities ?? []).length > 0 && (
        <section className="card p-5">
          <h2 className="text-sm font-semibold">Three things to do this month</h2>
          <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-sm">
            {(r.opportunities ?? []).map((o) => (
              <li key={o.title}>
                <span className="font-medium">{o.title}.</span>{" "}
                <span className="text-text-2">{o.why}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="card flex flex-wrap items-center justify-between gap-3 border-brand/40 p-5">
        <div>
          <h2 className="font-semibold">{cta.text}</h2>
          <p className="text-sm text-text-2">
            Price changes, launches, hiring and search moves, in one weekly brief.
          </p>
        </div>
        <a href={cta.url} className="btn btn-primary">
          Get started
        </a>
      </section>
      <p className="text-center text-xs text-text-2">
        Found by an AI web search on {new Date(r.finishedAt ?? r.createdAt).toLocaleDateString()}.
        Check the links before you rely on a detail.{" "}
        <Link href="/report" className="text-brand hover:underline">
          Make your own
        </Link>
      </p>
    </article>
  );
}
