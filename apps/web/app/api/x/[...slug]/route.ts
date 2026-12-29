import { NextResponse } from "next/server";
import { apiRoute } from "@/lib/plugins";

/**
 * API routes added by plugins: /api/x/<path>. The session-cookie check in
 * proxy.ts still applies; a plugin handler can check more (roles, tokens).
 */
async function handle(req: Request, ctx: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await ctx.params;
  const path = slug.join("/");
  const route = apiRoute(req.method, path);
  if (!route) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rest = slug.slice(route.path.split("/").length);
  return route.handler(req, { rest });
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
