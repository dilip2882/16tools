const DONE = "[DONE]";

interface SplitLines {
  lines: string[];
  rest: string;
}

function splitLines(buffer: string, final: boolean): SplitLines {
  const lines: string[] = [];
  let start = 0;
  for (let index = 0; index < buffer.length; index += 1) {
    const char = buffer[index];
    if (char === "\n") {
      const raw = buffer.slice(start, index);
      lines.push(raw.endsWith("\r") ? raw.slice(0, -1) : raw);
      start = index + 1;
    } else if (char === "\r") {
      if (index + 1 >= buffer.length && !final) break;
      lines.push(buffer.slice(start, index));
      if (buffer[index + 1] === "\n") index += 1;
      start = index + 1;
    }
  }
  const rest = buffer.slice(start);
  if (final && rest.length > 0) {
    lines.push(rest.endsWith("\r") ? rest.slice(0, -1) : rest);
    return { lines, rest: "" };
  }
  return { lines, rest };
}

/**
 * Reads a server-sent event stream, yielding each event's data payload. Comments and non-data
 * fields are ignored, chunk splits (including CRLF across chunks) are buffered, and `[DONE]`
 * ends the stream.
 */
export async function* parseSse(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<string, void, void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const dataLines: string[] = [];
  let buffer = "";

  const handleLine = (line: string, events: string[]): void => {
    if (line.length === 0) {
      if (dataLines.length === 0) return;
      events.push(dataLines.join("\n"));
      dataLines.length = 0;
      return;
    }
    if (line.startsWith(":")) return;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    if (field !== "data") return;
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    dataLines.push(value);
  };

  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) {
        buffer += decoder.decode();
        const final = splitLines(buffer, true);
        buffer = "";
        const events: string[] = [];
        for (const line of final.lines) handleLine(line, events);
        if (dataLines.length > 0) {
          events.push(dataLines.join("\n"));
          dataLines.length = 0;
        }
        for (const payload of events) {
          if (payload === DONE) return;
          yield payload;
        }
        return;
      }
      buffer += decoder.decode(chunk.value, { stream: true });
      const split = splitLines(buffer, false);
      buffer = split.rest;
      const events: string[] = [];
      for (const line of split.lines) handleLine(line, events);
      for (const payload of events) {
        if (payload === DONE) return;
        yield payload;
      }
    }
  } finally {
    reader.releaseLock();
  }
}
