import { describe, expect, it } from "vitest";
import { parseSSE } from "./sse";

function stream(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) {
      chunks.forEach((s) => c.enqueue(enc.encode(s)));
      c.close();
    },
  });
}

describe("parseSSE", () => {
  it("parses events split across chunks", async () => {
    const out: unknown[] = [];
    for await (const ev of parseSSE(stream(['data: {"type":"del', 'ta","text":"Hi"}\n\ndata: {"type":"done"}\n\n']))) out.push(ev);
    expect(out).toEqual([{ type: "delta", text: "Hi" }, { type: "done" }]);
  });

  it("ignores comment and empty blocks", async () => {
    const out: unknown[] = [];
    for await (const ev of parseSSE(stream([": ping\n\n", 'data: {"a":1}\n\n']))) out.push(ev);
    expect(out).toEqual([{ a: 1 }]);
  });
});
