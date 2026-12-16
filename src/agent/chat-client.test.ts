import { describe, expect, test } from "vite-plus/test";

import { isString } from "@/lib/guards";
import type { JsonValue } from "@/lib/json-value";

import {
  streamChat,
  type ChatEvent,
  type ChatMessage,
  type ChatTool,
  type FetchLike,
} from "./chat-client";
import { isJsonRecord, parseJson } from "./json";

interface CapturedRequest {
  url: string;
  init: RequestInit;
  bodyText: string;
}

interface CapturingFetch {
  fetchImpl: FetchLike;
  requests: CapturedRequest[];
}

function sseBody(chunks: readonly string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

function sseResponse(chunks: readonly string[]): Response {
  return new Response(sseBody(chunks), {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

function sseEvent(event: string, data: JsonValue): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function capturingFetch(chunks: readonly string[]): CapturingFetch {
  const requests: CapturedRequest[] = [];
  const fetchImpl: FetchLike = async (input, init) => {
    requests.push({
      url: input,
      init,
      bodyText: isString(init.body) ? init.body : "",
    });
    return sseResponse(chunks);
  };
  return { fetchImpl, requests };
}

function jsonBody(value: JsonValue): string {
  return JSON.stringify(value) ?? "null";
}

function responseFetch(status: number, body: string): FetchLike {
  return async () => new Response(body, { status });
}

function rejectingFetch(error: Error | DOMException): FetchLike {
  return () => Promise.reject(error);
}

async function collect(iterable: AsyncIterable<ChatEvent>): Promise<ChatEvent[]> {
  const events: ChatEvent[] = [];
  for await (const event of iterable) events.push(event);
  return events;
}

function requestBody(request: CapturedRequest | undefined): Record<string, JsonValue> {
  if (!request) return {};
  const parsed = parseJson(request.bodyText);
  return isJsonRecord(parsed) ? parsed : {};
}

function headerOf(request: CapturedRequest | undefined, name: string): string | null {
  if (!request) return null;
  return new Headers(request.init.headers).get(name);
}

describe("OpenAI adapter", () => {
  const openAiChunks = [
    'data: {"choices":[{"delta":{"content":"Sure"}}]}\n\n',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"search_tools","arguments":"{\\"query\\":"}}]}}]}\n\n',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\\"compress pdf\\"}"}}]}}]}\n\n',
    'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":12,"completion_tokens":5}}\n\n',
    "data: [DONE]\n\n",
  ];

  test("maps chat-completions request and assembles streamed tool-call arguments", async () => {
    const { fetchImpl, requests } = capturingFetch(openAiChunks);
    const messages: ChatMessage[] = [
      { role: "system", content: "You are helpful." },
      { role: "user", content: "Find a PDF tool" },
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "prev", name: "search_tools", arguments: '{"query":"pdf"}' }],
      },
      { role: "tool", toolCallId: "prev", content: '{"results":[]}' },
    ];
    const tools: ChatTool[] = [
      {
        name: "search_tools",
        description: "Search tools",
        parameters: { type: "object", properties: { query: { type: "string" } } },
      },
    ];

    const events = await collect(
      streamChat({
        provider: "openai",
        apiKey: "sk-test-key",
        model: "gpt-4.1-mini",
        messages,
        tools,
        fetchImpl,
      }),
    );

    expect(requests).toHaveLength(1);
    const request = requests[0];
    expect(request?.url).toBe("https://api.openai.com/v1/chat/completions");
    expect(request?.init.method).toBe("POST");
    expect(headerOf(request, "authorization")).toBe("Bearer sk-test-key");
    expect(headerOf(request, "content-type")).toBe("application/json");

    const body = requestBody(request);
    expect(body.model).toBe("gpt-4.1-mini");
    expect(body.stream).toBe(true);
    expect(body.stream_options).toEqual({ include_usage: true });
    expect(body.tool_choice).toBe("auto");
    expect(body.tools).toEqual([
      {
        type: "function",
        function: {
          name: "search_tools",
          description: "Search tools",
          parameters: { type: "object", properties: { query: { type: "string" } } },
        },
      },
    ]);
    expect(body.messages).toEqual([
      { role: "system", content: "You are helpful." },
      { role: "user", content: "Find a PDF tool" },
      {
        role: "assistant",
        content: null,
        tool_calls: [
          {
            id: "prev",
            type: "function",
            function: { name: "search_tools", arguments: '{"query":"pdf"}' },
          },
        ],
      },
      { role: "tool", tool_call_id: "prev", content: '{"results":[]}' },
    ]);

    expect(events).toEqual([
      { type: "text", delta: "Sure" },
      {
        type: "tool_call",
        id: "call_1",
        name: "search_tools",
        arguments: '{"query":"compress pdf"}',
      },
      { type: "finish", reason: "tool_calls", usage: { inputTokens: 12, outputTokens: 5 } },
    ]);
  });

  test("local Ollama needs no key and omits stream_options", async () => {
    const { fetchImpl, requests } = capturingFetch([
      'data: {"choices":[{"delta":{"content":"hi"}}]}\n\n',
      'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n',
      "data: [DONE]\n\n",
    ]);
    const events = await collect(
      streamChat({
        provider: "ollama",
        model: "llama3.2",
        messages: [{ role: "user", content: "hello" }],
        fetchImpl,
      }),
    );
    const request = requests[0];
    expect(request?.url).toBe("http://localhost:11434/v1/chat/completions");
    expect(headerOf(request, "authorization")).toBeNull();
    const body = requestBody(request);
    expect(body.stream_options).toBeUndefined();
    expect(body.tools).toBeUndefined();
    expect(events).toEqual([
      { type: "text", delta: "hi" },
      { type: "finish", reason: "stop" },
    ]);
  });
});

describe("Anthropic adapter", () => {
  test("maps Messages request and assembles tool_use input_json_delta", async () => {
    const chunks = [
      sseEvent("message_start", {
        type: "message_start",
        message: { id: "msg_1", usage: { input_tokens: 21, output_tokens: 1 } },
      }),
      sseEvent("content_block_start", {
        type: "content_block_start",
        index: 0,
        content_block: { type: "text", text: "" },
      }),
      sseEvent("content_block_delta", {
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: "Running " },
      }),
      sseEvent("content_block_start", {
        type: "content_block_start",
        index: 1,
        content_block: { type: "tool_use", id: "toolu_abc", name: "run_tool", input: {} },
      }),
      sseEvent("content_block_delta", {
        type: "content_block_delta",
        index: 1,
        delta: { type: "input_json_delta", partial_json: '{"name":' },
      }),
      sseEvent("content_block_delta", {
        type: "content_block_delta",
        index: 1,
        delta: { type: "input_json_delta", partial_json: '"compress_pdf"}' },
      }),
      sseEvent("content_block_stop", { type: "content_block_stop", index: 1 }),
      sseEvent("message_delta", {
        type: "message_delta",
        delta: { stop_reason: "tool_use" },
        usage: { output_tokens: 9 },
      }),
      sseEvent("message_stop", { type: "message_stop" }),
    ];
    const { fetchImpl, requests } = capturingFetch(chunks);
    const messages: ChatMessage[] = [
      { role: "system", content: "Be brief." },
      { role: "user", content: "Compress the PDF" },
      {
        role: "assistant",
        content: "Working",
        toolCalls: [
          { id: "toolu_1", name: "get_tool", arguments: '{"name":"compress_pdf"}' },
          { id: "toolu_2", name: "run_tool", arguments: '{"name":"compress_pdf","files":["f1"]}' },
        ],
      },
      { role: "tool", toolCallId: "toolu_1", content: '{"schema":{}}' },
      { role: "tool", toolCallId: "toolu_2", content: '{"ok":true}' },
    ];
    const tools: ChatTool[] = [
      {
        name: "run_tool",
        description: "Run a tool",
        parameters: {
          type: "object",
          properties: { name: { type: "string" } },
          required: ["name"],
        },
      },
    ];

    const events = await collect(
      streamChat({
        provider: "anthropic",
        apiKey: "sk-ant-test",
        model: "claude-sonnet-4-5",
        messages,
        tools,
        fetchImpl,
      }),
    );

    const request = requests[0];
    expect(request?.url).toBe("https://api.anthropic.com/v1/messages");
    expect(headerOf(request, "x-api-key")).toBe("sk-ant-test");
    expect(headerOf(request, "anthropic-version")).toBe("2023-06-01");
    expect(headerOf(request, "anthropic-dangerous-direct-browser-access")).toBe("true");
    expect(headerOf(request, "authorization")).toBeNull();

    const body = requestBody(request);
    expect(body.model).toBe("claude-sonnet-4-5");
    expect(body.max_tokens).toBe(4096);
    expect(body.stream).toBe(true);
    expect(body.system).toBe("Be brief.");
    expect(body.tools).toEqual([
      {
        name: "run_tool",
        description: "Run a tool",
        input_schema: {
          type: "object",
          properties: { name: { type: "string" } },
          required: ["name"],
        },
      },
    ]);
    expect(body.messages).toEqual([
      { role: "user", content: [{ type: "text", text: "Compress the PDF" }] },
      {
        role: "assistant",
        content: [
          { type: "text", text: "Working" },
          {
            type: "tool_use",
            id: "toolu_1",
            name: "get_tool",
            input: { name: "compress_pdf" },
          },
          {
            type: "tool_use",
            id: "toolu_2",
            name: "run_tool",
            input: { name: "compress_pdf", files: ["f1"] },
          },
        ],
      },
      {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "toolu_1", content: '{"schema":{}}' },
          { type: "tool_result", tool_use_id: "toolu_2", content: '{"ok":true}' },
        ],
      },
    ]);

    expect(events).toEqual([
      { type: "text", delta: "Running " },
      {
        type: "tool_call",
        id: "toolu_abc",
        name: "run_tool",
        arguments: '{"name":"compress_pdf"}',
      },
      { type: "finish", reason: "tool_calls", usage: { inputTokens: 21, outputTokens: 9 } },
    ]);
  });
});

describe("errors and validation", () => {
  const baseMessages: ChatMessage[] = [{ role: "user", content: "hi" }];

  test("maps 401 to a plain message without the key", async () => {
    const fetchImpl = responseFetch(401, jsonBody({ error: { message: "bad key sk-secret" } }));
    const events = await collect(
      streamChat({
        provider: "openai",
        apiKey: "sk-secret",
        model: "gpt-4.1-mini",
        messages: baseMessages,
        fetchImpl,
      }),
    );
    expect(events).toEqual([
      {
        type: "error",
        status: 401,
        message: "The provider rejected the API key (HTTP 401). Check the key in settings.",
      },
    ]);
  });

  test("maps 429 to a plain rate-limit message", async () => {
    const fetchImpl = responseFetch(429, "slow down");
    const events = await collect(
      streamChat({
        provider: "openai",
        apiKey: "sk-test",
        model: "gpt-4.1-mini",
        messages: baseMessages,
        fetchImpl,
      }),
    );
    expect(events).toEqual([
      {
        type: "error",
        status: 429,
        message:
          "The provider rate limit was reached (HTTP 429). Wait a moment or try another model.",
      },
    ]);
  });

  test("maps a fetch TypeError to a CORS-aware message", async () => {
    const fetchImpl = rejectingFetch(new TypeError("Failed to fetch"));
    const events = await collect(
      streamChat({
        provider: "openai",
        apiKey: "sk-test",
        model: "gpt-4.1-mini",
        messages: baseMessages,
        fetchImpl,
      }),
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "error", message: expect.stringContaining("CORS") });
  });

  test("redacts the key from provider error details", async () => {
    const fetchImpl = responseFetch(
      400,
      jsonBody({ error: { message: "Key sk-secret-123 is not valid" } }),
    );
    const events = await collect(
      streamChat({
        provider: "openai",
        apiKey: "sk-secret-123",
        model: "gpt-4.1-mini",
        messages: baseMessages,
        fetchImpl,
      }),
    );
    expect(events).toEqual([
      {
        type: "error",
        status: 400,
        message: "The provider rejected the request (HTTP 400). Key [redacted] is not valid",
      },
    ]);
  });

  test("rejects a non-https custom base URL before fetching", async () => {
    let called = false;
    const fetchImpl: FetchLike = async () => {
      called = true;
      return sseResponse([]);
    };
    const events = await collect(
      streamChat({
        provider: "custom",
        baseUrl: "http://example.com/v1",
        model: "local-model",
        messages: baseMessages,
        fetchImpl,
      }),
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "error",
      message: expect.stringContaining("https"),
    });
    expect(called).toBe(false);
  });

  test("requires an API key for a keyed provider", async () => {
    let called = false;
    const fetchImpl: FetchLike = async () => {
      called = true;
      return sseResponse([]);
    };
    const events = await collect(
      streamChat({
        provider: "openai",
        apiKey: "   ",
        model: "gpt-4.1-mini",
        messages: baseMessages,
        fetchImpl,
      }),
    );
    expect(events[0]).toMatchObject({ type: "error", message: expect.stringContaining("API key") });
    expect(called).toBe(false);
  });

  test("stops quietly when aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = rejectingFetch(new DOMException("Aborted", "AbortError"));
    const events = await collect(
      streamChat({
        provider: "openai",
        apiKey: "sk-test",
        model: "gpt-4.1-mini",
        messages: baseMessages,
        signal: controller.signal,
        fetchImpl,
      }),
    );
    expect(events).toEqual([]);
  });
});
