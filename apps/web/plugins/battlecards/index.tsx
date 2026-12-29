import { registerPlugin } from "@signalyst/plugins";
import { requireUser } from "@/lib/auth";
import { projectsList } from "@/lib/server";
import { battlecard, sharedBattlecard } from "./lib";
import { BattlecardsPage } from "./page";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Small, safe Markdown → HTML for the public share page. */
function toHtml(md: string) {
  const inline = (t: string) =>
    esc(t)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noreferrer">$1</a>');
  const out: string[] = [];
  let inList = false;
  for (const line of md.split("\n")) {
    const li = /^- (.*)/.exec(line);
    if (li) {
      if (!inList) out.push("<ul>");
      inList = true;
      out.push(`<li>${inline(li[1] ?? "")}</li>`);
      continue;
    }
    if (inList) out.push("</ul>");
    inList = false;
    if (line.startsWith("# ")) out.push(`<h1>${inline(line.slice(2))}</h1>`);
    else if (line.startsWith("## ")) out.push(`<h2>${inline(line.slice(3))}</h2>`);
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (inList) out.push("</ul>");
  return out.join("\n");
}

registerPlugin({
  id: "battlecards",
  name: "Battlecards",
  nav: [
    {
      path: "/x/battlecards",
      label: "Battlecards",
      hint: "One page per competitor for sales calls",
      icon: "Shield",
      group: "hidden",
      feature: "battlecards",
    },
  ],
  projectPages: [
    { slug: "battlecards", title: "Battlecards", render: BattlecardsPage, feature: "battlecards" },
  ],
  apiRoutes: [
    {
      path: "battlecards/md",
      method: "GET",
      handler: async (req) => {
        await requireUser();
        const u = new URL(req.url);
        const p = (await projectsList()).find((x) => x.id === u.searchParams.get("p"));
        const b = p ? await battlecard(p, u.searchParams.get("c") ?? "") : null;
        if (!b) return new Response("Not found", { status: 404 });
        const name = b.competitor.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        return new Response(b.markdown, {
          headers: {
            "content-type": "text/markdown; charset=utf-8",
            "content-disposition": `attachment; filename="battlecard-${name}.md"`,
          },
        });
      },
    },
    {
      // Public, read-only: anyone with the link (see proxy.ts, /api/x/public/*).
      path: "public/battlecards",
      method: "GET",
      handler: async (_req, { rest }) => {
        const b = await sharedBattlecard(rest[0] ?? "");
        if (!b) return new Response("Not found", { status: 404 });
        const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(b.competitor)} battlecard</title><style>body{font:15px/1.6 system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;color:#111}h1{font-size:26px}h2{font-size:16px;margin-top:28px}a{color:#2563eb}li{margin:4px 0}footer{margin-top:40px;font-size:12px;color:#666}</style></head><body>${toHtml(b.markdown)}<footer>Read-only battlecard made with Signalyst · updated ${esc((b.editedAt ?? b.generatedAt).slice(0, 10))}</footer></body></html>`;
        return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
      },
    },
  ],
});
