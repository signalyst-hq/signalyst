"use client";

import { ArrowUp, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { RichText } from "@/components/rich-text";

export interface Turn {
  role: "user" | "ai";
  text: string;
  sources?: string[];
  /** While streaming: what the AI is doing ("Searching the web…"). */
  status?: string;
  streaming?: boolean;
}

/** Recorded answers for the sample project, so the panel can be seen working. */
export const SAMPLE_CONVERSATION: Turn[] = [
  { role: "user", text: "Why did signups drop this week?" },
  {
    role: "ai",
    text: 'Signups fell 9% (about 330 → 300). Visits from Google fell 18% over the same days, and the signup rate on your site held at 2.7%, so the page is fine; fewer people arrived. Most of the lost search traffic is one query, "stripe mrr calculation", which slipped from position 4 to 9.',
    sources: ["Search Console", "Amplitude", "Google Analytics"],
  },
  { role: "user", text: "Is anything else going wrong?" },
  {
    role: "ai",
    text: "Yes. Since the v2.14.0 deploy 3 days ago, errors went from about 120 to 940 a day and failed payments from 1 to 7 a day. Both started the same hour, so checkout is the likely place. I'd fix or roll back before the billing run on the 1st.",
    sources: ["Sentry", "Stripe"],
  },
];

export function Conversation({ turns }: { turns: Turn[] }) {
  return (
    <div className="flex flex-col gap-4">
      {turns.map((t, i) =>
        t.role === "user" ? (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: static list
            key={i}
            className="self-end rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-sm text-on-brand"
          >
            {t.text}
          </div>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: static list
          <div key={i} className="flex gap-2.5">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
              <Sparkles size={13} />
            </span>
            <div className="min-w-0 flex-1">
              {t.text ? (
                <RichText text={t.text} />
              ) : (
                <span className="inline-flex items-center gap-2 text-sm text-text-2">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-brand" />
                  {t.status ?? "Reading your numbers…"}
                </span>
              )}
              {t.streaming && t.text && (
                <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-brand/70 align-middle" />
              )}
              {t.streaming && t.text && t.status && (
                <div className="mt-1 text-xs text-text-2">{t.status}</div>
              )}
              {t.sources && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {t.sources.map((s) => (
                    <span key={s} className="badge">
                      {s}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ),
      )}
    </div>
  );
}

const PAGE_QUESTIONS: Record<string, string[]> = {
  Overview: [
    "Why did signups drop this week?",
    "What is working best right now?",
    "What should I do first this week?",
  ],
  Traffic: [
    "Where did my visitors come from this month?",
    "Which page lost the most visits?",
    "Is any channel growing fast?",
  ],
  Leads: [
    "Why are trials down?",
    "Where in the funnel do I lose most people?",
    "Which channel brings paying customers?",
  ],
  Revenue: [
    "Why did MRR change this month?",
    "Is the new pricing working?",
    "Who cancelled, and why might they have?",
  ],
  Search: [
    "Which searches did I lose rank on?",
    "Which page should I rewrite first?",
    "Who took my top search spot?",
  ],
  Competitors: [
    "What did my competitors change this month?",
    "Should I react to Metricly's price cut?",
    "What can I copy from them?",
  ],
};

/** Small popup under the AI button: ready-made questions for this page, then the Ask AI page. */
export function AskPopover({
  projectId,
  page,
  onClose,
}: {
  projectId: string;
  page: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.parentElement?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("click", away);
    return () => document.removeEventListener("click", away);
  }, [onClose]);
  const questions = PAGE_QUESTIONS[page] ?? PAGE_QUESTIONS.Overview ?? [];
  const ask = (q: string) => `/p/${projectId}/ask?q=${encodeURIComponent(q)}`;
  return (
    <div
      ref={ref}
      className="card absolute top-full right-0 z-40 mt-2 w-[340px] p-3.5 shadow-xl"
      role="dialog"
      aria-label="Ask AI"
    >
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles size={15} className="text-brand" /> Ask about{" "}
        {page ? page.toLowerCase() : "this page"}
      </div>
      <p className="mt-1 mb-2.5 text-[13px] text-text-2">
        Pick a question, or open Ask AI to type your own.
      </p>
      <div className="flex flex-col gap-1.5">
        {questions.map((q) => (
          <Link
            key={q}
            href={ask(q)}
            className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-[13px] hover:border-brand/50 hover:bg-brand-soft/40"
          >
            {q}
            <ArrowUp size={13} className="shrink-0 rotate-45 text-text-2" />
          </Link>
        ))}
      </div>
      <Link href={`/p/${projectId}/ask`} className="btn btn-primary mt-2.5 w-full">
        Ask something else
      </Link>
    </div>
  );
}
