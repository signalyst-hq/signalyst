#!/usr/bin/env node
/**
 * Signalyst MCP over stdio, for clients that start a local command (Claude Desktop).
 * It forwards each JSON-RPC message to the running Signalyst app's /api/mcp.
 *
 *   SIGNALYST_TOKEN  personal token from Settings → Organization → API tokens (required)
 *   SIGNALYST_URL    where Signalyst runs (default http://127.0.0.1:4500)
 *
 * No dependencies; Node 22+.
 */
import { createInterface } from "node:readline";

const url = `${(process.env.SIGNALYST_URL || "http://127.0.0.1:4500").replace(/\/+$/, "")}/api/mcp`;
const token = process.env.SIGNALYST_TOKEN || "";
if (!token) {
  process.stderr.write(
    "signalyst-mcp: set SIGNALYST_TOKEN (Settings → Organization → API tokens)\n",
  );
  process.exit(1);
}

const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);

async function forward(line) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(msg),
    });
    if (res.status === 202) return;
    const text = await res.text();
    if (!text) return;
    send(JSON.parse(text));
  } catch (err) {
    process.stderr.write(
      `signalyst-mcp: can't reach ${url} (${err?.message ?? err}). Is Signalyst running?\n`,
    );
    if (msg && msg.id !== undefined && msg.id !== null)
      send({
        jsonrpc: "2.0",
        id: msg.id,
        error: { code: -32000, message: "Signalyst is not reachable" },
      });
  }
}

const rl = createInterface({ input: process.stdin });
let chain = Promise.resolve();
rl.on("line", (line) => {
  if (line.trim()) chain = chain.then(() => forward(line));
});
rl.on("close", () => chain.then(() => process.exit(0)));
