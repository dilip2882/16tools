export type ProviderId =
  | "openrouter"
  | "openai"
  | "anthropic"
  | "gemini"
  | "groq"
  | "deepseek"
  | "mistral"
  | "ollama"
  | "lmstudio"
  | "custom"
  | "opencode";

export type ProviderWire = "openai" | "anthropic";

export interface ProviderPreset {
  id: ProviderId;
  label: string;
  baseUrl: string;
  wire: ProviderWire;
  keyHint: string;
  docsUrl: string;
  needsKey: boolean;
  available: boolean;
  models: readonly string[];
  defaultModel: string;
  note?: string;
}

export const PROVIDERS: readonly ProviderPreset[] = [
  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    wire: "openai",
    keyHint: "sk-or-v1-…",
    docsUrl: "https://openrouter.ai/keys",
    needsKey: true,
    available: true,
    models: ["openrouter/free", "meta-llama/llama-3.3-70b-instruct:free", "qwen/qwen3-coder:free"],
    defaultModel: "openrouter/free",
    note: "Free models end in :free and are rate limited; openrouter/free routes among free models.",
  },
  {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    wire: "openai",
    keyHint: "sk-…",
    docsUrl: "https://platform.openai.com/api-keys",
    needsKey: true,
    available: true,
    models: ["gpt-4.1-mini", "gpt-4o-mini", "gpt-4.1"],
    defaultModel: "gpt-4.1-mini",
  },
  {
    id: "anthropic",
    label: "Anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    wire: "anthropic",
    keyHint: "sk-ant-…",
    docsUrl: "https://console.anthropic.com/settings/keys",
    needsKey: true,
    available: true,
    models: ["claude-sonnet-4-5", "claude-haiku-4-5", "claude-opus-4-1"],
    defaultModel: "claude-sonnet-4-5",
    note: "Requests are sent directly from the browser with Anthropic's direct-browser header.",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    wire: "openai",
    keyHint: "AIza…",
    docsUrl: "https://aistudio.google.com/apikey",
    needsKey: true,
    available: true,
    models: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.5-flash-lite"],
    defaultModel: "gemini-2.5-flash",
    note: "Uses Google's OpenAI-compatible endpoint with tools and streaming.",
  },
  {
    id: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    wire: "openai",
    keyHint: "gsk_…",
    docsUrl: "https://console.groq.com/keys",
    needsKey: true,
    available: true,
    models: ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "llama-3.1-8b-instant"],
    defaultModel: "llama-3.3-70b-versatile",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    wire: "openai",
    keyHint: "sk-…",
    docsUrl: "https://platform.deepseek.com/api_keys",
    needsKey: true,
    available: true,
    models: ["deepseek-chat", "deepseek-reasoner"],
    defaultModel: "deepseek-chat",
  },
  {
    id: "mistral",
    label: "Mistral",
    baseUrl: "https://api.mistral.ai/v1",
    wire: "openai",
    keyHint: "…",
    docsUrl: "https://console.mistral.ai/api-keys",
    needsKey: true,
    available: true,
    models: ["mistral-small-latest", "mistral-large-latest", "ministral-8b-latest"],
    defaultModel: "mistral-small-latest",
  },
  {
    id: "ollama",
    label: "Ollama (local)",
    baseUrl: "http://localhost:11434/v1",
    wire: "openai",
    keyHint: "Not needed",
    docsUrl: "https://docs.ollama.com/faq",
    needsKey: false,
    available: true,
    models: ["llama3.2", "qwen2.5:7b", "llama3.1:8b"],
    defaultModel: "llama3.2",
    note: "Set OLLAMA_ORIGINS to include this site and allow local network access when the browser asks.",
  },
  {
    id: "lmstudio",
    label: "LM Studio (local)",
    baseUrl: "http://localhost:1234/v1",
    wire: "openai",
    keyHint: "Not needed",
    docsUrl: "https://lmstudio.ai/docs",
    needsKey: false,
    available: true,
    models: ["qwen2.5-7b-instruct", "llama-3.2-3b-instruct"],
    defaultModel: "qwen2.5-7b-instruct",
    note: "Enable CORS in the local server and allow local network access when the browser asks.",
  },
  {
    id: "custom",
    label: "Custom OpenAI-compatible",
    baseUrl: "",
    wire: "openai",
    keyHint: "Optional API key",
    docsUrl: "https://platform.openai.com/docs/api-reference/chat",
    needsKey: false,
    available: true,
    models: [],
    defaultModel: "",
    note: "Enter any OpenAI-compatible base URL. HTTPS is required except for localhost and 127.0.0.1.",
  },
  {
    id: "opencode",
    label: "OpenCode Console",
    baseUrl: "https://opencode.ai/inference/openai/v1",
    wire: "openai",
    keyHint: "OpenCode API key",
    docsUrl: "https://opencode.ai/docs/console/models/",
    needsKey: true,
    available: false,
    models: [],
    defaultModel: "",
    note: "OpenCode's API refuses browser requests (CORS) today.",
  },
];

const BY_ID = new Map<string, ProviderPreset>();
for (const preset of PROVIDERS) BY_ID.set(preset.id, preset);

export const DEFAULT_PROVIDER: ProviderId = "openrouter";

export function providerPreset(id: string): ProviderPreset | undefined {
  return BY_ID.get(id);
}

export function isProviderId(value: string): value is ProviderId {
  return BY_ID.has(value);
}

export type BaseUrlCheck = { ok: true; url: string } | { ok: false; error: string };

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

/** Normalises a provider base URL; plain HTTP is allowed only for loopback hosts. */
export function normalizeBaseUrl(input: string): BaseUrlCheck {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: "Enter a base URL, such as https://api.example.com/v1." };
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: "Enter a valid base URL, such as https://api.example.com/v1." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return {
      ok: false,
      error: "The base URL must use https (or http for localhost and 127.0.0.1).",
    };
  }
  if (url.protocol === "http:" && !isLoopbackHost(url.hostname)) {
    return { ok: false, error: "The base URL must use https except for localhost and 127.0.0.1." };
  }
  if (url.username.length > 0 || url.password.length > 0) {
    return { ok: false, error: "Remove the username and password from the base URL." };
  }
  if (url.search.length > 0 || url.hash.length > 0) {
    return { ok: false, error: "The base URL must not include a query string or fragment." };
  }
  return { ok: true, url: trimmed.replace(/\/+$/, "") };
}
