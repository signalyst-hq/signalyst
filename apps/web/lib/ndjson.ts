import "server-only";
import type { StreamPart } from "@/lib/ai/engine";

/** A streamed reply: one JSON object per line ({t:"text"|"status"|"done"|"error", d}). */
export function ndjson(
  parts: AsyncGenerator<StreamPart>,
  onDone?: (full: string) => Promise<unknown>,
): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(ctrl) {
      const send = (o: unknown) => ctrl.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
      let full = "";
      try {
        for await (const p of parts) {
          if (p.t === "text") full += p.d;
          send(p);
        }
        await onDone?.(full);
        send({ t: "done" });
      } catch (err) {
        send({ t: "error", d: err instanceof Error ? err.message : String(err) });
      } finally {
        ctrl.close();
      }
    },
  });
  return new Response(body, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}
