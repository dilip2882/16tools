import type { FieldValue } from "@/lib/fields";

import type { Runner } from "./types";

type RunnerLoader = () => Promise<Runner<Record<string, FieldValue>>>;

const RUNNERS = {
  "merge-pdf": () => import("./merge-pdf").then((module) => module.default),
  "split-pdf": () => import("./split-pdf").then((module) => module.default),
  "rotate-pdf": () => import("./rotate-pdf").then((module) => module.default),
  "compress-pdf": () => import("./compress-pdf").then((module) => module.default),
  "images-to-pdf": () => import("./images-to-pdf").then((module) => module.default),
  "pdf-to-images": () => import("./pdf-to-images").then((module) => module.default),
  "extract-pdf-pages": () => import("./extract-pdf-pages").then((module) => module.default),
  "image-compressor": () => import("./image-compressor").then((module) => module.default),
  "image-resizer": () => import("./image-resizer").then((module) => module.default),
  "image-converter": () => import("./image-converter").then((module) => module.default),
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
} satisfies Record<string, RunnerLoader>;

const LOADERS = new Map<string, RunnerLoader>(Object.entries(RUNNERS));

export const RUNNER_SLUGS = Object.keys(RUNNERS);

export function hasRunner(slug: string): boolean {
  return LOADERS.has(slug);
}

/** Loads a runner by host tool slug, or null when the tool has no headless runner. */
export async function loadRunner(slug: string): Promise<Runner<Record<string, FieldValue>> | null> {
  const load = LOADERS.get(slug);
  return load ? await load() : null;
}
