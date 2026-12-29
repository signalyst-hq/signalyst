/** Tiny markdown for briefs: headings, lists, bold, italic, links, paragraphs. No HTML passes through. */
function inline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*\s][^*]*\*)/g);
  return parts.map((part, i) => {
    const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(part);
    if (link)
      return (
        <a
          // biome-ignore lint/suspicious/noArrayIndexKey: static text
          key={i}
          href={link[2]}
          target="_blank"
          rel="noreferrer"
          className="text-text underline decoration-border underline-offset-2 hover:text-brand"
        >
          {link[1]}
        </a>
      );
    if (part.startsWith("**") && part.endsWith("**"))
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: static text
        <strong key={i} className="font-semibold text-text">
          {part.slice(2, -2)}
        </strong>
      );
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*"))
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: static text
        <em key={i} className="text-text">
          {part.slice(1, -1)}
        </em>
      );
    return part;
  });
}

export function Markdown({ source }: { source: string }) {
  const blocks: React.ReactNode[] = [];
  const lines = source.split("\n");
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(
      <Tag
        key={blocks.length}
        className={`mb-5 flex flex-col gap-2 pl-5 text-[15px] leading-relaxed text-text-2 ${list.ordered ? "list-decimal" : "list-disc"}`}
      >
        {list.items.map((item, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static text
          <li key={i}>{inline(item)}</li>
        ))}
      </Tag>,
    );
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const bullet = /^[-*] (.*)/.exec(line);
    const numbered = /^\d+\. (.*)/.exec(line);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push((bullet ?? numbered)?.[1] ?? "");
      continue;
    }
    flush();
    if (!line.trim()) continue;
    if (line.startsWith("# "))
      blocks.push(
        <h2 key={blocks.length} className="mb-3 text-xl font-semibold tracking-tight">
          {line.slice(2)}
        </h2>,
      );
    else if (line.startsWith("## "))
      blocks.push(
        <h3 key={blocks.length} className="mt-6 mb-2 text-base font-semibold">
          {line.slice(3)}
        </h3>,
      );
    else if (line.startsWith("### "))
      blocks.push(
        <h4 key={blocks.length} className="mt-5 mb-2 text-sm font-semibold tracking-wide uppercase">
          {line.slice(4)}
        </h4>,
      );
    else if (/^_.+_$/.test(line))
      blocks.push(
        <p key={blocks.length} className="mb-3 text-sm text-text-2 italic">
          {line.slice(1, -1)}
        </p>,
      );
    else
      blocks.push(
        <p key={blocks.length} className="mb-4 text-[15px] leading-relaxed text-text-2">
          {inline(line)}
        </p>,
      );
  }
  flush();
  return <div>{blocks}</div>;
}

/** Headline and "What changed" bullets of a brief, for the Overview card. */
export function briefSummary(source: string) {
  const lines = source.split("\n");
  const headline = lines.find((l) => l.startsWith("**"))?.replace(/\*\*/g, "") ?? "";
  const start = lines.findIndex((l) => l.startsWith("## What changed"));
  const bullets: string[] = [];
  for (let i = start + 1; start >= 0 && i < lines.length; i++) {
    const l = lines[i] ?? "";
    if (l.startsWith("## ")) break;
    if (l.startsWith("- ")) bullets.push(l.slice(2));
  }
  const doStart = lines.findIndex((l) => l.startsWith("## What to do"));
  const actions: string[] = [];
  for (let i = doStart + 1; doStart >= 0 && i < lines.length; i++) {
    const l = lines[i] ?? "";
    if (l.startsWith("## ")) break;
    const m = /^\d+\. (.*)/.exec(l);
    if (m?.[1]) actions.push(m[1]);
  }
  return { headline, bullets, actions };
}

export function InlineMarkdown({ text }: { text: string }) {
  return <>{inline(text)}</>;
}
