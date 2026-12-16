import { isFiniteNumber, isString } from "@/lib/guards";
import type { JsonValue } from "@/lib/json-value";

import { isJsonArray, isJsonRecord, jsonProp, jsonText, parseJson } from "./json";
import { normalizeBaseUrl, providerPreset, type ProviderId, type ProviderWire } from "./providers";
import { parseSse } from "./sse";

export interface ToolCall {
  id: string;
  name: string;
  arguments: string;
}

export interface SystemMessage {
  role: "system";
  content: string;
}

export interface UserMessage {
  role: "user";
  content: string;
}

export interface AssistantMessage {
  role: "assistant";
  content: string;
  toolCalls?: ToolCall[];
}

export interface ToolMessage {
  role: "tool";
  toolCallId: string;
  content: string;
}

export type ChatMessage = SystemMessage | UserMessage | AssistantMessage | ToolMessage;

export interface ChatTool {
  name: string;
  description: string;
  parameters: JsonValue;
}

export interface ChatUsage {
  inputTokens: number;
  outputTokens: number;
}

export type FinishReason = "stop" | "length" | "tool_calls" | "content_filter" | "other";

export interface ChatTextEvent {
  type: "text";
  delta: string;
}

export interface ChatToolCallEvent {
  type: "tool_call";
  id: string;
  name: string;
  arguments: string;
}

export interface ChatFinishEvent {
  type: "finish";
  reason: FinishReason;
  usage?: ChatUsage;
}

export interface ChatErrorEvent {
  type: "error";
  status?: number;
  message: string;
}

export type ChatEvent = ChatTextEvent | ChatToolCallEvent | ChatFinishEvent | ChatErrorEvent;

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type ChatStream = (options: StreamChatOptions) => AsyncIterable<ChatEvent>;

export interface StreamChatOptions {
  provider: ProviderId;
  apiKey?: string;
  model: string;
  baseUrl?: string;
  messages: readonly ChatMessage[];
  tools?: readonly ChatTool[];
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
}

interface PendingToolCall {
  id: string;
  name: string;
  arguments: string;
}

interface PendingAnthropicBlock extends PendingToolCall {
  initialInput: string;
}

interface AnthropicMessage {
  role: "user" | "assistant";
  blocks: JsonValue[];
}

interface AnthropicTranslation {
  system: string;
  converted: JsonValue[];
}

interface OpenAiBody {
  model: string;
  messages: JsonValue[];
  stream: boolean;
  tools?: JsonValue[];
  tool_choice?: string;
  stream_options?: { include_usage: boolean };
}

interface AnthropicBody {
  model: string;
  max_tokens: number;
  messages: JsonValue[];
  stream: boolean;
  system?: string;
  tools?: JsonValue[];
}

const ANTHROPIC_MAX_TOKENS = 4096;
const USAGE_STREAM_PROVIDERS = new Set<ProviderId>(["openai", "openrouter", "groq", "deepseek"]);

function endpoint(baseUrl: string, path: string): string {
  return baseUrl.endsWith(path) ? baseUrl : `${baseUrl}${path}`;
}

function redact(text: string, secret: string): string {
  return secret.length > 0 ? text.replaceAll(secret, "[redacted]") : text;
}

function extractErrorMessage(value: JsonValue | undefined): string {
  if (isString(value)) return value.trim().slice(0, 300);
  if (!isJsonRecord(value)) return "";
  const message = value.message;
  if (isString(message)) return message.trim().slice(0, 300);
  const nested = value.error;
  if (isString(nested)) return nested.trim().slice(0, 300);
  if (isJsonRecord(nested) && isString(nested.message)) return nested.message.trim().slice(0, 300);
  return "";
}

function mapOpenAiFinish(value: string): FinishReason {
  if (value === "tool_calls" || value === "function_call") return "tool_calls";
  if (value === "length") return "length";
  if (value === "content_filter") return "content_filter";
  if (value === "stop") return "stop";
  return "other";
}

function mapAnthropicStop(value: string): FinishReason {
  if (value === "tool_use") return "tool_calls";
  if (value === "max_tokens") return "length";
  if (value === "refusal") return "content_filter";
  if (value === "end_turn" || value === "stop_sequence") return "stop";
  return "other";
}

function readOpenAiUsage(value: JsonValue | undefined): ChatUsage | undefined {
  if (!isJsonRecord(value)) return undefined;
  const input = value.prompt_tokens;
  const output = value.completion_tokens;
  if (!isFiniteNumber(input) && !isFiniteNumber(output)) return undefined;
  return {
    inputTokens: isFiniteNumber(input) ? input : 0,
    outputTokens: isFiniteNumber(output) ? output : 0,
  };
}

function openAiMessages(messages: readonly ChatMessage[]): JsonValue[] {
  const result: JsonValue[] = [];
  for (const message of messages) {
    if (message.role === "system" || message.role === "user") {
      result.push({ role: message.role, content: message.content });
      continue;
    }
    if (message.role === "tool") {
      result.push({
        role: "tool",
        tool_call_id: message.toolCallId,
        content: message.content,
      });
      continue;
    }
    const content: JsonValue = message.content.length > 0 ? message.content : null;
    const calls = message.toolCalls ?? [];
    if (calls.length === 0) {
      result.push({ role: "assistant", content });
      continue;
    }
    const mapped: JsonValue[] = [];
    for (const call of calls) {
      mapped.push({
        id: call.id,
        type: "function",
        function: { name: call.name, arguments: call.arguments },
      });
    }
    result.push({ role: "assistant", content, tool_calls: mapped });
  }
  return result;
}

function openAiTools(tools: readonly ChatTool[]): JsonValue[] {
  const result: JsonValue[] = [];
  for (const tool of tools) {
    result.push({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    });
  }
  return result;
}

function buildOpenAiBody(
  model: string,
  messages: readonly ChatMessage[],
  tools: readonly ChatTool[],
  includeUsage: boolean,
): OpenAiBody {
  const body: OpenAiBody = {
    model,
    messages: openAiMessages(messages),
    stream: true,
  };
  if (tools.length > 0) {
    body.tools = openAiTools(tools);
    body.tool_choice = "auto";
  }
  if (includeUsage) body.stream_options = { include_usage: true };
  return body;
}

function argumentsObject(text: string): Record<string, JsonValue> {
  const parsed = parseJson(text);
  return isJsonRecord(parsed) ? parsed : {};
}

function pushAnthropicBlocks(
  list: AnthropicMessage[],
  role: "user" | "assistant",
  blocks: JsonValue[],
): void {
  if (blocks.length === 0) return;
  const last = list.at(-1);
  if (last && last.role === role) {
    last.blocks.push(...blocks);
    return;
  }
  list.push({ role, blocks });
}

function anthropicMessages(messages: readonly ChatMessage[]): AnthropicTranslation {
  const systemParts: string[] = [];
  const list: AnthropicMessage[] = [];
  for (const message of messages) {
    switch (message.role) {
      case "system":
        systemParts.push(message.content);
        break;
      case "user":
        pushAnthropicBlocks(list, "user", [{ type: "text", text: message.content }]);
        break;
      case "assistant": {
        const blocks: JsonValue[] = [];
        if (message.content.length > 0) blocks.push({ type: "text", text: message.content });
        const calls = message.toolCalls ?? [];
        for (const call of calls) {
          blocks.push({
            type: "tool_use",
            id: call.id,
            name: call.name,
            input: argumentsObject(call.arguments),
          });
        }
        pushAnthropicBlocks(list, "assistant", blocks);
        break;
      }
      case "tool":
        pushAnthropicBlocks(list, "user", [
          {
            type: "tool_result",
            tool_use_id: message.toolCallId,
            content: message.content,
          },
        ]);
        break;
    }
  }
  const converted: JsonValue[] = [];
  for (const entry of list) converted.push({ role: entry.role, content: entry.blocks });
  return { system: systemParts.join("\n\n"), converted };
}

function buildAnthropicBody(
  model: string,
  messages: readonly ChatMessage[],
  tools: readonly ChatTool[],
): AnthropicBody {
  const translated = anthropicMessages(messages);
  const body: AnthropicBody = {
    model,
    max_tokens: ANTHROPIC_MAX_TOKENS,
    messages: translated.converted,
    stream: true,
  };
  if (translated.system.length > 0) body.system = translated.system;
  if (tools.length > 0) {
    const mapped: JsonValue[] = [];
    for (const tool of tools) {
      mapped.push({
        name: tool.name,
        description: tool.description,
        input_schema: tool.parameters,
      });
    }
    body.tools = mapped;
  }
  return body;
}

async function* parseOpenAiStream(stream: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const pending = new Map<number, PendingToolCall>();
  let finishReason: FinishReason = "other";
  let usage: ChatUsage | undefined;

  for await (const data of parseSse(stream)) {
    if (data.trim().length === 0) continue;
    const parsed = parseJson(data);
    if (!isJsonRecord(parsed)) {
      yield { type: "error", message: "The provider sent a response this page could not read." };
      return;
    }
    const errorValue = parsed.error;
    if (errorValue !== undefined && errorValue !== null) {
      const message = extractErrorMessage(errorValue);
      yield {
        type: "error",
        message: message.length > 0 ? message : "The provider reported an error.",
      };
      return;
    }
    const nextUsage = readOpenAiUsage(parsed.usage);
    if (nextUsage) usage = nextUsage;
    const choices = parsed.choices;
    if (!isJsonArray(choices)) continue;
    for (const choice of choices) {
      if (!isJsonRecord(choice)) continue;
      const delta = choice.delta;
      if (isJsonRecord(delta)) {
        const content = delta.content;
        if (isString(content) && content.length > 0) {
          yield { type: "text", delta: content };
        }
        const rawCalls = delta.tool_calls;
        if (isJsonArray(rawCalls)) {
          for (const rawCall of rawCalls) {
            if (!isJsonRecord(rawCall)) continue;
            const indexValue = rawCall.index;
            const index = isFiniteNumber(indexValue) ? indexValue : 0;
            let entry = pending.get(index);
            if (!entry) {
              entry = { id: "", name: "", arguments: "" };
              pending.set(index, entry);
            }
            const id = rawCall.id;
            if (isString(id) && id.length > 0) entry.id = id;
            const fn = rawCall.function;
            if (isJsonRecord(fn)) {
              const name = fn.name;
              if (isString(name) && name.length > 0) entry.name = name;
              const args = fn.arguments;
              if (isString(args)) entry.arguments += args;
            }
          }
        }
      }
      const finish = choice.finish_reason;
      if (isString(finish) && finish.length > 0) finishReason = mapOpenAiFinish(finish);
    }
  }

  const entries = [...pending.entries()].toSorted((left, right) => left[0] - right[0]);
  let toolCount = 0;
  for (const [index, call] of entries) {
    if (call.name.length === 0) continue;
    toolCount += 1;
    yield {
      type: "tool_call",
      id: call.id.length > 0 ? call.id : `call_${index}`,
      name: call.name,
      arguments: call.arguments,
    };
  }
  const reason: FinishReason = toolCount > 0 ? "tool_calls" : finishReason;
  yield usage ? { type: "finish", reason, usage } : { type: "finish", reason };
}

async function* parseAnthropicStream(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<ChatEvent> {
  const blocks = new Map<number, PendingAnthropicBlock>();
  let inputTokens = 0;
  let outputTokens = 0;
  let hasUsage = false;
  let stopReason: FinishReason = "other";

  for await (const data of parseSse(stream)) {
    if (data.trim().length === 0) continue;
    const parsed = parseJson(data);
    if (!isJsonRecord(parsed)) {
      yield { type: "error", message: "The provider sent a response this page could not read." };
      return;
    }
    const eventType = parsed.type;
    if (!isString(eventType)) continue;
    if (eventType === "error") {
      const message = extractErrorMessage(parsed.error);
      yield {
        type: "error",
        message: message.length > 0 ? message : "The provider reported an error.",
      };
      return;
    }
    if (eventType === "message_start") {
      const input = jsonProp(jsonProp(parsed.message, "usage"), "input_tokens");
      if (isFiniteNumber(input)) {
        inputTokens = input;
        hasUsage = true;
      }
      continue;
    }
    if (eventType === "content_block_start") {
      const index = parsed.index;
      const block = parsed.content_block;
      if (!isFiniteNumber(index) || !isJsonRecord(block)) continue;
      if (block.type !== "tool_use") continue;
      const id = isString(block.id) ? block.id : `tool_${index}`;
      const name = isString(block.name) ? block.name : "";
      const input = block.input;
      const initialInput =
        isJsonRecord(input) && Object.keys(input).length > 0 ? jsonText(input) : "";
      blocks.set(index, { id, name, arguments: "", initialInput });
      continue;
    }
    if (eventType === "content_block_delta") {
      const index = parsed.index;
      const delta = parsed.delta;
      if (!isFiniteNumber(index) || !isJsonRecord(delta)) continue;
      if (delta.type === "text_delta" && isString(delta.text) && delta.text.length > 0) {
        yield { type: "text", delta: delta.text };
      } else if (delta.type === "input_json_delta" && isString(delta.partial_json)) {
        const entry = blocks.get(index);
        if (entry) entry.arguments += delta.partial_json;
      }
      continue;
    }
    if (eventType === "message_delta") {
      const reason = jsonProp(parsed.delta, "stop_reason");
      if (isString(reason) && reason.length > 0) stopReason = mapAnthropicStop(reason);
      const usage = parsed.usage;
      const output = jsonProp(usage, "output_tokens");
      if (isFiniteNumber(output)) {
        outputTokens = output;
        hasUsage = true;
      }
      const input = jsonProp(usage, "input_tokens");
      if (isFiniteNumber(input)) {
        inputTokens = input;
        hasUsage = true;
      }
    }
  }

  const entries = [...blocks.entries()].toSorted((left, right) => left[0] - right[0]);
  let toolCount = 0;
  for (const [, block] of entries) {
    if (block.name.length === 0) continue;
    toolCount += 1;
    let args = block.arguments;
    if (args.length === 0) args = block.initialInput.length > 0 ? block.initialInput : "{}";
    yield { type: "tool_call", id: block.id, name: block.name, arguments: args };
  }
  const reason: FinishReason = toolCount > 0 ? "tool_calls" : stopReason;
  yield hasUsage
    ? { type: "finish", reason, usage: { inputTokens, outputTokens } }
    : { type: "finish", reason };
}

async function responseDetail(response: Response): Promise<string> {
  try {
    const text = await response.text();
    if (text.trim().length === 0) return "";
    const parsed = parseJson(text);
    if (isJsonRecord(parsed)) {
      const extracted = extractErrorMessage(parsed.error);
      if (extracted.length > 0) return extracted;
      if (isString(parsed.message)) return parsed.message.trim().slice(0, 300);
    }
    return text.trim().slice(0, 300);
  } catch {
    return "";
  }
}

function httpErrorMessage(status: number, detail: string): string {
  if (status === 401) {
    return "The provider rejected the API key (HTTP 401). Check the key in settings.";
  }
  if (status === 403) {
    return "The provider refused the request (HTTP 403). Check that the key can use this model.";
  }
  if (status === 429) {
    return "The provider rate limit was reached (HTTP 429). Wait a moment or try another model.";
  }
  if (status >= 500) return `The provider had a server error (HTTP ${status}). Try again.`;
  const suffix = detail.trim().length > 0 ? ` ${detail.trim()}` : "";
  return `The provider rejected the request (HTTP ${status}).${suffix}`;
}

function networkError(): ChatErrorEvent {
  return {
    type: "error",
    message:
      "Could not reach the provider. Check your connection, the base URL, and that the provider allows browser requests (CORS).",
  };
}

export async function* streamChat(options: StreamChatOptions): AsyncGenerator<ChatEvent> {
  const preset = providerPreset(options.provider);
  if (!preset) {
    yield { type: "error", message: "Choose a provider in settings." };
    return;
  }
  if (!preset.available) {
    yield {
      type: "error",
      message: `${preset.label} is not available yet. ${preset.note ?? ""}`.trim(),
    };
    return;
  }
  const model = options.model.trim();
  if (model.length === 0) {
    yield { type: "error", message: "Choose a model in settings." };
    return;
  }
  const override = options.baseUrl?.trim() ?? "";
  const baseCheck = normalizeBaseUrl(override.length > 0 ? override : preset.baseUrl);
  if (!baseCheck.ok) {
    yield { type: "error", message: baseCheck.error };
    return;
  }
  const apiKey = options.apiKey?.trim() ?? "";
  if (preset.needsKey && apiKey.length === 0) {
    yield { type: "error", message: `Enter your ${preset.label} API key in settings.` };
    return;
  }

  const wire: ProviderWire = preset.wire;
  const headers = new Headers();
  headers.set("content-type", "application/json");
  if (wire === "anthropic") {
    headers.set("anthropic-version", "2023-06-01");
    headers.set("anthropic-dangerous-direct-browser-access", "true");
    if (apiKey.length > 0) headers.set("x-api-key", apiKey);
  } else if (apiKey.length > 0) {
    headers.set("authorization", `Bearer ${apiKey}`);
  }

  const tools = options.tools ?? [];
  let url: string;
  let body: OpenAiBody | AnthropicBody;
  if (wire === "anthropic") {
    url = endpoint(baseCheck.url, "/messages");
    body = buildAnthropicBody(model, options.messages, tools);
  } else {
    url = endpoint(baseCheck.url, "/chat/completions");
    body = buildOpenAiBody(model, options.messages, tools, USAGE_STREAM_PROVIDERS.has(preset.id));
  }

  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body) ?? "{}",
      signal: options.signal,
    });
  } catch (error) {
    const aborted =
      options.signal?.aborted === true ||
      (error instanceof Error && error.name === "AbortError") ||
      (error instanceof DOMException && error.name === "AbortError");
    if (aborted) return;
    if (error instanceof TypeError) {
      yield networkError();
      return;
    }
    const detail = error instanceof Error || error instanceof DOMException ? error.message : "";
    const safe = redact(detail, apiKey).trim();
    yield {
      type: "error",
      message:
        safe.length > 0
          ? `The request to the provider failed: ${safe}`
          : "The request to the provider failed.",
    };
    return;
  }

  if (!response.ok) {
    const detail = redact(await responseDetail(response), apiKey);
    if (options.signal?.aborted === true) return;
    yield {
      type: "error",
      status: response.status,
      message: httpErrorMessage(response.status, detail),
    };
    return;
  }
  if (!response.body) {
    yield { type: "error", message: "The provider returned an empty response." };
    return;
  }

  try {
    if (wire === "anthropic") yield* parseAnthropicStream(response.body);
    else yield* parseOpenAiStream(response.body);
  } catch (error) {
    const aborted =
      options.signal?.aborted === true ||
      (error instanceof Error && error.name === "AbortError") ||
      (error instanceof DOMException && error.name === "AbortError");
    if (aborted) return;
    if (error instanceof TypeError) {
      yield {
        type: "error",
        message: "The connection to the provider was interrupted. Try again.",
      };
      return;
    }
    const detail = error instanceof Error || error instanceof DOMException ? error.message : "";
    const safe = redact(detail, apiKey).trim();
    yield {
      type: "error",
      message:
        safe.length > 0
          ? `The provider stream stopped unexpectedly: ${safe}`
          : "The provider stream stopped unexpectedly.",
    };
  }
}
