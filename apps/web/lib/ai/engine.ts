import "server-only";
import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { getSetting } from "@signalyst/db";
import { decryptJson } from "@signalyst/shared";
import { db, key } from "@/lib/server";

/**
 * One way in to "the AI" for every feature (Ask AI, insights, competitor
 * discovery). The workspace picks a provider in Settings → AI:
 *  - claude-code: the Claude Code CLI on this computer (local installs only)
 *  - gemini-cli:  the Gemini CLI on this computer (local installs only)
 *  - anthropic:   an Anthropic API key
 *  - gemini:      a Google Gemini API key (Google Search grounding)
 *  - ollama:      a local Ollama model (no web search)
 */
export type Provider = "claude-code" | "gemini-cli" | "anthropic" | "gemini" | "ollama";

export interface AiSetting {
  provider: Provider | "openai";
  key?: string; // encrypted { apiKey }
  last4?: string;
  model?: string;
  baseUrl?: string;
}

export interface AskOptions {
  system: string;
  prompt: string;
  /** Let the model search the web (Claude Code and the Anthropic API only). */
  web?: boolean;
  timeoutMs?: number;
}

const MODEL = "claude-opus-5-5";

/** Local installs only: a personal Claude subscription must not run on a shared server. */
export function localMode() {
  return process.env.SIGNALYST_ALLOW_REMOTE !== "1";
}

// ---------- Claude Code ----------

const CANDIDATES = [
  join(homedir(), ".local/bin/claude"),
  join(homedir(), ".claude/local/claude"),
  "/opt/homebrew/bin/claude",
  "/usr/local/bin/claude",
  "/usr/bin/claude",
];

function run(cmd: string, args: string[], opts: { cwd?: string; timeoutMs: number }) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      cmd,
      args,
      { cwd: opts.cwd, timeout: opts.timeoutMs, maxBuffer: 20 * 1024 * 1024, env: process.env },
      (err, stdout, stderr) => {
        if (err) reject(new Error(stderr?.trim() || err.message));
        else resolve(stdout);
      },
    );
  });
}

let found: { path: string; version: string } | null | undefined;
let foundAt = 0;

export async function findClaudeCode(): Promise<{ path: string; version: string } | null> {
  // Re-check a missing install every 20 s so "install it, then reload" works.
  if (found !== undefined && (found || Date.now() - foundAt < 20_000)) return found;
  foundAt = Date.now();
  for (const p of CANDIDATES) {
    if (!existsSync(p)) continue;
    try {
      const v = (await run(p, ["--version"], { timeoutMs: 10000 })).trim();
      found = { path: p, version: v.replace(/\s*\(Claude Code\)\s*$/, "") };
      return found;
    } catch {
      // try the next one
    }
  }
  found = null;
  return null;
}

async function askClaudeCode(o: AskOptions): Promise<string> {
  const cc = await findClaudeCode();
  if (!cc) throw new Error("Claude Code isn't installed on this computer.");
  // An empty folder, no user settings, hooks, plugins or MCP servers: just the model (+ web).
  const cwd = join(tmpdir(), "signalyst-ai");
  mkdirSync(cwd, { recursive: true });
  const args = [
    "-p",
    o.prompt,
    "--output-format",
    "json",
    "--no-session-persistence",
    "--append-system-prompt",
    o.system,
    "--setting-sources",
    "local",
    "--strict-mcp-config",
    "--mcp-config",
    '{"mcpServers":{}}',
    ...(o.web ? ["--allowedTools", "WebSearch,WebFetch"] : []),
    "--disallowedTools",
    "Bash,Edit,Write,NotebookEdit,Read,Glob,Grep,Task,Agent",
  ];
  const out = await run(cc.path, args, { cwd, timeoutMs: o.timeoutMs ?? 240_000 });
  const j = JSON.parse(out) as { result?: string; is_error?: boolean };
  if (j.is_error || typeof j.result !== "string") throw new Error(j.result || "Claude Code failed");
  return j.result;
}

// ---------- Gemini CLI ----------

const GEMINI_CANDIDATES = [
  "/opt/homebrew/bin/gemini",
  "/usr/local/bin/gemini",
  "/usr/bin/gemini",
  join(homedir(), ".local/bin/gemini"),
  join(homedir(), ".npm-global/bin/gemini"),
];

export interface GeminiCli {
  path: string;
  version: string;
  /** Signed in with Google, or set up with a key, in ~/.gemini. */
  signedIn: boolean;
}

let gFound: { path: string; version: string } | null | undefined;
let gFoundAt = 0;

function geminiSignedIn(): boolean {
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_GENAI_USE_GCA) return true;
  const dir = join(homedir(), ".gemini");
  if (existsSync(join(dir, "oauth_creds.json"))) return true;
  try {
    const j = JSON.parse(readFileSync(join(dir, "settings.json"), "utf8")) as {
      selectedAuthType?: string;
      security?: { auth?: { selectedType?: string } };
    };
    return Boolean(j.security?.auth?.selectedType || j.selectedAuthType);
  } catch {
    return false;
  }
}

export async function findGeminiCli(): Promise<GeminiCli | null> {
  if (gFound === undefined || (!gFound && Date.now() - gFoundAt > 20_000)) {
    gFoundAt = Date.now();
    gFound = null;
    for (const p of GEMINI_CANDIDATES) {
      if (!existsSync(p)) continue;
      try {
        gFound = { path: p, version: (await run(p, ["--version"], { timeoutMs: 15000 })).trim() };
        break;
      } catch {
        // try the next one
      }
    }
  }
  return gFound ? { ...gFound, signedIn: geminiSignedIn() } : null;
}

async function askGeminiCli(o: AskOptions): Promise<string> {
  const g = await findGeminiCli();
  if (!g) throw new Error("Gemini CLI isn't installed on this computer.");
  const cwd = join(tmpdir(), "signalyst-ai");
  mkdirSync(cwd, { recursive: true });
  // Headless runs refuse every tool that needs approval (shell, edits), so it can
  // only read and search. The CLI has no system-prompt flag: the rules go first.
  const prompt = `${o.system}\n\n---\n\n${o.prompt}${o.web ? "" : "\n\n(No web search needed.)"}`;
  const out = await new Promise<string>((resolve, reject) => {
    execFile(
      g.path,
      ["-p", prompt, "--output-format", "json"],
      { cwd, timeout: o.timeoutMs ?? 240_000, maxBuffer: 20 * 1024 * 1024, env: process.env },
      // It prints a JSON error to stdout and exits non-zero: read stdout either way.
      (err, stdout, stderr) => {
        if (stdout.includes("{")) resolve(stdout);
        else
          reject(new Error(geminiCliHint(stderr?.trim() || err?.message || "Gemini CLI failed")));
      },
    );
  });
  const j = JSON.parse(out.slice(out.indexOf("{"))) as {
    response?: string;
    error?: { message?: string };
  };
  if (j.error || typeof j.response !== "string")
    throw new Error(geminiCliHint(j.error?.message ?? "Gemini CLI failed"));
  return j.response.trim();
}

function geminiCliHint(msg: string) {
  return /auth method|GEMINI_API_KEY|login|sign in/i.test(msg)
    ? 'Gemini CLI isn\'t signed in. Open Terminal, run `gemini`, pick "Sign in with Google", then come back.'
    : msg.slice(0, 300);
}

// ---------- Gemini API ----------

const GEMINI_API = "https://generativelanguage.googleapis.com/v1beta";

/** Check a Gemini key and pick its best model: the newest stable Pro, else the newest Flash. */
export async function pickGeminiModel(apiKey: string): Promise<string> {
  const res = await fetch(`${GEMINI_API}/models?pageSize=200`, {
    headers: { "x-goog-api-key": apiKey },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 400 || res.status === 401 || res.status === 403)
    throw new Error("Google didn't accept that key.");
  if (!res.ok) throw new Error(`Google said ${res.status}`);
  const j = (await res.json()) as {
    models?: { name: string; supportedGenerationMethods?: string[] }[];
  };
  const names = (j.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""));
  const rank = (tier: string) =>
    names
      .map((n) => ({ n, m: new RegExp(`^gemini-(\\d+(?:\\.\\d+)?)-${tier}$`).exec(n) }))
      .filter((x) => x.m)
      .sort((a, b) => Number(b.m?.[1]) - Number(a.m?.[1]))[0]?.n;
  const pick =
    rank("pro") ??
    rank("flash") ??
    names.find((n) => /^gemini-.*pro/.test(n)) ??
    names.find((n) => n.startsWith("gemini-"));
  if (!pick) throw new Error("This key can't use any Gemini model.");
  return pick;
}

async function askGemini(apiKey: string, model: string, o: AskOptions): Promise<string> {
  const res = await fetch(`${GEMINI_API}/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: o.system }] },
      contents: [{ role: "user", parts: [{ text: o.prompt }] }],
      ...(o.web ? { tools: [{ google_search: {} }] } : {}),
    }),
    signal: AbortSignal.timeout(o.timeoutMs ?? 240_000),
  });
  const j = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    promptFeedback?: { blockReason?: string };
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  };
  if (!res.ok) throw new Error(j.error?.message?.slice(0, 300) ?? `Gemini said ${res.status}`);
  if (j.promptFeedback?.blockReason) throw new Error("Gemini declined this request.");
  const text = (j.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? "")
    .join("")
    .trim();
  if (!text) throw new Error("Gemini returned nothing.");
  return text;
}

// ---------- Anthropic API ----------

async function askAnthropic(apiKey: string, o: AskOptions): Promise<string> {
  const client = new Anthropic({ apiKey });
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium" },
    system: o.system,
    messages: [{ role: "user", content: o.prompt }],
    ...(o.web ? { tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 5 }] } : {}),
  } as Anthropic.Beta.MessageCreateParamsNonStreaming);
  if (res.stop_reason === "refusal") throw new Error("The model declined this request.");
  return res.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}

// ---------- Ollama ----------

async function askOllama(baseUrl: string, model: string, o: AskOptions): Promise<string> {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        { role: "system", content: o.system },
        { role: "user", content: o.prompt },
      ],
    }),
    signal: AbortSignal.timeout(o.timeoutMs ?? 240_000),
  });
  if (!res.ok) throw new Error(`Ollama said ${res.status}`);
  const j = (await res.json()) as { message?: { content?: string } };
  return j.message?.content?.trim() ?? "";
}

// ---------- the switch ----------

export interface AiStatus {
  ready: boolean;
  provider?: Provider;
  label: string;
  web: boolean;
}

/** What the workspace will use. Claude Code is picked automatically when found locally. */
export async function aiStatus(workspaceId: string): Promise<AiStatus> {
  if (process.env.SIGNALYST_DEMO === "1" || process.env.DEMO_MODE === "true")
    return { ready: true, label: "Demo answers (no live AI in this demo)", web: false };
  const s = await getSetting<AiSetting | null>(db(), workspaceId, "ai");
  if (s?.provider === "anthropic" && s.key)
    return {
      ready: true,
      provider: "anthropic",
      label: `Anthropic API (key ••••${s.last4 ?? ""})`,
      web: true,
    };
  if (s?.provider === "gemini" && s.key)
    return {
      ready: true,
      provider: "gemini",
      label: `Gemini API · ${s.model ?? "Gemini"} (key ••••${s.last4 ?? ""})`,
      web: true,
    };
  if (s?.provider === "gemini-cli" && localMode()) {
    const g = await findGeminiCli();
    if (g?.signedIn)
      return {
        ready: true,
        provider: "gemini-cli",
        label: `Gemini CLI ${g.version} on this computer`,
        web: true,
      };
  }
  if (s?.provider === "ollama")
    return {
      ready: true,
      provider: "ollama",
      label: `Ollama (${s.model ?? "llama3.2"})`,
      web: false,
    };
  if ((!s || s.provider === "claude-code") && localMode()) {
    const cc = await findClaudeCode();
    if (cc)
      return {
        ready: true,
        provider: "claude-code",
        label: `Claude Code ${cc.version} on this computer`,
        web: true,
      };
  }
  if (!s && localMode()) {
    const g = await findGeminiCli();
    if (g?.signedIn)
      return {
        ready: true,
        provider: "gemini-cli",
        label: `Gemini CLI ${g.version} on this computer`,
        web: true,
      };
  }
  return { ready: false, label: "No AI connected", web: false };
}

export class NoAiError extends Error {
  constructor() {
    super("Connect an AI in Settings → AI first.");
  }
}

export async function askAi(workspaceId: string, o: AskOptions): Promise<string> {
  const s = await getSetting<AiSetting | null>(db(), workspaceId, "ai");
  const status = await aiStatus(workspaceId);
  if (!status.ready) throw new NoAiError();
  if (status.provider === "anthropic" && s?.key) {
    const { apiKey } = await decryptJson<{ apiKey: string }>(await key(), s.key);
    return askAnthropic(apiKey, o);
  }
  if (status.provider === "gemini" && s?.key) {
    const { apiKey } = await decryptJson<{ apiKey: string }>(await key(), s.key);
    return askGemini(apiKey, s.model ?? "gemini-2.5-pro", o);
  }
  if (status.provider === "gemini-cli") return askGeminiCli(o);
  if (status.provider === "ollama")
    return askOllama(s?.baseUrl ?? "http://127.0.0.1:11434", s?.model ?? "llama3.2", {
      ...o,
      web: false,
    });
  return askClaudeCode(o);
}

/** Pull the first JSON value out of a model reply (it may wrap it in prose or a code fence). */
export function parseJson<T>(text: string): T {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)?.[1];
  const raw = fenced ?? text;
  const start = raw.search(/[[{]/);
  const end = Math.max(raw.lastIndexOf("]"), raw.lastIndexOf("}"));
  if (start < 0 || end < start) throw new Error("The AI didn't return JSON.");
  return JSON.parse(raw.slice(start, end + 1)) as T;
}

// ---------- what's on this computer (for onboarding) ----------

export interface AiChoices {
  local: boolean;
  status: AiStatus;
  current?: { provider: string; last4?: string; model?: string; baseUrl?: string };
  claudeCode: { version: string } | null;
  geminiCli: { version: string; signedIn: boolean } | null;
  ollama: { baseUrl: string; models: string[] } | null;
}

async function findOllama(baseUrl: string): Promise<AiChoices["ollama"]> {
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/tags`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { models?: { name: string }[] };
    return { baseUrl, models: (j.models ?? []).map((m) => m.name) };
  } catch {
    return null;
  }
}

export async function aiChoices(workspaceId: string): Promise<AiChoices> {
  const s = await getSetting<AiSetting | null>(db(), workspaceId, "ai");
  const local = localMode();
  const [status, cc, g, ol] = await Promise.all([
    aiStatus(workspaceId),
    local ? findClaudeCode() : null,
    local ? findGeminiCli() : null,
    findOllama(s?.baseUrl ?? "http://127.0.0.1:11434"),
  ]);
  return {
    local,
    status,
    current: s
      ? { provider: s.provider, last4: s.last4, model: s.model, baseUrl: s.baseUrl }
      : undefined,
    claudeCode: cc ? { version: cc.version } : null,
    geminiCli: g ? { version: g.version, signedIn: g.signedIn } : null,
    ollama: ol,
  };
}

// ---------- streaming (Ask AI, the action window) ----------

export type StreamPart = { t: "text"; d: string } | { t: "status"; d: string };

/** Lines from a child process's stdout, as they arrive. */
async function* procLines(cmd: string, args: string[], cwd: string, timeoutMs: number) {
  const child = spawn(cmd, args, { cwd, env: process.env, stdio: ["ignore", "pipe", "pipe"] });
  const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
  let err = "";
  child.stderr.on("data", (b) => {
    err += String(b);
  });
  let buf = "";
  try {
    for await (const chunk of child.stdout) {
      buf += String(chunk);
      let n = buf.indexOf("\n");
      while (n >= 0) {
        yield buf.slice(0, n);
        buf = buf.slice(n + 1);
        n = buf.indexOf("\n");
      }
    }
    if (buf.trim()) yield buf;
    const code: number | null = await new Promise((r) =>
      child.exitCode !== null ? r(child.exitCode) : child.on("close", r),
    );
    if (code && code !== 0 && err.trim()) throw new Error(err.trim().slice(0, 300));
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null) child.kill("SIGTERM");
  }
}

async function* streamClaudeCode(o: AskOptions): AsyncGenerator<StreamPart> {
  const cc = await findClaudeCode();
  if (!cc) throw new Error("Claude Code isn't installed on this computer.");
  const cwd = join(tmpdir(), "signalyst-ai");
  mkdirSync(cwd, { recursive: true });
  const args = [
    "-p",
    o.prompt,
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--no-session-persistence",
    "--append-system-prompt",
    o.system,
    "--setting-sources",
    "local",
    "--strict-mcp-config",
    "--mcp-config",
    '{"mcpServers":{}}',
    ...(o.web ? ["--allowedTools", "WebSearch,WebFetch"] : []),
    "--disallowedTools",
    "Bash,Edit,Write,NotebookEdit,Read,Glob,Grep,Task,Agent",
  ];
  let wrote = false;
  let gap = false;
  for await (const line of procLines(cc.path, args, cwd, o.timeoutMs ?? 240_000)) {
    let j: {
      type?: string;
      parent_tool_use_id?: string | null;
      event?: {
        type?: string;
        content_block?: { type?: string; name?: string };
        delta?: { type?: string; text?: string };
      };
      is_error?: boolean;
      result?: string;
    };
    try {
      j = JSON.parse(line);
    } catch {
      continue;
    }
    if (j.type === "result" && j.is_error) throw new Error(j.result || "Claude Code failed");
    if (j.type !== "stream_event" || j.parent_tool_use_id) continue;
    const e = j.event;
    if (e?.type === "content_block_start" && e.content_block?.type === "tool_use") {
      gap = wrote;
      yield {
        t: "status",
        d: /fetch/i.test(e.content_block.name ?? "") ? "Reading a page…" : "Searching the web…",
      };
    }
    if (e?.type === "content_block_delta" && e.delta?.type === "text_delta" && e.delta.text) {
      if (gap) {
        yield { t: "text", d: "\n\n" };
        gap = false;
      }
      wrote = true;
      yield { t: "text", d: e.delta.text };
    }
  }
}

async function* streamAnthropic(apiKey: string, o: AskOptions): AsyncGenerator<StreamPart> {
  const client = new Anthropic({ apiKey });
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium" },
    system: o.system,
    messages: [{ role: "user", content: o.prompt }],
    ...(o.web ? { tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 5 }] } : {}),
  } as Anthropic.Beta.MessageCreateParamsStreaming);
  for await (const ev of stream) {
    if (ev.type === "content_block_start" && ev.content_block.type === "server_tool_use")
      yield { t: "status", d: "Searching the web…" };
    if (ev.type === "content_block_delta" && ev.delta.type === "text_delta")
      yield { t: "text", d: ev.delta.text };
  }
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") throw new Error("The model declined this request.");
}

async function* streamGemini(
  apiKey: string,
  model: string,
  o: AskOptions,
): AsyncGenerator<StreamPart> {
  const res = await fetch(
    `${GEMINI_API}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: o.system }] },
        contents: [{ role: "user", parts: [{ text: o.prompt }] }],
        ...(o.web ? { tools: [{ google_search: {} }] } : {}),
      }),
      signal: AbortSignal.timeout(o.timeoutMs ?? 240_000),
    },
  );
  if (!res.ok || !res.body) {
    const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(j.error?.message?.slice(0, 300) ?? `Gemini said ${res.status}`);
  }
  let buf = "";
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buf += Buffer.from(chunk).toString("utf8");
    let n = buf.indexOf("\n");
    while (n >= 0) {
      const line = buf.slice(0, n).trim();
      buf = buf.slice(n + 1);
      n = buf.indexOf("\n");
      if (!line.startsWith("data:")) continue;
      try {
        const j = JSON.parse(line.slice(5)) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
        if (text) yield { t: "text", d: text };
      } catch {
        // partial line
      }
    }
  }
}

async function* streamGeminiCli(o: AskOptions): AsyncGenerator<StreamPart> {
  const g = await findGeminiCli();
  if (!g) throw new Error("Gemini CLI isn't installed on this computer.");
  const cwd = join(tmpdir(), "signalyst-ai");
  mkdirSync(cwd, { recursive: true });
  const prompt = `${o.system}\n\n---\n\n${o.prompt}`;
  let wrote = false;
  try {
    for await (const line of procLines(
      g.path,
      ["-p", prompt, "--output-format", "stream-json"],
      cwd,
      o.timeoutMs ?? 240_000,
    )) {
      let j: {
        type?: string;
        role?: string;
        content?: string;
        tool_name?: string;
        error?: { message?: string };
      };
      try {
        j = JSON.parse(line);
      } catch {
        continue;
      }
      if (j.error?.message) throw new Error(geminiCliHint(j.error.message));
      if (j.type === "tool_use") yield { t: "status", d: "Searching the web…" };
      if (j.type === "message" && j.role === "assistant" && j.content) {
        wrote = true;
        yield { t: "text", d: j.content };
      }
    }
  } catch (err) {
    throw new Error(geminiCliHint(err instanceof Error ? err.message : String(err)));
  }
  if (!wrote) yield { t: "text", d: await askGeminiCli(o) };
}

async function* streamOllama(
  baseUrl: string,
  model: string,
  o: AskOptions,
): AsyncGenerator<StreamPart> {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model,
      stream: true,
      messages: [
        { role: "system", content: o.system },
        { role: "user", content: o.prompt },
      ],
    }),
    signal: AbortSignal.timeout(o.timeoutMs ?? 240_000),
  });
  if (!res.ok || !res.body) throw new Error(`Ollama said ${res.status}`);
  let buf = "";
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buf += Buffer.from(chunk).toString("utf8");
    let n = buf.indexOf("\n");
    while (n >= 0) {
      const line = buf.slice(0, n);
      buf = buf.slice(n + 1);
      n = buf.indexOf("\n");
      try {
        const j = JSON.parse(line) as { message?: { content?: string } };
        if (j.message?.content) yield { t: "text", d: j.message.content };
      } catch {
        // partial line
      }
    }
  }
}

/** Like askAi, but yields text as the model writes it (and what it's doing between). */
export async function* streamAi(workspaceId: string, o: AskOptions): AsyncGenerator<StreamPart> {
  const s = await getSetting<AiSetting | null>(db(), workspaceId, "ai");
  const status = await aiStatus(workspaceId);
  if (!status.ready) throw new NoAiError();
  if (status.provider === "anthropic" && s?.key) {
    const { apiKey } = await decryptJson<{ apiKey: string }>(await key(), s.key);
    yield* streamAnthropic(apiKey, o);
  } else if (status.provider === "gemini" && s?.key) {
    const { apiKey } = await decryptJson<{ apiKey: string }>(await key(), s.key);
    yield* streamGemini(apiKey, s.model ?? "gemini-2.5-pro", o);
  } else if (status.provider === "gemini-cli") yield* streamGeminiCli(o);
  else if (status.provider === "ollama")
    yield* streamOllama(s?.baseUrl ?? "http://127.0.0.1:11434", s?.model ?? "llama3.2", {
      ...o,
      web: false,
    });
  else yield* streamClaudeCode(o);
}
