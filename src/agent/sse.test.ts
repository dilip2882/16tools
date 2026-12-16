import { describe, expect, test } from "vite-plus/test";

import { parseSse } from "./sse";

function bytesStream(chunks: readonly Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

function textStream(chunks: readonly string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return bytesStream(chunks.map((chunk) => encoder.encode(chunk)));
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<string[]> {
  const payloads: string[] = [];
  for await (const payload of parseSse(stream)) payloads.push(payload);
  return payloads;
}

describe("parseSse", () => {
  test("yields data payloads across chunk splits and CRLF line endings", async () => {
    const payloads = await collect(
      textStream(["data: first\r\n\r", "\ndata: sec", "ond\r\n\r", "\n"]),
    );
    expect(payloads).toEqual(["first", "second"]);
  });

  test("ignores comments and non-data fields, including a colon in the value", async () => {
    const payloads = await collect(
      textStream([
        ": keep-alive\n\n",
        "event: message\nid: 7\nretry: 1000\ndata: hello: world\n\n",
        ": another comment\n",
        "data: done\n\n",
      ]),
    );
    expect(payloads).toEqual(["hello: world", "done"]);
  });

  test("joins multiple data lines with a newline", async () => {
    const payloads = await collect(textStream(["data: line 1\ndata: line 2\n\n"]));
    expect(payloads).toEqual(["line 1\nline 2"]);
  });

  test("stops at [DONE] and ignores anything after it", async () => {
    const payloads = await collect(textStream(["data: one\n\ndata: [DONE]\n\ndata: two\n\n"]));
    expect(payloads).toEqual(["one"]);
  });

  test("flushes a trailing event when the stream ends without a blank line", async () => {
    const payloads = await collect(textStream(["data: last"]));
    expect(payloads).toEqual(["last"]);
  });

  test("decodes UTF-8 split one byte at a time", async () => {
    const bytes = new TextEncoder().encode('data: "héllo 🌍"\n\n');
    const chunks: Uint8Array[] = [];
    for (const byte of bytes) chunks.push(new Uint8Array([byte]));
    const payloads = await collect(bytesStream(chunks));
    expect(payloads).toEqual(['"héllo 🌍"']);
  });
});
