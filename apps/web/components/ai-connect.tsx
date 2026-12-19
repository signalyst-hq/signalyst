"use client";

import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
  Terminal,
  TriangleAlert,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { connectAiAction } from "@/app/actions";
import type { AiChoices } from "@/lib/ai/engine";

type Id = "claude-code" | "gemini-cli" | "ollama" | "anthropic" | "gemini";

interface Option {
  id: Id;
  name: string;
  sub: string;
  logo: string;
  badge: "cli" | "key" | null;
  web: boolean;
  state: "ready" | "signin" | "missing" | "key";
}

function Logo({ domain, badge }: { domain: string; badge: Option["badge"] }) {
  const B = badge === "cli" ? Terminal : badge === "key" ? KeyRound : null;
  return (
    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface">
      {/* biome-ignore lint/performance/noImgElement: tiny proxied icon */}
      <img src={`/api/icon?d=${domain}`} alt="" width={22} height={22} className="rounded" />
      {B && (
        <span className="absolute -right-1.5 -bottom-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-surface text-text-2">
          <B size={11} />
        </span>
      )}
    </span>
  );
}

function StateChip({ o }: { o: Option }) {
  const map = {
    ready: ["Ready", "bg-good/10 text-good", CheckCircle2],
    signin: ["Sign in needed", "bg-warn/10 text-warn", TriangleAlert],
    missing: ["Not installed", "bg-muted text-text-2", null],
    key: ["Paste a key", "bg-muted text-text-2", KeyRound],
  } as const;
  const [label, cls, Icon] = map[o.state];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${cls}`}>
      {Icon && <Icon size={11} />}
      {label}
    </span>
  );
}

function Cmd({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2 font-mono text-[13px]">
      <span className="select-all truncate">{text}</span>
      <button
        type="button"
        className="ml-auto shrink-0 text-text-2 hover:text-text"
        aria-label="Copy"
        onClick={() => {
          void navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
      >
        {done ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-medium">
        {n}
      </span>
      <div className="min-w-0 flex-1 text-sm">{children}</div>
    </li>
  );
}

function GetKey({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-sm text-brand hover:underline"
    >
      {label} <ExternalLink size={12} />
    </a>
  );
}

export function AiConnect({ choices, next }: { choices: AiChoices; next?: string }) {
  const router = useRouter();
  const { local, claudeCode, geminiCli, ollama, current, status } = choices;
  const [state, connect, pending] = useActionState(connectAiAction, undefined);

  const onComputer: Option[] = local
    ? [
        {
          id: "claude-code",
          name: "Claude Code",
          sub: claudeCode ? `Found ${claudeCode.version}` : "Your Claude plan, no key",
          logo: "claude.ai",
          badge: "cli",
          web: true,
          state: claudeCode ? "ready" : "missing",
        },
        {
          id: "gemini-cli",
          name: "Gemini CLI",
          sub: geminiCli ? `Found ${geminiCli.version}` : "Free with a Google account",
          logo: "gemini.google.com",
          badge: "cli",
          web: true,
          state: !geminiCli ? "missing" : geminiCli.signedIn ? "ready" : "signin",
        },
        {
          id: "ollama",
          name: "Ollama",
          sub: ollama
            ? `${ollama.models.length} models on this computer`
            : "Private, fully offline",
          logo: "ollama.com",
          badge: null,
          web: false,
          state: ollama?.models.length ? "ready" : "missing",
        },
      ]
    : [];
  const withKey: Option[] = [
    {
      id: "anthropic",
      name: "Claude API",
      sub: current?.provider === "anthropic" ? `Key ••••${current.last4}` : "Anthropic key",
      logo: "anthropic.com",
      badge: "key",
      web: true,
      state: current?.provider === "anthropic" ? "ready" : "key",
    },
    {
      id: "gemini",
      name: "Gemini API",
      sub:
        current?.provider === "gemini"
          ? `${current.model ?? "Gemini"} · ••••${current.last4}`
          : "Google AI Studio key, free tier",
      logo: "gemini.google.com",
      badge: "key",
      web: true,
      state: current?.provider === "gemini" ? "ready" : "key",
    },
  ];
  const all = [...onComputer, ...withKey];
  const firstReady = onComputer.find((o) => o.state === "ready" && o.id !== "ollama")?.id;
  const [pick, setPick] = useState<Id>(
    (status.ready ? status.provider : undefined) ??
      (current?.provider as Id | undefined) ??
      firstReady ??
      (local ? "claude-code" : "gemini"),
  );
  const sel = all.find((o) => o.id === pick) ?? all[0];
  const connected = state?.ok;

  const card = (o: Option) => {
    const active = o.id === pick;
    const live = status.ready && status.provider === o.id;
    return (
      <button
        key={o.id}
        type="button"
        onClick={() => setPick(o.id)}
        className={`relative flex items-center gap-3 rounded-xl border p-3 text-left transition ${
          active ? "border-brand bg-brand/5 ring-1 ring-brand" : "border-border hover:bg-muted"
        }`}
      >
        <Logo domain={o.logo} badge={o.badge} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm font-medium">
            {o.name}
            {o.id === firstReady && !live && (
              <span className="rounded bg-brand/10 px-1.5 text-[10px] font-medium text-brand">
                Best
              </span>
            )}
          </span>
          <span className="block truncate text-xs text-text-2">{o.sub}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {live ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-good/10 px-2 py-0.5 text-[11px] text-good">
                <CheckCircle2 size={11} /> In use
              </span>
            ) : (
              <StateChip o={o} />
            )}
            <span
              className="inline-flex items-center gap-1 text-[11px] text-text-2"
              title={o.web ? "Can search the web" : "No web search"}
            >
              {o.web ? <Globe size={11} /> : <WifiOff size={11} />}
              {o.web ? "Web" : "Offline"}
            </span>
          </span>
        </span>
      </button>
    );
  };

  const recheck = (
    <button type="button" className="btn btn-secondary" onClick={() => router.refresh()}>
      <RefreshCw size={14} /> Check again
    </button>
  );
  const submit = (label: string) => (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? (
        <>
          <Loader2 size={14} className="animate-spin" /> Connecting and testing…
        </>
      ) : (
        label
      )}
    </button>
  );

  let body: React.ReactNode = null;
  let canSubmit = true;
  if (sel?.id === "claude-code") {
    if (claudeCode) {
      body = (
        <p className="text-sm text-text-2">
          Signalyst runs Claude Code in the background with your Claude sign-in. Nothing to paste,
          and it can search the web for competitors. It can&apos;t touch your files.
        </p>
      );
    } else {
      canSubmit = false;
      body = (
        <ol className="flex flex-col gap-3">
          <Step n={1}>
            Install Claude Code in Terminal:
            <Cmd text="curl -fsSL https://claude.ai/install.sh | bash" />
          </Step>
          <Step n={2}>
            Run it once and sign in with your Claude account:
            <Cmd text="claude" />
          </Step>
          <Step n={3}>Come back here and check again.</Step>
        </ol>
      );
    }
  } else if (sel?.id === "gemini-cli") {
    canSubmit = Boolean(geminiCli?.signedIn);
    body = geminiCli?.signedIn ? (
      <p className="text-sm text-text-2">
        Signalyst runs Gemini CLI in the background with your Google sign-in. Free on a personal
        Google account, searches the web, and can&apos;t run commands or edit files.
      </p>
    ) : (
      <ol className="flex flex-col gap-3">
        {!geminiCli && (
          <Step n={1}>
            Install Gemini CLI in Terminal:
            <Cmd text="npm install -g @google/gemini-cli" />
          </Step>
        )}
        <Step n={geminiCli ? 1 : 2}>
          Run it once and choose <b>Sign in with Google</b>:
          <Cmd text="gemini" />
        </Step>
        <Step n={geminiCli ? 2 : 3}>Close it, come back here and check again.</Step>
      </ol>
    );
  } else if (sel?.id === "ollama") {
    canSubmit = Boolean(ollama?.models.length);
    body = ollama?.models.length ? (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-text-2">
          Everything stays on this computer. Ollama can&apos;t search the web, so competitor and
          visibility checks will be weaker.
        </p>
        <input type="hidden" name="baseUrl" value={ollama.baseUrl} />
        <select name="model" className="input" defaultValue={current?.model ?? ollama.models[0]}>
          {ollama.models.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
    ) : (
      <ol className="flex flex-col gap-3">
        <Step n={1}>
          {ollama ? (
            "Ollama is running but has no models yet."
          ) : (
            <>
              Install Ollama from <GetKey href="https://ollama.com/download" label="ollama.com" />{" "}
              and open it.
            </>
          )}
        </Step>
        <Step n={2}>
          Download a model:
          <Cmd text="ollama pull llama3.2" />
        </Step>
        <Step n={3}>Check again.</Step>
      </ol>
    );
  } else if (sel?.id === "anthropic" || sel?.id === "gemini") {
    const keep = current?.provider === sel.id && current.last4;
    body = (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-2">
          {sel.id === "anthropic"
            ? "Claude Opus 5.5 with web search, billed to your Anthropic account."
            : "We pick the best Gemini model your key can use, with Google Search."}
          {sel.id === "anthropic" ? (
            <GetKey href="https://console.anthropic.com/settings/keys" label="Get a key" />
          ) : (
            <GetKey href="https://aistudio.google.com/apikey" label="Get a free key" />
          )}
        </div>
        <input
          name="apiKey"
          type="password"
          className="input font-mono"
          autoComplete="off"
          placeholder={
            keep
              ? `•••• ${current?.last4} saved. Leave empty to keep it.`
              : sel.id === "anthropic"
                ? "sk-ant-…"
                : "AIza…"
          }
        />
        <p className="text-xs text-text-2">Stored encrypted on this server. Never shown again.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {onComputer.length > 0 && (
        <div>
          <div className="mb-2 text-xs font-medium tracking-wide text-text-2 uppercase">
            On this computer · no key
          </div>
          <div className="grid gap-2 sm:grid-cols-3">{onComputer.map(card)}</div>
        </div>
      )}
      <div>
        <div className="mb-2 text-xs font-medium tracking-wide text-text-2 uppercase">
          With an API key{!local && " · works on a server"}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">{withKey.map(card)}</div>
      </div>

      {sel && (
        <form action={connect} className="card flex flex-col gap-4 p-5">
          <input type="hidden" name="provider" value={sel.id} />
          <div className="flex items-center gap-3">
            <Logo domain={sel.logo} badge={sel.badge} />
            <div className="text-[15px] font-medium">Connect {sel.name}</div>
          </div>
          {body}
          {state?.error && (
            <div className="flex items-start gap-2 rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad">
              <TriangleAlert size={15} className="mt-0.5 shrink-0" />
              {state.error}
            </div>
          )}
          {connected && (
            <div className="flex items-start gap-2 rounded-lg bg-good/10 px-3 py-2 text-sm text-good">
              <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
              Connected. {connected}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {connected && next ? (
              <Link href={next} className="btn btn-primary">
                Continue <ArrowRight size={14} />
              </Link>
            ) : canSubmit ? (
              submit(`Connect ${sel.name}`)
            ) : (
              recheck
            )}
          </div>
        </form>
      )}
    </div>
  );
}
