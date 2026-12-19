"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

/**
 * Markdown for AI answers: headings, lists, quotes, tables, code blocks (with a
 * copy button), links, bold, italic and inline code. No HTML is trusted. Works
 * on half-finished text while an answer streams in: an open code block renders
 * as code until it closes.
 */

function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="group relative my-1 overflow-hidden rounded-lg border border-border bg-muted">
      <div className="flex items-center justify-between border-b border-border px-3 py-1 text-[11px] text-text-2">
        <span>{lang || "text"}</span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(code);
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          }}
          className="inline-flex items-center gap-1 hover:text-text"
        >
          {done ? <Check size={12} /> : <Copy size={12} />} {done ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[12.5px] leading-relaxed whitespace-pre">
        {code}
      </pre>
    </div>
  );
}

const INLINE =
  /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)<>]+[^\s)<>.,;:!?'"]|(?<![*\w])\*[^*\n]+\*(?![*\w]))/g;

export function inlineMd(text: string, keyBase = "") {
  return text.split(INLINE).map((part, k) => {
    const key = `${keyBase}${k}`;
    if (!part) return null;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
      return (
        <code key={key} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      );
    if (
      (part.startsWith("**") && part.endsWith("**")) ||
      (part.startsWith("__") && part.endsWith("__"))
    )
      return (
        <strong key={key} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(part);
    if (link)
      return (
        <a
          key={key}
          href={link[2]}
          target="_blank"
          rel="noreferrer"
          className="text-brand hover:underline"
        >
          {link[1]}
        </a>
      );
    if (/^https?:\/\//.test(part))
      return (
        <a
          key={key}
          href={part}
          target="_blank"
          rel="noreferrer"
          className="break-all text-brand hover:underline"
        >
          {part}
        </a>
      );
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
      return <em key={key}>{part.slice(1, -1)}</em>;
    return part;
  });
}

type Block =
  | { kind: "code"; lang: string; text: string }
  | { kind: "h"; level: number; text: string }
  | { kind: "quote"; lines: string[] }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "table"; rows: string[][] }
  | { kind: "hr" }
  | { kind: "p"; lines: string[] };

function parse(src: string): Block[] {
  const out: Block[] = [];
  const lines = src.replace(/\r/g, "").split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const fence = /^\s*(```|~~~)\s*([\w+-]*)/.exec(line);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !new RegExp(`^\\s*${fence[1]}\\s*$`).test(lines[i] ?? "")) {
        body.push(lines[i] ?? "");
        i++;
      }
      i++; // closing fence (or end of a streaming answer)
      out.push({ kind: "code", lang: fence[2] ?? "", text: body.join("\n") });
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      out.push({ kind: "h", level: h[1]?.length ?? 2, text: h[2] ?? "" });
      i++;
      continue;
    }
    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
      out.push({ kind: "hr" });
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const q: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i] ?? "")) {
        q.push((lines[i] ?? "").replace(/^\s*>\s?/, ""));
        i++;
      }
      out.push({ kind: "quote", lines: q });
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i] ?? "")) {
        const l = lines[i] ?? "";
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(l))
          rows.push(
            l
              .trim()
              .slice(1, -1)
              .split("|")
              .map((c) => c.trim()),
          );
        i++;
      }
      out.push({ kind: "table", rows });
      continue;
    }
    const li = /^\s*(?:[-*•+]|(\d+)[.)])\s+(.*)$/.exec(line);
    if (li) {
      const ordered = Boolean(li[1]);
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^\s*(?:[-*•+]|(\d+)[.)])\s+(.*)$/.exec(lines[i] ?? "");
        if (m && Boolean(m[1]) === ordered) {
          items.push(m[2] ?? "");
          i++;
        } else if (m || !(lines[i] ?? "").trim()) break;
        else if (/^\s{2,}\S/.test(lines[i] ?? "")) {
          items[items.length - 1] += ` ${(lines[i] ?? "").trim()}`;
          i++;
        } else break;
      }
      out.push({ kind: "list", ordered, items });
      continue;
    }
    const p: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() &&
      !/^\s*(```|~~~|#{1,4}\s|>|\|)/.test(lines[i] ?? "") &&
      !/^\s*(?:[-*•+]|\d+[.)])\s+/.test(lines[i] ?? "")
    ) {
      p.push(lines[i] ?? "");
      i++;
    }
    out.push({ kind: "p", lines: p });
  }
  return out;
}

export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const blocks = parse(text);
  return (
    <div className={`flex flex-col gap-2.5 text-sm leading-relaxed ${className}`}>
      {blocks.map((b, i) => {
        const k = `b${i}`;
        switch (b.kind) {
          case "code":
            return <CodeBlock key={k} code={b.text} lang={b.lang} />;
          case "h":
            return b.level <= 2 ? (
              <h3 key={k} className="mt-2 text-[15px] font-semibold">
                {inlineMd(b.text, k)}
              </h3>
            ) : (
              <h4 key={k} className="mt-1 font-semibold">
                {inlineMd(b.text, k)}
              </h4>
            );
          case "hr":
            return <hr key={k} className="border-border" />;
          case "quote":
            return (
              <blockquote key={k} className="border-l-2 border-brand/50 pl-3 text-text-2">
                {b.lines.map((l, j) => (
                  <p key={`${k}${j}`}>{inlineMd(l, `${k}${j}`)}</p>
                ))}
              </blockquote>
            );
          case "list": {
            const Tag = b.ordered ? "ol" : "ul";
            return (
              <Tag
                key={k}
                className={`ml-5 flex flex-col gap-1 ${b.ordered ? "list-decimal" : "list-disc"}`}
              >
                {b.items.map((it, j) => (
                  <li key={`${k}${j}`}>{inlineMd(it, `${k}${j}`)}</li>
                ))}
              </Tag>
            );
          }
          case "table":
            return (
              <div key={k} className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-[13px]">
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr
                        key={`${k}${j}`}
                        className={j === 0 ? "bg-muted font-medium" : "border-t border-border"}
                      >
                        {r.map((c, n) => (
                          <td key={`${k}${j}${n}`} className="px-3 py-1.5">
                            {inlineMd(c, `${k}${j}${n}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          default:
            return (
              <p key={k} className="whitespace-pre-line">
                {inlineMd(b.lines.join("\n"), k)}
              </p>
            );
        }
      })}
    </div>
  );
}
