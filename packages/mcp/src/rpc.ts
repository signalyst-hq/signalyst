import { type Ctx, callTool, TOOLS, ToolError } from "./tools";

/** A tool from a plugin: same shape as the core ones. */
export interface ExtraTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  readOnly: boolean;
  run: (ctx: Ctx, args: Record<string, unknown>) => Promise<unknown>;
}

/**
 * A small, stateless MCP server over JSON-RPC: initialize, tools/list, tools/call,
 * ping. Used by the app's /api/mcp route (Streamable HTTP, JSON responses) and,
 * through it, by the stdio bridge in bin/.
 */

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

export interface RpcMessage {
  jsonrpc: "2.0";
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const ok = (id: RpcMessage["id"], result: unknown) => ({
  jsonrpc: "2.0" as const,
  id: id ?? null,
  result,
});
const fail = (id: RpcMessage["id"], code: number, message: string) => ({
  jsonrpc: "2.0" as const,
  id: id ?? null,
  error: { code, message },
});

/** Answers one message; notifications (no id) get null. */
export async function handleRpc(msg: RpcMessage, ctx: Ctx, extra: ExtraTool[] = []) {
  const all = [...TOOLS, ...extra.filter((e) => !TOOLS.some((t) => t.name === e.name))];
  const isNote = msg.id === undefined || msg.id === null;
  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion ?? "");
      return ok(msg.id, {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "signalyst", version: "0.1.0" },
        instructions:
          "Signalyst analytics for this workspace. Start with list_projects, then get_project_overview or list_opportunities. Only update_opportunity_status writes. Nothing here triggers a sync.",
      });
    }
    case "ping":
      return ok(msg.id, {});
    case "tools/list":
      return ok(msg.id, {
        tools: all.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
          annotations: { readOnlyHint: t.readOnly, openWorldHint: false },
        })),
      });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      const args = (msg.params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const plug = extra.find((e) => e.name === name);
        const result = plug ? await plug.run(ctx, args) : await callTool(ctx, name, args);
        return ok(msg.id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 1) }],
          structuredContent: Array.isArray(result) ? { items: result } : result,
        });
      } catch (err) {
        if (err instanceof ToolError)
          return ok(msg.id, { content: [{ type: "text", text: err.message }], isError: true });
        console.error("[signalyst] mcp tool", name, err);
        return ok(msg.id, { content: [{ type: "text", text: "Tool failed." }], isError: true });
      }
    }
    default:
      if (isNote) return null;
      return fail(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}
