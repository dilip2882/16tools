import { isRecord, isString } from "#/lib/guards";
import type { JsonValue } from "#/lib/json-value";

import { parseJson } from "./json";

export const IMAGE_EDIT_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_IMAGE_MODEL = "google/gemini-2.5-flash-image";

const IMAGE_MODALITIES: readonly ["image", "text"] = ["image", "text"];

export interface ImageEditInput {
  prompt: string;
  model?: string;
  imageDataUrl: string;
}

export interface ImageEditTextPart {
  type: "text";
  text: string;
}

export interface ImageEditImagePart {
  type: "image_url";
  image_url: { url: string };
}

export type ImageEditContentPart = ImageEditTextPart | ImageEditImagePart;

export interface ImageEditMessage {
  role: "user";
  content: readonly ImageEditContentPart[];
}

export interface ImageEditRequest {
  model: string;
  modalities: readonly ["image", "text"];
  messages: readonly ImageEditMessage[];
}

export interface ImageEditResult {
  imageDataUrl: string;
}

export type ImageEditFetch = (input: string, init: RequestInit) => Promise<Response>;

export interface ImageEditOptions extends ImageEditInput {
  apiKey: string;
  signal?: AbortSignal;
  fetchImpl?: ImageEditFetch;
}

function chosenModel(model: string | undefined): string {
  const trimmed = model?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : DEFAULT_IMAGE_MODEL;
}

/** Builds the OpenRouter chat-completions body that asks for image output plus text. */
export function buildImageEditRequest(input: ImageEditInput): ImageEditRequest {
  return {
    model: chosenModel(input.model),
    modalities: IMAGE_MODALITIES,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: input.prompt.trim() },
          { type: "image_url", image_url: { url: input.imageDataUrl } },
        ],
      },
    ],
  };
}

function isImageDataUrl(value: string): boolean {
  return value.startsWith("data:image/") && value.includes(";base64,");
}

function messageText(payload: JsonValue): string | null {
  if (!isRecord(payload)) return null;
  const choices = payload["choices"];
  if (!Array.isArray(choices)) return null;
  const choice = choices[0];
  if (!isRecord(choice)) return null;
  const message = choice["message"];
  if (!isRecord(message)) return null;
  const content = message["content"];
  if (isString(content) && content.trim().length > 0) return content.trim();
  return null;
}

/** Extracts the generated image data URL from an OpenRouter chat-completions response. */
export function parseImageEditResponse(payload: JsonValue): ImageEditResult {
  if (!isRecord(payload)) throw new Error("OpenRouter returned an invalid response.");
  const choices = payload["choices"];
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error("OpenRouter returned no choices.");
  }
  const choice = choices[0];
  if (!isRecord(choice)) throw new Error("OpenRouter returned an invalid choice.");
  const message = choice["message"];
  if (!isRecord(message)) throw new Error("OpenRouter returned no assistant message.");
  const images = message["images"];
  if (Array.isArray(images)) {
    for (const item of images) {
      if (!isRecord(item)) continue;
      const imageUrl = item["image_url"];
      if (!isRecord(imageUrl)) continue;
      const url = imageUrl["url"];
      if (isString(url) && isImageDataUrl(url)) return { imageDataUrl: url };
    }
  }
  const text = messageText(payload);
  if (text !== null) {
    const snippet = text.length > 240 ? `${text.slice(0, 240)}…` : text;
    throw new Error(`The model did not return an image: ${snippet}`);
  }
  throw new Error("The model did not return an image. Try an image-capable model.");
}

/** Reads the provider's error message from a JSON error body, when present. */
export function extractProviderError(payload: JsonValue | null): string | null {
  if (!isRecord(payload)) return null;
  const error = payload["error"];
  if (isString(error) && error.trim().length > 0) return error.trim();
  if (isRecord(error)) {
    const message = error["message"];
    if (isString(message) && message.trim().length > 0) return message.trim();
  }
  const message = payload["message"];
  if (isString(message) && message.trim().length > 0) return message.trim();
  return null;
}

/** Formats a failed provider response so the provider's own text is shown to the visitor. */
export function formatImageEditFailure(status: number, bodyText: string): string {
  const parsed = parseJson(bodyText);
  const providerMessage = extractProviderError(parsed);
  if (providerMessage !== null) return `OpenRouter: ${providerMessage}`;
  const trimmed = bodyText.trim();
  if (trimmed.length > 0) {
    const snippet = trimmed.length > 300 ? `${trimmed.slice(0, 300)}…` : trimmed;
    return `OpenRouter (HTTP ${status}): ${snippet}`;
  }
  return `OpenRouter returned HTTP ${status}.`;
}

/** Calls OpenRouter's chat-completions API with the visitor's key and returns the image data URL. */
export async function requestImageEdit(options: ImageEditOptions): Promise<ImageEditResult> {
  const apiKey = options.apiKey.trim();
  if (apiKey.length === 0) throw new Error("Add an OpenRouter API key in the chat settings first.");
  if (options.prompt.trim().length === 0) throw new Error("Enter a prompt first.");
  const fetcher: ImageEditFetch = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const body = buildImageEditRequest({
    prompt: options.prompt,
    model: options.model,
    imageDataUrl: options.imageDataUrl,
  });
  const response = await fetcher(IMAGE_EDIT_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: options.signal,
  });
  if (!response.ok) {
    let text = "";
    try {
      text = await response.text();
    } catch {
      text = "";
    }
    throw new Error(formatImageEditFailure(response.status, text));
  }
  let text = "";
  try {
    text = await response.text();
  } catch {
    throw new Error("OpenRouter returned an unreadable response.");
  }
  const payload = parseJson(text);
  if (payload === null) throw new Error("OpenRouter returned an unreadable response.");
  return parseImageEditResponse(payload);
}
