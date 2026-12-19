"use client";

import {
  Bot,
  Check,
  Clock,
  Copy,
  Lightbulb,
  ListChecks,
  Loader2,
  RefreshCw,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { type ActionDetail, parseDetail } from "@/lib/action-format";
import { readStream } from "@/lib/read-stream";

/**
 * Makes any action clickable. Opens a window with two tabs: Explain (what, why,
 * steps) and Prompt (ready to paste into Claude Code, ChatGPT or Gemini).
 */
export function ActionOpen({
  projectId,
  k,
  title,
  hint = "",
  children,
  className = "",
}: {
  projectId: string;
  k: string;
  title: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<"explain" | "prompt">("explain");
  const [detail, setDetail] = useState<ActionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const load = async (fresh = false) => {
    setPending(true);
    setError(null);
    setStatus(null);
    if (fresh) setDetail(null);
    try {
      const res = await fetch("/api/ai/action", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId, k, title, hint, fresh }),
      });
      if (res.headers.get("content-type")?.includes("application/json")) {
        const j = (await res.json()) as { cached?: ActionDetail };
        if (j.cached) setDetail(j.cached);
        return;
      }
      let text = "";
      await readStream(res, (part) => {
        if (part.t === "text" && part.d) {
          text += part.d;
          setStatus(null);
          setDetail(parseDetail(text));
        } else if (part.t === "status" && part.d) setStatus(part.d);
        else if (part.t === "error") setError(part.d ?? "Couldn't write this up.");
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
      setStatus(null);
    }
  };

  const open = () => {
    ref.current?.showModal();
    if (!detail && !pending) void load();
  };

  return (
    <>
      <button
        type="button"
        onClick={open}
        className={`cursor-pointer text-left decoration-text-2/40 underline-offset-4 hover:underline ${className}`}
      >
        {children}
      </button>
      <dialog
        ref={ref}
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        onKeyDown={(e) => e.key === "Escape" && ref.current?.close()}
        className="m-auto w-[min(680px,94vw)] rounded-2xl border border-border bg-surface p-0 text-text shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px]"
      >
        <div className="flex items-start gap-3 border-b border-border px-5 py-4">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
            <Sparkles size={16} />
          </span>
          <div className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{title}</div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="rounded-md p-1 text-text-2 hover:bg-muted"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex gap-1 border-b border-border px-5">
          {(
            [
              ["explain", "Explain", Lightbulb],
              ["prompt", "Prompt", Bot],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm ${
                tab === id
                  ? "border-brand font-medium text-text"
                  : "border-transparent text-text-2 hover:text-text"
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        <div className="max-h-[65vh] overflow-y-auto px-5 py-4">
          {pending && !detail && (
            <div className="flex items-center gap-2 py-10 text-sm text-text-2">
              <Loader2 size={16} className="animate-spin" /> Your AI is writing this up for your
              product. Usually under a minute.
            </div>
          )}
          {error && <p className="rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
          {detail?.what && tab === "explain" && (
            <div className="flex flex-col gap-4 text-sm leading-relaxed">
              <div>
                <div className="mb-1 text-xs font-medium tracking-wide text-text-2 uppercase">
                  What it is
                </div>
                <p>{detail.what}</p>
              </div>
              <div className="rounded-lg bg-brand/5 px-3 py-2.5">
                <div className="mb-1 text-xs font-medium tracking-wide text-brand uppercase">
                  Why for you
                </div>
                <p>{detail.why}</p>
              </div>
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium tracking-wide text-text-2 uppercase">
                  <ListChecks size={13} /> How to do it
                  {detail.time && (
                    <span className="ml-auto inline-flex items-center gap-1 normal-case tracking-normal">
                      <Clock size={12} /> {detail.time}
                    </span>
                  )}
                </div>
                <ol className="flex flex-col gap-2">
                  {detail.steps.map((s, i) => (
                    <li key={s} className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-medium">
                        {i + 1}
                      </span>
                      {s}
                    </li>
                  ))}
                </ol>
              </div>
              <button
                type="button"
                onClick={() => setTab("prompt")}
                className="btn btn-secondary self-start"
              >
                <Bot size={14} /> Get the prompt
              </button>
            </div>
          )}
          {tab === "prompt" && pending && detail?.what && !detail.prompt && (
            <div className="flex items-center gap-2 py-10 text-sm text-text-2">
              <Loader2 size={16} className="animate-spin" /> Writing the steps first, then the
              prompt…
            </div>
          )}
          {detail && tab === "prompt" && (detail.prompt || !pending) && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-xs text-text-2">
                {detail.runIn === "coding agent" ? <Terminal size={13} /> : <Bot size={13} />}
                {detail.runIn === "coding agent"
                  ? "Paste into Claude Code or another coding agent, opened in your project folder."
                  : "Paste into Claude, ChatGPT or Gemini."}
              </div>
              <pre className="max-h-[42vh] overflow-y-auto rounded-lg border border-border bg-muted px-4 py-3 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap">
                {detail.prompt}
              </pre>
              <button
                type="button"
                className="btn btn-primary self-start"
                disabled={pending}
                onClick={() => {
                  void navigator.clipboard.writeText(detail.prompt);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}{" "}
                {copied ? "Copied" : "Copy prompt"}
              </button>
            </div>
          )}
        </div>
        {detail && (
          <div className="flex items-center justify-end border-t border-border px-5 py-2.5">
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={pending}
              className="inline-flex items-center gap-1.5 text-xs text-text-2 hover:text-text"
            >
              <RefreshCw size={12} className={pending ? "animate-spin" : ""} /> Write it again
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}
