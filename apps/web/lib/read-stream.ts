/** Read a streamed AI reply from /api/ai/*: calls back with each part as it lands. */
export async function readStream(
  res: Response,
  on: (p: { t: "text" | "status" | "done" | "error"; d?: string }) => void,
) {
  if (!res.ok || !res.body) {
    on({ t: "error", d: (await res.text().catch(() => "")) || `Request failed (${res.status})` });
    return;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let n = buf.indexOf("\n");
    while (n >= 0) {
      const line = buf.slice(0, n).trim();
      buf = buf.slice(n + 1);
      n = buf.indexOf("\n");
      if (!line) continue;
      try {
        on(JSON.parse(line));
      } catch {
        // ignore a broken line
      }
    }
  }
}
