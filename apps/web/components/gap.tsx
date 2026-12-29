import { listCompetitors } from "@signalyst/db";
import type { GapRow } from "@signalyst/shared";
import { ArrowDown, ArrowUp, ExternalLink, Minus } from "lucide-react";
import Link from "next/link";
import { Favicon } from "@/components/bits";
import { GapActionsButton } from "@/components/gap-forms";
import { Chip, type Tone } from "@/components/viz";
import { ago, shortDate } from "@/lib/format";
import { gapActions, gapRows, movedAhead } from "@/lib/gap";
import { db } from "@/lib/server";

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

const VERDICT: Record<GapRow["verdict"], { label: string; tone: Tone }> = {
  ahead: { label: "We're ahead", tone: "good" },
  behind: { label: "They're ahead", tone: "bad" },
  even: { label: "Even", tone: "neutral" },
  unknown: { label: "Not enough data", tone: "neutral" },
};
const LEVEL: Record<string, Tone> = { high: "good", medium: "brand", low: "neutral" };
const D: Record<string, { label: string; tone: Tone }> = {
  act: { label: "Act this week", tone: "bad" },
  watch: { label: "Watch", tone: "warn" },
  ignore: { label: "Ignore", tone: "neutral" },
};

/** Competitors → Gap: us vs one competitor, dimension by dimension. */
export async function GapTab({ p, cid }: { p: P; cid?: string }) {
  const rivals = await listCompetitors(db(), p.id);
  const rival = rivals.find((r) => r.id === cid) ?? rivals[0];
  if (!rival) return null;
  const [rows, moves, actions] = await Promise.all([
    gapRows(p, rival.id),
    movedAhead(p, rival.id),
    gapActions(p, rival.id),
  ]);
  const ahead = rows.filter((r) => r.verdict === "ahead").length;
  const behind = rows.filter((r) => r.verdict === "behind").length;
  const base = `/p/${p.id}/competitors?tab=gap`;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-1.5">
        {rivals.map((r) => (
          <Link
            key={r.id}
            href={`${base}&c=${r.id}`}
            scroll={false}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${r.id === rival.id ? "border-brand bg-brand/10 font-medium" : "border-border text-text-2 hover:text-text"}`}
          >
            <Favicon domain={r.domain} size={14} /> {r.name}
          </Link>
        ))}
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold">
            {p.name} vs {rival.name}
          </h2>
          <span className="text-xs text-text-2">
            Ahead on {ahead}, behind on {behind} of {rows.length}. Trend compares with 30 days ago.
          </span>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-text-2">
              <th className="px-5 py-2 font-medium">Dimension</th>
              <th className="px-3 py-2 text-right font-medium">{p.name}</th>
              <th className="px-3 py-2 text-right font-medium">{rival.name}</th>
              <th className="px-3 py-2 font-medium">Who's ahead</th>
              <th className="px-3 py-2 text-right font-medium">Gap</th>
              <th className="px-5 py-2 font-medium">Trend</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border align-top">
                <td className="px-5 py-2.5">
                  {r.label}
                  {r.note && <div className="text-xs text-text-2">{r.note}</div>}
                </td>
                <td className="num px-3 py-2.5 text-right">{r.you}</td>
                <td className="num px-3 py-2.5 text-right">{r.them}</td>
                <td className="px-3 py-2.5">
                  <Chip tone={VERDICT[r.verdict].tone}>{VERDICT[r.verdict].label}</Chip>
                </td>
                <td className="num px-3 py-2.5 text-right text-text-2">{r.gap}</td>
                <td className="px-5 py-2.5 text-xs">
                  {r.trend === "widening" ? (
                    <span
                      className={`inline-flex items-center gap-1 ${r.verdict === "behind" ? "text-bad" : "text-good"}`}
                    >
                      {r.verdict === "behind" ? <ArrowDown size={12} /> : <ArrowUp size={12} />}{" "}
                      widening
                    </span>
                  ) : r.trend === "closing" ? (
                    <span
                      className={`inline-flex items-center gap-1 ${r.verdict === "behind" ? "text-good" : "text-bad"}`}
                    >
                      {r.verdict === "behind" ? <ArrowUp size={12} /> : <ArrowDown size={12} />}{" "}
                      closing
                    </span>
                  ) : r.trend === "steady" ? (
                    <span className="inline-flex items-center gap-1 text-text-2">
                      <Minus size={12} /> steady
                    </span>
                  ) : (
                    <span className="text-text-2">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">What to do next</h2>
            <GapActionsButton projectId={p.id} competitorId={rival.id} again={!!actions} />
          </div>
          {actions ? (
            <>
              <ol className="mt-3 flex list-decimal flex-col gap-3 pl-5 text-sm">
                {actions.items.map((a) => (
                  <li key={a.title}>
                    <div className="font-medium">{a.title}</div>
                    <div className="text-text-2">{a.why}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Chip tone={D[a.d]?.tone ?? "neutral"}>{D[a.d]?.label}</Chip>
                      <Chip tone={LEVEL[a.impact] ?? "neutral"}>Impact: {a.impact}</Chip>
                      <Chip tone="neutral">Effort: {a.effort}</Chip>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-xs text-text-2">
                Made {ago(actions.at)} from this scorecard.
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-text-2">
              One AI call turns this scorecard, their latest moves and the lists that name them into
              five concrete next steps.
            </p>
          )}
        </section>
        <section className="card p-5">
          <h2 className="text-sm font-semibold">Where they moved ahead this week</h2>
          {moves.length ? (
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {moves.slice(0, 10).map((m) => (
                <li key={m.id}>
                  <span className="text-xs text-text-2">{shortDate(m.occurredAt)}</span>{" "}
                  {m.url ? (
                    <a href={m.url} target="_blank" rel="noreferrer" className="hover:underline">
                      {m.title} <ExternalLink size={11} className="inline text-text-2" />
                    </a>
                  ) : (
                    m.title
                  )}
                  {m.label && (
                    <div className="text-xs text-text-2">
                      {m.label.why}
                      {m.label.move ? ` Move: ${m.label.move}` : ""}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-text-2">
              Nothing new this week. Page watch and competitor pulls add changes here.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
