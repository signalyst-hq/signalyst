"use client";

import {
  ArrowUp,
  Lock,
  Megaphone,
  PanelRight,
  Plug,
  Server,
  Settings,
  Sparkles,
  SquarePen,
  Swords,
  TrendingUp,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Conversation, SAMPLE_CONVERSATION, type Turn } from "@/components/ask";
import { readStream } from "@/lib/read-stream";

const STARTERS = [
  { icon: TrendingUp, title: "Growth", prompt: "Why did signups drop this week?" },
  { icon: Swords, title: "Competitors", prompt: "What did my competitors change this month?" },
  { icon: Server, title: "Ops", prompt: "Is anything broken right now?" },
  { icon: Megaphone, title: "Ads", prompt: "Where should my next $500 of ads go?" },
];

const MORE = [
  "Am I more visible online than last month?",
  "Which page should I rewrite first?",
  "Which channel brings paying customers?",
];

const SAMPLE_CHATS = [
  { group: "Today", title: "Why did signups drop this week?" },
  { group: "Earlier", title: "Metricly price cut: should I react?" },
  { group: "Earlier", title: "Ads budget for January" },
  { group: "Earlier", title: "Launch week recap" },
];

function ChatsPanel({
  open,
  onClose,
  onNewChat,
  onOpenSample,
  projectId,
  demo,
}: {
  open: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onOpenSample: () => void;
  projectId: string;
  demo: boolean;
}) {
  const chats = demo ? SAMPLE_CHATS : [];
  const groups = [...new Set(chats.map((c) => c.group))];
  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close chats"
          className="fixed inset-0 z-40 bg-black/20"
          onClick={onClose}
        />
      )}
      <aside
        aria-label="Chats"
        aria-hidden={!open}
        className={`fixed inset-y-0 right-0 z-50 flex w-[340px] max-w-full flex-col border-l border-border bg-surface shadow-2xl transition-transform duration-200 ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <h2 className="text-[15px] font-semibold">Chats</h2>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-sm px-1.5"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>
        <div className="px-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onNewChat();
            }}
            className="btn btn-secondary w-full justify-start"
          >
            <SquarePen size={15} /> New chat
          </button>
        </div>
        <nav aria-label="Conversations" className="mt-3 min-h-0 flex-1 overflow-y-auto px-2">
          {chats.length === 0 && (
            <p className="px-3 py-2 text-sm text-text-2">Your conversations will appear here.</p>
          )}
          {groups.map((g) => (
            <div key={g} className="mb-3">
              <p className="px-3 pb-1 text-xs font-medium text-text-2">{g}</p>
              {chats
                .filter((c) => c.group === g)
                .map((c, i) => (
                  <button
                    key={c.title}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSample();
                    }}
                    className={`w-full truncate rounded-lg px-3 py-2 text-left text-sm ${
                      g === "Today" && i === 0 ? "bg-brand-soft text-brand" : "hover:bg-muted"
                    }`}
                  >
                    {c.title}
                  </button>
                ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-border p-3">
          <div className="mb-2 flex items-center gap-2 px-2 text-xs text-text-2">
            <Lock size={12} /> Your AI key · only totals are sent
          </div>
          <div className="grid grid-cols-2 gap-1">
            <Link href="/settings?tab=ai" className="nav-link justify-center">
              <Settings size={15} /> Change AI
            </Link>
            <Link href={`/p/${projectId}/sources`} className="nav-link justify-center">
              <Plug size={15} /> Sources
            </Link>
          </div>
        </div>
      </aside>
    </>
  );
}

export function AskView({
  projectId,
  projectName,
  demo,
  initialQuestion,
}: {
  projectId: string;
  projectName: string;
  demo: boolean;
  initialQuestion?: string;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [panel, setPanel] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const [thinking, setThinking] = useState(false);
  const send = async (q: string) => {
    const text = q.trim();
    if (!text || thinking) return;
    setInput("");
    if (demo) {
      if (turns.length === 0 && /signup/i.test(text)) {
        setTurns(SAMPLE_CONVERSATION);
        return;
      }
      setTurns((t) => [
        ...t,
        { role: "user", text },
        {
          role: "ai",
          text: "This is the sample project, so only the recorded chat about signups has an answer. Open a real project to ask about your own data.",
        },
      ]);
      return;
    }
    const next: Turn[] = [...turns, { role: "user", text }];
    setTurns([...next, { role: "ai", text: "", streaming: true }]);
    setThinking(true);
    let answer = "";
    let status: string | undefined;
    const paint = (extra: Partial<Turn> = {}) =>
      setTurns([...next, { role: "ai", text: answer, status, streaming: true, ...extra }]);
    try {
      const res = await fetch("/api/ai/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId,
          history: next.map((t) => ({ role: t.role, text: t.text })),
        }),
      });
      await readStream(res, (part) => {
        if (part.t === "text" && part.d) {
          answer += part.d;
          status = undefined;
          paint();
        } else if (part.t === "status" && part.d) {
          status = part.d;
          paint();
        } else if (part.t === "error") {
          answer += `${answer ? "\n\n" : ""}I couldn't answer: ${part.d ?? "unknown error"}`;
        }
      });
    } catch (err) {
      answer += `I couldn't answer: ${err instanceof Error ? err.message : String(err)}`;
    }
    setThinking(false);
    setTurns([...next, { role: "ai", text: answer || "No answer came back. Try again." }]);
  };

  // A question handed over from a page's AI popup.
  // biome-ignore lint/correctness/useExhaustiveDependencies: run once
  useEffect(() => {
    if (initialQuestion) send(initialQuestion);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on new turns
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns.length, turns.at(-1)?.text.length]);

  const newChat = () => {
    setTurns([]);
    setInput("");
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const composer = (
    <form
      data-demo-allow
      className="rounded-2xl border border-border bg-surface p-2 shadow-[var(--shadow-sm)] focus-within:border-brand"
      onSubmit={(e) => {
        e.preventDefault();
        send(input);
      }}
    >
      <textarea
        ref={inputRef}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send(input);
          }
        }}
        rows={1}
        placeholder="Ask about growth, competitors, ops or ads…"
        aria-label={`Message Signalyst about ${projectName}`}
        className="block max-h-48 min-h-[44px] w-full resize-none bg-transparent px-2.5 py-2 text-[15px] leading-relaxed outline-none placeholder:text-text-2"
      />
      <div className="flex items-center justify-between gap-2 pl-1">
        <span className="flex items-center gap-1 px-1.5 text-xs text-text-2">
          <Lock size={12} /> {demo ? "Sample answers" : thinking ? "Thinking…" : "Your AI"}
        </span>
        <button
          type="submit"
          disabled={!input.trim() || thinking}
          className="btn btn-primary h-9 w-9 rounded-xl p-0 disabled:opacity-40"
          aria-label="Send"
        >
          <ArrowUp size={16} />
        </button>
      </div>
    </form>
  );

  return (
    <div className="relative -mx-4 -my-6 flex min-h-[calc(100vh-3.5rem)] flex-col lg:-mx-8 lg:-my-8">
      <div className="absolute top-4 right-5 z-10 flex items-center gap-1">
        {turns.length > 0 && (
          <button
            type="button"
            onClick={newChat}
            className="btn btn-ghost btn-sm px-2"
            aria-label="New chat"
            title="New chat"
          >
            <SquarePen size={16} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setPanel(true)}
          className="btn btn-ghost btn-sm px-2"
          aria-label="Chats"
          title="Chats"
        >
          <PanelRight size={16} />
        </button>
      </div>

      <ChatsPanel
        open={panel}
        onClose={() => setPanel(false)}
        onNewChat={newChat}
        onOpenSample={() => setTurns(SAMPLE_CONVERSATION)}
        projectId={projectId}
        demo={demo}
      />

      {turns.length === 0 ? (
        <div className="flex flex-1 flex-col items-center overflow-y-auto px-6 pt-14 pb-12">
          <div className="my-auto w-full max-w-[760px]">
            <div className="flex flex-col items-center text-center">
              <div className="relative">
                <div
                  className="absolute -inset-5 rounded-full bg-brand/15 blur-2xl"
                  aria-hidden="true"
                />
                <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-on-brand shadow-lg">
                  <Sparkles size={26} />
                </span>
              </div>
              <p className="mt-5 text-xs font-medium tracking-[0.14em] text-brand uppercase">
                Your growth analyst
              </p>
              <h1 className="mt-1.5 text-3xl font-semibold tracking-tight">
                Hi, I'm Signalyst. What do you want to know?
              </h1>
              <p className="mt-2 max-w-[540px] text-[15px] leading-relaxed text-text-2">
                I read {projectName}'s connected tools and your competitors' public signals, and I
                show the numbers behind every answer.
              </p>
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs text-text-2">
                <Lock size={12} /> Only totals are sent to your AI, never customer data
              </span>
            </div>
            <div className="mt-7">{composer}</div>
            <div className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {STARTERS.map((s) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => send(s.prompt)}
                  className="group flex flex-col items-start gap-2 rounded-xl border border-border bg-surface p-3.5 text-left transition-colors hover:border-brand/50 hover:bg-brand-soft/40"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <s.icon size={15} />
                  </span>
                  <span className="text-sm font-semibold">{s.title}</span>
                  <span className="text-[13px] leading-snug text-text-2">{s.prompt}</span>
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {MORE.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q)}
                  className="rounded-full border border-border px-3.5 py-1.5 text-[13px] text-text-2 transition-colors hover:border-brand/50 hover:text-text"
                >
                  {q}
                </button>
              ))}
            </div>
            <p className="mt-6 text-center text-xs text-text-2">
              AI can make mistakes. Check the numbers it shows.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-3xl px-6 pt-14 pb-10">
              <Conversation turns={turns} />
              <div ref={bottomRef} />
            </div>
          </div>
          <div className="sticky bottom-0 bg-bg px-6 pb-4">
            <div className="mx-auto max-w-3xl">
              {composer}
              <p className="mt-2 text-center text-xs text-text-2">
                AI can make mistakes. Check the numbers it shows.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
