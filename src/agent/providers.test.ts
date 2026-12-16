import { describe, expect, test } from "vite-plus/test";

import { normalizeBaseUrl, PROVIDERS, providerPreset } from "./providers";

describe("providers", () => {
  test("lists the expected presets and marks OpenCode unavailable", () => {
    const ids = PROVIDERS.map((preset) => preset.id);
    expect(ids).toEqual([
      "openrouter",
      "openai",
      "anthropic",
      "gemini",
      "groq",
      "deepseek",
      "mistral",
      "ollama",
      "lmstudio",
      "custom",
      "opencode",
    ]);
    const opencode = providerPreset("opencode");
    expect(opencode?.available).toBe(false);
    expect(opencode?.note).toContain("CORS");
  });

  test("uses a free tool-capable default model for OpenRouter", () => {
    const openrouter = providerPreset("openrouter");
    expect(openrouter?.defaultModel).toBe("openrouter/free");
    expect(openrouter?.note).toContain(":free");
  });

  test("Anthropic uses the Messages wire and Gemini uses its OpenAI-compatible endpoint", () => {
    expect(providerPreset("anthropic")?.wire).toBe("anthropic");
    expect(providerPreset("gemini")?.wire).toBe("openai");
    expect(providerPreset("gemini")?.baseUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai",
    );
    expect(providerPreset("ollama")?.needsKey).toBe(false);
  });

  test("normalizeBaseUrl requires https except for loopback hosts", () => {
    expect(normalizeBaseUrl("https://api.example.com/v1/")).toEqual({
      ok: true,
      url: "https://api.example.com/v1",
    });
    expect(normalizeBaseUrl("http://localhost:11434/v1/")).toEqual({
      ok: true,
      url: "http://localhost:11434/v1",
    });
    expect(normalizeBaseUrl("http://127.0.0.1:1234/v1")).toEqual({
      ok: true,
      url: "http://127.0.0.1:1234/v1",
    });
    expect(normalizeBaseUrl("http://api.example.com/v1")).toMatchObject({ ok: false });
    expect(normalizeBaseUrl("file:///tmp/model")).toMatchObject({ ok: false });
    expect(normalizeBaseUrl("https://user:pass@api.example.com/v1")).toMatchObject({ ok: false });
    expect(normalizeBaseUrl("https://api.example.com/v1?x=1")).toMatchObject({ ok: false });
    expect(normalizeBaseUrl("")).toMatchObject({ ok: false });
  });
});
