import { describe, expect, test } from "vite-plus/test";

import { isString } from "#/lib/guards";

import {
  buildImageEditRequest,
  DEFAULT_IMAGE_MODEL,
  extractProviderError,
  formatImageEditFailure,
  parseImageEditResponse,
  requestImageEdit,
  type ImageEditFetch,
} from "./image-edit";
import { parseJson } from "./json";

const IMAGE_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

const failingFetch: ImageEditFetch = async () =>
  new Response(JSON.stringify({ error: { message: "User not found." } }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });

const SUCCESS_PAYLOAD = {
  id: "gen-123",
  choices: [
    {
      index: 0,
      finish_reason: "stop",
      message: {
        role: "assistant",
        content: "Here is the edited image.",
        images: [
          {
            type: "image_url",
            image_url: { url: IMAGE_DATA_URL },
          },
        ],
      },
    },
  ],
};

describe("OpenRouter image edit request", () => {
  test("builds a chat-completions request with image and text modalities", () => {
    const body = buildImageEditRequest({
      prompt: "  replace the sky with a sunset  ",
      model: "google/gemini-2.5-flash-image",
      imageDataUrl: IMAGE_DATA_URL,
    });
    expect(body).toEqual({
      model: "google/gemini-2.5-flash-image",
      modalities: ["image", "text"],
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "replace the sky with a sunset" },
            { type: "image_url", image_url: { url: IMAGE_DATA_URL } },
          ],
        },
      ],
    });
  });

  test("uses the default image model when none is given", () => {
    const body = buildImageEditRequest({
      prompt: "brighten it",
      imageDataUrl: IMAGE_DATA_URL,
    });
    expect(body.model).toBe(DEFAULT_IMAGE_MODEL);
    expect(
      buildImageEditRequest({ prompt: "x", model: "  ", imageDataUrl: IMAGE_DATA_URL }).model,
    ).toBe(DEFAULT_IMAGE_MODEL);
  });
});

describe("OpenRouter image edit response", () => {
  test("reads the data URL from choices[0].message.images[].image_url.url", () => {
    expect(parseImageEditResponse(SUCCESS_PAYLOAD)).toEqual({ imageDataUrl: IMAGE_DATA_URL });
  });

  test("rejects malformed payloads", () => {
    expect(() => parseImageEditResponse(null)).toThrow(/invalid response/);
    expect(() => parseImageEditResponse({ choices: [] })).toThrow(/no choices/);
    expect(() => parseImageEditResponse({ choices: [{}] })).toThrow(/no assistant message/);
  });

  test("reports the model's text when it returns no image", () => {
    expect(() =>
      parseImageEditResponse({
        choices: [{ message: { role: "assistant", content: "I cannot edit images." } }],
      }),
    ).toThrow(/I cannot edit images/);
    expect(() =>
      parseImageEditResponse({ choices: [{ message: { role: "assistant", content: null } }] }),
    ).toThrow(/did not return an image/);
  });

  test("extracts the provider's error message", () => {
    expect(extractProviderError({ error: { message: "Insufficient credits", code: 402 } })).toBe(
      "Insufficient credits",
    );
    expect(extractProviderError({ error: "No auth credentials found" })).toBe(
      "No auth credentials found",
    );
    expect(extractProviderError({ message: "Model not found" })).toBe("Model not found");
    expect(extractProviderError({ error: { code: 402 } })).toBeNull();
  });

  test("formats failed responses with the provider text", () => {
    expect(
      formatImageEditFailure(402, JSON.stringify({ error: { message: "Insufficient credits" } })),
    ).toBe("OpenRouter: Insufficient credits");
    expect(formatImageEditFailure(502, "Bad gateway")).toBe("OpenRouter (HTTP 502): Bad gateway");
    expect(formatImageEditFailure(500, "")).toBe("OpenRouter returned HTTP 500.");
  });
});

describe("requestImageEdit", () => {
  test("sends the bearer key, prompt and image, and returns the parsed image", async () => {
    let seenUrl = "";
    let seenInit: RequestInit | undefined;
    const fakeFetch: ImageEditFetch = async (input, init) => {
      seenUrl = input;
      seenInit = init;
      return new Response(JSON.stringify(SUCCESS_PAYLOAD), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    const result = await requestImageEdit({
      apiKey: "sk-or-test",
      prompt: "make it blue",
      model: "google/gemini-2.5-flash-image",
      imageDataUrl: IMAGE_DATA_URL,
      fetchImpl: fakeFetch,
    });
    expect(result).toEqual({ imageDataUrl: IMAGE_DATA_URL });
    expect(seenUrl).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(seenInit?.method).toBe("POST");
    const headers = new Headers(seenInit?.headers);
    expect(headers.get("authorization")).toBe("Bearer sk-or-test");
    expect(headers.get("content-type")).toBe("application/json");
    const rawBody = seenInit?.body;
    expect(isString(rawBody)).toBe(true);
    if (!isString(rawBody)) return;
    expect(parseJson(rawBody)).toEqual({
      model: "google/gemini-2.5-flash-image",
      modalities: ["image", "text"],
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "make it blue" },
            { type: "image_url", image_url: { url: IMAGE_DATA_URL } },
          ],
        },
      ],
    });
  });

  test("throws the provider's error text on a failed response", async () => {
    await expect(
      requestImageEdit({
        apiKey: "sk-or-test",
        prompt: "make it blue",
        imageDataUrl: IMAGE_DATA_URL,
        fetchImpl: failingFetch,
      }),
    ).rejects.toThrow("OpenRouter: User not found.");
  });

  test("rejects a blank key or prompt without calling the network", async () => {
    let calls = 0;
    const fakeFetch: ImageEditFetch = async () => {
      calls += 1;
      return new Response("{}");
    };
    await expect(
      requestImageEdit({
        apiKey: "  ",
        prompt: "make it blue",
        imageDataUrl: IMAGE_DATA_URL,
        fetchImpl: fakeFetch,
      }),
    ).rejects.toThrow(/API key/);
    await expect(
      requestImageEdit({
        apiKey: "sk-or-test",
        prompt: "  ",
        imageDataUrl: IMAGE_DATA_URL,
        fetchImpl: fakeFetch,
      }),
    ).rejects.toThrow(/Enter a prompt/);
    expect(calls).toBe(0);
  });
});
