import { describe, expect, test } from "vite-plus/test";

import type { ChatEvent, ChatMessage, ChatStream, StreamChatOptions } from "./chat-client";
import { FileShelf } from "./files";
import {
  MAX_TOOL_RESULT_CHARS,
  runAgent,
  type AgentToolFinishedEvent,
  type AgentUiEvent,
  type RunTool,
  type RunToolRequest,
} from "./loop";

function eventStream(events: readonly ChatEvent[]): AsyncIterable<ChatEvent> {
  return {
    async *[Symbol.asyncIterator]() {
      for (const event of events) yield event;
    },
  };
}

interface ScriptedChat {
  chatStream: ChatStream;
  calls: StreamChatOptions[];
}

function scriptedChat(steps: readonly (readonly ChatEvent[])[]): ScriptedChat {
  const calls: StreamChatOptions[] = [];
  let index = 0;
  const chatStream: ChatStream = (options) => {
    calls.push(options);
    const events = steps[index] ?? [];
    index += 1;
    return eventStream(events);
  };
  return { chatStream, calls };
}

const longRunTool: RunTool = () => ({
  ok: true,
  outputs: [],
  summary: "x".repeat(30_000),
});

const openedRunTool: RunTool = () => ({ opened: true });

function lastToolMessage(messages: readonly ChatMessage[]): string | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role === "tool") return message.content;
  }
  return undefined;
}

function shelfWithPdf(): FileShelf {
  const shelf = new FileShelf();
  shelf.add(new File(["%PDF-1.4"], "report.pdf", { type: "application/pdf" }), "user");
  return shelf;
}

function finishedEvents(events: readonly AgentUiEvent[]): AgentToolFinishedEvent[] {
  const finished: AgentToolFinishedEvent[] = [];
  for (const event of events) {
    if (event.type === "tool_finished") finished.push(event);
  }
  return finished;
}

describe("runAgent", () => {
  test("scripts search_tools, get_tool, run_tool and a final answer", async () => {
    const shelf = shelfWithPdf();
    const requests: RunToolRequest[] = [];
    const runTool: RunTool = async (request) => {
      requests.push(request);
      if (request.action === "run") {
        const handle = shelf.add(
          new File(["out"], "report-compressed.pdf", { type: "application/pdf" }),
          "tool",
          request.name,
        );
        return { ok: true, outputs: [handle], summary: "Compressed report.pdf to 0.1 MB." };
      }
      return { opened: true };
    };
    const { chatStream, calls } = scriptedChat([
      [
        {
          type: "tool_call",
          id: "c1",
          name: "search_tools",
          arguments: '{"query":"compress pdf"}',
        },
        { type: "finish", reason: "tool_calls" },
      ],
      [
        { type: "tool_call", id: "c2", name: "get_tool", arguments: '{"name":"compress_pdf"}' },
        { type: "finish", reason: "tool_calls" },
      ],
      [
        {
          type: "tool_call",
          id: "c3",
          name: "run_tool",
          arguments: '{"name":"compress_pdf","files":["f1"],"options":{"level":"strong"}}',
        },
        { type: "finish", reason: "tool_calls" },
      ],
      [
        { type: "text", delta: "Done: " },
        { type: "text", delta: "compressed." },
        { type: "finish", reason: "stop" },
      ],
    ]);

    const events: AgentUiEvent[] = [];
    const addedMessages = await runAgent({
      client: { provider: "openrouter", apiKey: "sk-test", model: "openrouter/free" },
      userText: "compress my pdf",
      shelf,
      runTool,
      onEvent: (event) => events.push(event),
      chatStream,
    });

    expect(calls).toHaveLength(4);
    const firstSystem = calls[0]?.messages[0];
    expect(firstSystem?.role === "system" && firstSystem.content).toContain(
      'f1 | name="report.pdf"',
    );
    expect(firstSystem?.role === "system" && firstSystem.content).toContain(
      "never invent file ids",
    );
    expect(calls[0]?.messages[1]).toEqual({ role: "user", content: "compress my pdf" });

    const searchResult = lastToolMessage(calls[1]?.messages ?? []);
    expect(searchResult).toContain("compress_pdf");

    const toolDetails = lastToolMessage(calls[2]?.messages ?? []);
    expect(toolDetails).toContain('"name":"compress_pdf"');
    expect(toolDetails).toContain('"schema"');
    expect(toolDetails).toContain('"level"');

    expect(requests).toHaveLength(1);
    const request = requests[0];
    expect(request?.action).toBe("run");
    if (request?.action === "run") {
      expect(request.name).toBe("compress_pdf");
      expect(request.files).toEqual(["f1"]);
      expect(request.options).toMatchObject({
        level: "strong",
        method: "optimize",
        dpi: 150,
        quality: 70,
      });
    }

    const finalSystem = calls[3]?.messages[0];
    expect(finalSystem?.role === "system" && finalSystem.content).toContain(
      'f2 | name="report-compressed.pdf"',
    );
    const runResult = lastToolMessage(calls[3]?.messages ?? []);
    expect(runResult).toContain('"ok":true');
    expect(runResult).toContain("Compressed report.pdf to 0.1 MB.");
    expect(runResult).toContain('"id":"f2"');

    const startedTitles: string[] = [];
    const textDeltas: string[] = [];
    for (const event of events) {
      if (event.type === "tool_started") startedTitles.push(event.title);
      if (event.type === "text_delta") textDeltas.push(event.delta);
    }
    expect(startedTitles).toEqual(["Search tools", "Tool details", "Compress PDF"]);
    expect(textDeltas).toEqual(["Done: ", "compressed."]);

    const finished = finishedEvents(events);
    expect(finished).toHaveLength(3);
    expect(finished[2]?.ok).toBe(true);
    expect(finished[2]?.summary).toBe("Compressed report.pdf to 0.1 MB.");
    expect(finished[2]?.outputs?.[0]?.id).toBe("f2");
    expect(finished[2]?.argsSummary).toContain("strong");
    expect(finished[2]?.target).toEqual({ slug: "compress-pdf", category: "pdf" });
    expect(finished[2]?.fileIds).toEqual(["f1"]);
    expect(events.at(-1)).toEqual({ type: "done", reason: "complete" });
    expect(addedMessages.map((message) => message.role)).toEqual([
      "user",
      "assistant",
      "tool",
      "assistant",
      "tool",
      "assistant",
      "tool",
      "assistant",
    ]);
    expect(addedMessages.at(-1)).toEqual({ role: "assistant", content: "Done: compressed." });
  });

  test("returns option validation problems to the model without running the tool", async () => {
    const shelf = shelfWithPdf();
    let runCalls = 0;
    const runTool: RunTool = () => {
      runCalls += 1;
      return { ok: true, outputs: [], summary: "should not run" };
    };
    const { chatStream, calls } = scriptedChat([
      [
        {
          type: "tool_call",
          id: "c1",
          name: "run_tool",
          arguments: '{"name":"compress_pdf","files":["f1"],"options":{"dpi":999}}',
        },
        { type: "finish", reason: "tool_calls" },
      ],
      [
        { type: "text", delta: "I will fix the options." },
        { type: "finish", reason: "stop" },
      ],
    ]);
    const events: AgentUiEvent[] = [];
    await runAgent({
      client: { provider: "openai", apiKey: "sk-test", model: "gpt-4.1-mini" },
      userText: "compress my pdf at 999 dpi",
      shelf,
      runTool,
      onEvent: (event) => events.push(event),
      chatStream,
    });
    expect(runCalls).toBe(0);
    const finished = finishedEvents(events);
    expect(finished[0]?.ok).toBe(false);
    expect(finished[0]?.error).toContain('Option "dpi" must be at most 300');
    const toolResult = lastToolMessage(calls[1]?.messages ?? []);
    expect(toolResult).toContain('"ok":false');
    expect(toolResult).toContain('Option \\"dpi\\" must be at most 300');
    expect(events.at(-1)).toEqual({ type: "done", reason: "complete" });
  });

  test("returns unknown file ids to the model", async () => {
    const shelf = shelfWithPdf();
    let runCalls = 0;
    const runTool: RunTool = () => {
      runCalls += 1;
      return { ok: true, outputs: [], summary: "should not run" };
    };
    const { chatStream, calls } = scriptedChat([
      [
        {
          type: "tool_call",
          id: "c1",
          name: "run_tool",
          arguments: '{"name":"compress_pdf","files":["f99"]}',
        },
        { type: "finish", reason: "tool_calls" },
      ],
      [
        { type: "text", delta: "Sorry." },
        { type: "finish", reason: "stop" },
      ],
    ]);
    await runAgent({
      client: { provider: "openai", apiKey: "sk-test", model: "gpt-4.1-mini" },
      userText: "compress f99",
      shelf,
      runTool,
      chatStream,
    });
    expect(runCalls).toBe(0);
    expect(lastToolMessage(calls[1]?.messages ?? [])).toContain('Unknown file id \\"f99\\"');
  });

  test("caps long tool results with a head and tail marker", async () => {
    const shelf = shelfWithPdf();
    const { chatStream, calls } = scriptedChat([
      [
        {
          type: "tool_call",
          id: "c1",
          name: "run_tool",
          arguments: '{"name":"compress_pdf","files":["f1"]}',
        },
        { type: "finish", reason: "tool_calls" },
      ],
      [
        { type: "text", delta: "OK" },
        { type: "finish", reason: "stop" },
      ],
    ]);
    await runAgent({
      client: { provider: "openai", apiKey: "sk-test", model: "gpt-4.1-mini" },
      userText: "compress",
      shelf,
      runTool: longRunTool,
      chatStream,
    });
    const content = lastToolMessage(calls[1]?.messages ?? []) ?? "";
    expect(content.length).toBeLessThanOrEqual(MAX_TOOL_RESULT_CHARS);
    expect(content).toContain("characters cut");
    expect(content.startsWith('{"ok":true,"summary":"xxx')).toBe(true);
    expect(content.endsWith('xxx","outputs":[]}')).toBe(true);
  });

  test("open_tool delegates an open request", async () => {
    const shelf = shelfWithPdf();
    const requests: RunToolRequest[] = [];
    const runTool: RunTool = (request) => {
      requests.push(request);
      return { opened: true };
    };
    const { chatStream } = scriptedChat([
      [
        {
          type: "tool_call",
          id: "c1",
          name: "open_tool",
          arguments: '{"name":"compress_pdf","files":["f1"]}',
        },
        { type: "finish", reason: "tool_calls" },
      ],
      [
        { type: "text", delta: "Opened it." },
        { type: "finish", reason: "stop" },
      ],
    ]);
    const events: AgentUiEvent[] = [];
    await runAgent({
      client: { provider: "openai", apiKey: "sk-test", model: "gpt-4.1-mini" },
      userText: "open compress pdf",
      shelf,
      runTool,
      onEvent: (event) => events.push(event),
      chatStream,
    });
    expect(requests).toEqual([
      {
        action: "open",
        name: "compress_pdf",
        files: ["f1"],
        signal: undefined,
      },
    ]);
    const finished = finishedEvents(events);
    expect(finished[0]?.ok).toBe(true);
    expect(finished[0]?.summary).toBe("Opened the tool page.");
  });

  test("does nothing when already aborted", async () => {
    const shelf = shelfWithPdf();
    const controller = new AbortController();
    controller.abort();
    let chatCalls = 0;
    let runCalls = 0;
    const chatStream: ChatStream = () => {
      chatCalls += 1;
      return eventStream([]);
    };
    const runTool: RunTool = () => {
      runCalls += 1;
      return { opened: true };
    };
    const events: AgentUiEvent[] = [];
    await runAgent({
      client: { provider: "openai", apiKey: "sk-test", model: "gpt-4.1-mini" },
      userText: "hello",
      shelf,
      runTool,
      signal: controller.signal,
      onEvent: (event) => events.push(event),
      chatStream,
    });
    expect(chatCalls).toBe(0);
    expect(runCalls).toBe(0);
    expect(events).toEqual([{ type: "done", reason: "aborted" }]);
  });

  test("abort during a tool stops without returning a fake tool result", async () => {
    const shelf = shelfWithPdf();
    const controller = new AbortController();
    const runTool: RunTool = () => {
      controller.abort();
      return { ok: true, outputs: [], summary: "finished anyway" };
    };
    const { chatStream, calls } = scriptedChat([
      [
        {
          type: "tool_call",
          id: "c1",
          name: "run_tool",
          arguments: '{"name":"compress_pdf","files":["f1"]}',
        },
        { type: "finish", reason: "tool_calls" },
      ],
    ]);
    const events: AgentUiEvent[] = [];
    await runAgent({
      client: { provider: "openai", apiKey: "sk-test", model: "gpt-4.1-mini" },
      userText: "compress",
      shelf,
      runTool,
      signal: controller.signal,
      onEvent: (event) => events.push(event),
      chatStream,
    });
    expect(calls).toHaveLength(1);
    expect(finishedEvents(events)).toHaveLength(0);
    expect(events.at(-1)).toEqual({ type: "done", reason: "aborted" });
  });

  test("reports an error event from the provider and stops", async () => {
    const shelf = shelfWithPdf();
    const { chatStream } = scriptedChat([
      [{ type: "error", status: 401, message: "The provider rejected the API key." }],
    ]);
    const events: AgentUiEvent[] = [];
    await runAgent({
      client: { provider: "openai", apiKey: "sk-test", model: "gpt-4.1-mini" },
      userText: "hello",
      shelf,
      runTool: openedRunTool,
      onEvent: (event) => events.push(event),
      chatStream,
    });
    expect(events[0]).toEqual({
      type: "error",
      status: 401,
      message: "The provider rejected the API key.",
    });
    expect(events.at(-1)).toEqual({ type: "done", reason: "error" });
  });

  test("passes prior conversation history and returns only the new messages", async () => {
    const shelf = shelfWithPdf();
    const priorHistory: ChatMessage[] = [
      { role: "user", content: "first question" },
      { role: "assistant", content: "first answer" },
    ];
    const first = scriptedChat([
      [
        { type: "text", delta: "second answer" },
        { type: "finish", reason: "stop" },
      ],
    ]);
    const added = await runAgent({
      client: { provider: "openai", apiKey: "sk-test", model: "gpt-4.1-mini" },
      userText: "second question",
      shelf,
      runTool: openedRunTool,
      history: priorHistory,
      chatStream: first.chatStream,
    });
    expect(first.calls[0]?.messages.slice(1)).toEqual([
      ...priorHistory,
      { role: "user", content: "second question" },
    ]);
    expect(added).toEqual([
      { role: "user", content: "second question" },
      { role: "assistant", content: "second answer" },
    ]);
    expect(priorHistory).toHaveLength(2);

    const second = scriptedChat([
      [
        { type: "text", delta: "third answer" },
        { type: "finish", reason: "stop" },
      ],
    ]);
    const more = await runAgent({
      client: { provider: "openai", apiKey: "sk-test", model: "gpt-4.1-mini" },
      userText: "third question",
      shelf,
      runTool: openedRunTool,
      history: added,
      chatStream: second.chatStream,
    });
    expect(second.calls[0]?.messages.slice(1)).toEqual([
      ...added,
      { role: "user", content: "third question" },
    ]);
    expect(more).toEqual([
      { role: "user", content: "third question" },
      { role: "assistant", content: "third answer" },
    ]);
  });
});
