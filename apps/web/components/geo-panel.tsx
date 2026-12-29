import { breakdownTotals } from "@signalyst/db";
import { addDays, aiReferrer, shareOfVoice, todayIso } from "@signalyst/shared";
import { ExternalLink } from "lucide-react";
import { runGeoAction } from "@/app/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { GeoPromptsForm } from "@/components/geo-forms";
import { LockedInline } from "@/components/locked-inline";
import { ago, shortDate } from "@/lib/format";
import { allEngines, brandsFor, citedWithoutYou, geoPrompts, geoRuns, geoState } from "@/lib/geo";
import { lockedFeature } from "@/lib/plugins";
import { db } from "@/lib/server";

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

/** Discovery → AI answers. */
export async function GeoPanel({ p }: { p: P }) {
  const [{ prompts, suggested }, runs, state, brands] = await Promise.all([
    geoPrompts(p),
    geoRuns(p),
    geoState(p),
    brandsFor(p),
  ]);
  const from = addDays(todayIso(), -27);
  const [ga4Src, cfRef] = await Promise.all([
    breakdownTotals(db(), {
      projectId: p.id,
      source: "ga4",
      metric: "traffic.visits",
      dimensionType: "source",
      from,
      to: todayIso(),
      limit: 200,
    }),
    breakdownTotals(db(), {
      projectId: p.id,
      source: "cloudflare",
      metric: "traffic.visits",
      dimensionType: "referrer",
      from,
      to: todayIso(),
      limit: 200,
    }),
  ]);
  const refs = new Map<string, number>();
  for (const r of [...ga4Src, ...cfRef]) {
    const ai = aiReferrer(r.label);
    if (ai) refs.set(ai, (refs.get(ai) ?? 0) + r.value);
  }
  const on = state?.status === "running";
  const engines = allEngines();
  const ready = engines.filter((e) => e.ready());
  const moreLocked = lockedFeature("ai-engines");
  const last = runs.at(-1);
  const names = brands.map((b) => b.name);
  const sovNow = last
    ? shareOfVoice(
        last.answers.filter((a) => !a.error).map((a) => a.named),
        names,
      )
    : null;
  const history = runs.slice(-6).map((r) => ({
    at: r.at,
    sov: shareOfVoice(
      r.answers.filter((a) => !a.error).map((a) => a.named),
      names,
    ),
  }));
  const top = sovNow
    ? [...names].sort((a, b) => (sovNow[b] ?? 0) - (sovNow[a] ?? 0)).slice(0, 6)
    : [];
  if (!top.includes(p.name) && sovNow) top.unshift(p.name);
  const cited = citedWithoutYou(last, p.name).slice(0, 12);
  const calls = Math.min(prompts.length * ready.length, 60);

  return (
    <div className="flex flex-col gap-5">
      {on && <AutoRefresh every={6000} />}
      <section className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="text-sm">
          <div className="font-medium">Asking {ready.map((e) => e.name).join(", ")}</div>
          <div className="text-xs text-text-2">
            {engines
              .filter((e) => !e.ready())
              .map((e) => `${e.name}: set ${e.keyName ?? "its key"}`)
              .join(" · ")}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-text-2">
            {on ? "Asking now…" : last ? `Last run ${ago(last.at)}` : "Not run yet"}
          </span>
          <form action={runGeoAction}>
            <input type="hidden" name="projectId" value={p.id} />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={on}
              title="Each question to each assistant is one AI call with web search"
            >
              Run now ({calls} AI call{calls === 1 ? "" : "s"})
            </button>
          </form>
        </div>
      </section>

      {moreLocked && (
        <LockedInline
          feature={moreLocked}
          text="Perplexity, ChatGPT, Gemini and Google AI Overviews are in Signalyst Enterprise. Your connected AI stays free."
        />
      )}

      {sovNow && (
        <section className="card p-5">
          <h2 className="text-sm font-semibold">Share of voice</h2>
          <p className="text-xs text-text-2">
            How often each brand is named across the last run's answers.
          </p>
          <ul className="mt-3 flex flex-col gap-1.5">
            {top.map((b) => (
              <li key={b} className="flex items-center gap-3 text-sm">
                <span className={`w-32 shrink-0 truncate ${b === p.name ? "font-semibold" : ""}`}>
                  {b}
                </span>
                <span className="h-2 flex-1 overflow-hidden rounded bg-muted">
                  <span
                    className={`block h-2 rounded ${b === p.name ? "bg-brand" : "bg-text-2/40"}`}
                    style={{ width: `${sovNow[b] ?? 0}%` }}
                  />
                </span>
                <span className="num w-10 text-right">{sovNow[b] ?? 0}%</span>
              </li>
            ))}
          </ul>
          {history.length > 1 && (
            <table className="mt-4 w-full text-xs">
              <thead>
                <tr className="text-left text-text-2">
                  <th className="py-1 font-medium">Run</th>
                  {top.map((b) => (
                    <th key={b} className="py-1 text-right font-medium">
                      {b}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.at} className="border-t border-border">
                    <td className="py-1">{shortDate(h.at.slice(0, 10))}</td>
                    {top.map((b) => (
                      <td key={b} className="num py-1 text-right">
                        {h.sov[b] ?? 0}%
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {last && (
        <section className="card overflow-hidden">
          <h2 className="border-b border-border px-5 py-3 text-sm font-semibold">
            Answers, last run
          </h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-2">
                <th className="px-5 py-2 font-medium">Question</th>
                <th className="px-3 py-2 font-medium">Assistant</th>
                <th className="px-3 py-2 font-medium">{p.name}</th>
                <th className="px-5 py-2 font-medium">Named</th>
              </tr>
            </thead>
            <tbody>
              {last.answers.map((a) => (
                <tr key={a.prompt + a.engine} className="border-t border-border align-top">
                  <td className="px-5 py-2">{a.prompt}</td>
                  <td className="px-3 py-2 text-text-2">{a.engine}</td>
                  <td className="px-3 py-2">
                    {a.error ? (
                      <span className="text-xs text-bad">{a.error}</span>
                    ) : a.you ? (
                      <span className={a.you.sentiment === "negative" ? "text-bad" : "text-good"}>
                        #{a.you.position} · {a.you.sentiment}
                      </span>
                    ) : (
                      <span className="text-text-2">not named</span>
                    )}
                  </td>
                  <td className="px-5 py-2 text-text-2">
                    {a.named.map((n) => `${n.position}. ${n.name}`).join(", ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-sm font-semibold">Pages AI cites for competitors but not you</h2>
          {cited.length ? (
            <ul className="mt-2 flex flex-col gap-2 text-sm">
              {cited.map((c) => (
                <li key={c.url}>
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex max-w-full items-center gap-1 truncate hover:underline"
                  >
                    {c.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 70)}{" "}
                    <ExternalLink size={11} className="shrink-0 text-text-2" />
                  </a>
                  <div className="text-xs text-text-2">
                    Names {c.competitors.join(", ")} · for {c.prompts.length} question
                    {c.prompts.length === 1 ? "" : "s"}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-text-2">
              {last ? "None in the last run." : "Run the questions to see them."} They also appear
              in Opportunities → Backlinks.
            </p>
          )}
        </section>
        <section className="card p-5">
          <h2 className="text-sm font-semibold">Visits from AI assistants (28 days)</h2>
          {refs.size ? (
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {[...refs]
                .sort((a, b) => b[1] - a[1])
                .map(([name, v]) => (
                  <li key={name} className="flex justify-between">
                    <span>{name}</span>
                    <span className="num">{v}</span>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-text-2">
              None recorded. Counted from GA4 session sources and Cloudflare referrers (chatgpt.com,
              perplexity.ai, gemini, copilot, claude.ai).
            </p>
          )}
        </section>
      </div>

      <section className="card p-5">
        <h2 className="mb-2 text-sm font-semibold">Questions buyers ask AI</h2>
        <GeoPromptsForm projectId={p.id} prompts={prompts} suggested={suggested} />
      </section>
    </div>
  );
}
