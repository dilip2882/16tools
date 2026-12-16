import type { CategoryId } from "#/content/categories";

import { findTool, toolsIn, type ToolEntry } from "./index";

/** The home page's "Popular" shelf, in order. Our own pick: the everyday jobs people search for. */
export const POPULAR = [
  "image-compressor",
  "merge-pdf",
  "heic-to-jpg",
  "video-to-gif",
  "json-formatter",
  "word-counter",
  "qr-code-generator",
  "password-generator",
  "invoice-generator",
  "compress-pdf",
  "image-resizer",
  "percentage-calculator",
] as const;

/** Each category shelf leads with these, then fills up from the rest of the category. */
export const CATEGORY_PICKS: Readonly<Record<CategoryId, readonly string[]>> = {
  pdf: [
    "merge-pdf",
    "compress-pdf",
    "split-pdf",
    "pdf-to-jpg",
    "jpg-to-pdf",
    "sign-pdf",
    "pdf-editor",
    "rotate-pdf",
    "protect-pdf",
    "ocr-pdf",
  ],
  image: [
    "image-compressor",
    "image-resizer",
    "heic-to-jpg",
    "image-cropper",
    "image-converter",
    "png-to-jpg",
    "webp-to-png",
    "add-text-to-image",
    "favicon-generator",
    "blur-image",
  ],
  media: [
    "video-to-gif",
    "video-to-mp3",
    "trim-video",
    "video-converter",
    "voice-recorder",
    "screen-recorder",
    "audio-joiner",
  ],
  code: [
    "json-formatter",
    "base64",
    "regex-tester",
    "jwt-decoder",
    "url-encoder",
    "uuid-generator",
    "diff-checker",
    "sql-formatter",
    "html-formatter",
    "css-minifier",
  ],
  data: [
    "json-to-csv",
    "csv-cleaner",
    "csv-analyzer",
    "xml-to-json",
    "yaml-json-converter",
    "parquet-viewer",
  ],
  text: [
    "word-counter",
    "case-converter",
    "character-counter",
    "text-cleaner",
    "find-and-replace",
    "remove-duplicate-lines",
    "text-diff",
    "lorem-ipsum-generator",
    "markdown-to-html",
  ],
  design: [
    "css-gradient-generator",
    "contrast-checker",
    "color-converter",
    "box-shadow-generator",
    "svg-viewer",
    "font-preview",
  ],
  calc: [
    "percentage-calculator",
    "age-calculator",
    "bmi-calculator",
    "scientific-calculator",
    "unit-converter",
    "date-difference-calculator",
  ],
  security: [
    "password-generator",
    "hash-generator",
    "encrypt-file",
    "password-strength-checker",
    "totp-generator",
    "jwt-generator",
  ],
  business: [
    "invoice-generator",
    "receipt-scanner",
    "split-bill-calculator",
    "gantt-chart-maker",
    "timesheet-to-invoice",
    "email-signature-generator",
  ],
  social: [
    "qr-code-generator",
    "social-image-maker",
    "profile-picture-maker",
    "hashtag-formatter",
    "caption-formatter",
    "emoji-picker",
    "link-in-bio-builder",
  ],
  files: [
    "zip-maker",
    "zip-extractor",
    "encrypted-zip-creator",
    "batch-file-rename",
    "gzip-tool",
    "docx-viewer",
  ],
};

const SHELF_SIZE = 10;

export function popularTools(): ToolEntry[] {
  return POPULAR.flatMap((slug) => findTool(slug) ?? []);
}

/** A category's shelf: its picks first, then the rest of the category, `SHELF_SIZE` in all. */
export function categoryShelf(category: CategoryId): ToolEntry[] {
  const picked = new Map<string, ToolEntry>();
  for (const slug of CATEGORY_PICKS[category]) {
    const tool = findTool(slug);
    if (tool?.category === category) picked.set(slug, tool);
  }
  for (const tool of toolsIn(category)) {
    if (picked.size >= SHELF_SIZE) break;
    picked.set(tool.slug, tool);
  }
  return [...picked.values()].slice(0, SHELF_SIZE);
}
