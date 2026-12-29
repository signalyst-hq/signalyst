import { type ExtraTool, handleRpc, type RpcMessage, verifyToken } from "@signalyst/mcp";
import { type NextRequest, NextResponse } from "next/server";
import { mcpTools } from "@/lib/plugins";
import { db } from "@/lib/server";

/**
 * Signalyst's MCP server over Streamable HTTP (stateless, JSON responses).
 * Auth: "Authorization: Bearer sgl_…", a personal token from Settings → Organization → API tokens.
 * Read-only tools plus update_opportunity_status; nothing here starts a sync.
 */
export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  const who = token ? await verifyToken(db(), token) : null;
  if (!who)
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Missing or invalid token" } },
      { status: 401, headers: { "www-authenticate": 'Bearer realm="signalyst"' } },
    );

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
      { status: 400 },
    );
  }
  const ctx = { db: db(), workspaceId: who.workspaceId };
  const batch = Array.isArray(body);
  const msgs = (batch ? body : [body]) as RpcMessage[];
  const extra = mcpTools() as unknown as ExtraTool[];
  const out = (await Promise.all(msgs.map((m) => handleRpc(m, ctx, extra)))).filter(
    (r) => r !== null,
  );
  if (!out.length) return new NextResponse(null, { status: 202 });
  return NextResponse.json(batch ? out : out[0]);
}

/** No server-to-client stream: this server only answers requests. */
export function GET() {
  return new NextResponse("Method Not Allowed", { status: 405, headers: { allow: "POST" } });
}

export function DELETE() {
  return new NextResponse(null, { status: 405, headers: { allow: "POST" } });
}
