import type { JsonValue } from "@/lib/json-value";

import type { Runner } from "./types";

type RunnerLoader = () => Promise<Runner<Record<string, JsonValue>>>;

const RUNNERS = {
  "merge-pdf": () => import("./merge-pdf").then((module) => module.default),
  "split-pdf": () => import("./split-pdf").then((module) => module.default),
  "rotate-pdf": () => import("./rotate-pdf").then((module) => module.default),
  "compress-pdf": () => import("./compress-pdf").then((module) => module.default),
  "images-to-pdf": () => import("./images-to-pdf").then((module) => module.default),
  "pdf-to-images": () => import("./pdf-to-images").then((module) => module.default),
  "extract-pdf-pages": () => import("./extract-pdf-pages").then((module) => module.default),
  "pdf-editor": () => import("./pdf-editor").then((module) => module.default),
  "image-compressor": () => import("./image-compressor").then((module) => module.default),
  "image-resizer": () => import("./image-resizer").then((module) => module.default),
  "image-converter": () => import("./image-converter").then((module) => module.default),
  "photo-editor": () => import("./photo-editor").then((module) => module.default),
  "remove-background": () => import("./remove-background").then((module) => module.default),
  "speech-to-text": () => import("./speech-to-text").then((module) => module.default),
  "word-counter": () => import("./word-counter").then((module) => module.default),
  "json-formatter": () => import("./json-formatter").then((module) => module.default),
  "csv-json-converter": () => import("./csv-json-converter").then((module) => module.default),
  base64: () => import("./base64").then((module) => module.default),
  "hash-generator": () => import("./hash-generator").then((module) => module.default),
  "qr-code-generator": () => import("./qr-code-generator").then((module) => module.default),
  "uuid-generator": () => import("./uuid-generator").then((module) => module.default),
  "password-generator": () => import("./password-generator").then((module) => module.default),
  "case-converter": () => import("./case-converter").then((module) => module.default),
  "markdown-to-html": () => import("./markdown-to-html").then((module) => module.default),
  "audio-to-mp3": () => import("./audio-to-mp3").then((module) => module.default),
  "extract-audio-from-video": () =>
    import("./extract-audio-from-video").then((module) => module.default),
  "audio-trimmer": () => import("./audio-trimmer").then((module) => module.default),
  "audio-volume": () => import("./audio-volume").then((module) => module.default),
  "normalize-audio": () => import("./normalize-audio").then((module) => module.default),
  "reverse-audio": () => import("./reverse-audio").then((module) => module.default),
  "audio-joiner": () => import("./audio-joiner").then((module) => module.default),
  "mute-video": () => import("./mute-video").then((module) => module.default),
  "video-converter": () => import("./video-converter").then((module) => module.default),
  "trim-video": () => import("./trim-video").then((module) => module.default),
  "compress-video": () => import("./compress-video").then((module) => module.default),
  "video-speed-changer": () => import("./video-speed-changer").then((module) => module.default),
} satisfies Record<string, RunnerLoader>;

const LOADERS = new Map<string, RunnerLoader>(Object.entries(RUNNERS));

export const RUNNER_SLUGS = Object.keys(RUNNERS);

export function hasRunner(slug: string): boolean {
  return LOADERS.has(slug);
}

/** Loads a runner by host tool slug, or null when the tool has no headless runner. */
export async function loadRunner(slug: string): Promise<Runner<Record<string, JsonValue>> | null> {
  const load = LOADERS.get(slug);
  return load ? await load() : null;
}
