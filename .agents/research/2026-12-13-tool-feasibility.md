# Tool feasibility: can every tool run in the browser on Cloudflare static hosting?

Date: 2026-12-13 · Coordinator summary of the batch reports in this folder (each has per-tool rows and sources).

## Answer

**Yes.** Of 551 benchmark tools, **0 need a server**. Three are deferred because they break a product rule rather than the browser model (licence or fidelity), and about 30 ship with a stated limitation. Nothing that must be bundled exceeds Cloudflare's 25 MiB-per-file limit; the whole site stays far below 20,000 files (a 616-page prerender test produced 631 files in 8 s).

| Batch                         | Tools | OK  | OK-WASM | CAVEAT | HARD | NEEDS-SERVER | Report                                     |
| ----------------------------- | ----- | --- | ------- | ------ | ---- | ------------ | ------------------------------------------ |
| Image                         | 87    | 76  | 3       | 8      | 0    | 0            | [A](2026-12-13-A-image.md)                 |
| PDF                           | 63    | 38  | 15      | 8      | 2    | 0            | [B](2026-12-13-B-pdf.md)                   |
| Media + files                 | 52    | 28  | 1       | 23     | 0    | 0            | [C](2026-12-13-C-media-files.md)           |
| Developer + security          | 111   | 76  | 24      | 8      | 3    | 0            | [D](2026-12-13-D-dev-security.md)          |
| Data + text + design          | 119   | 114 | 3       | 1      | 1    | 0            | [E](2026-12-13-E-data-text-design.md)      |
| Utilities + business + social | 119   | 104 | 11      | 4      | 0    | 0            | [F](2026-12-13-F-utils-business-social.md) |

## Deferred (owner decision)

| Tool                    | Reason                                                                                                                             | Possible path                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `latex-editor`          | Every in-browser TeX engine (SwiftLaTeX, BusyTeX/TeXlyre) is AGPL-3.0; WASM ~32 MB and TeX package data 90–400 MB (files > 25 MiB) | Skip, or a separately hosted AGPL page with its source published |
| `pptx-to-pdf`           | No browser engine lays out PowerPoint faithfully; permissive renderers (`pptx-preview`, `pptx-glimpse`) are partial                | Ship as "basic" with stated limits, or skip                      |
| `pdf-watermark-remover` | Needs our own content-stream editor (~600–900 lines)                                                                               | Ship the easy cases (annotation / XObject stamps) first          |

## Engines (build once, tools become configs)

| Engine (PRD)                   | Key libraries (licence)                                                                                                                                                                                      | Serves                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| Text / case / fancy text (E01) | platform `Intl.Segmenter`, hand-written maps                                                                                                                                                                 | ~70 text tools                        |
| JSON / CSV / Markdown (E01)    | papaparse (MIT) in a worker, `@tanstack/virtual-core` (MIT), ajv (MIT), jsondiffpatch (MIT), marked (MIT) + DOMPurify (MPL-2.0/Apache-2.0), turndown (MIT)                                                   | ~45 data + markdown tools             |
| Calculators + dates (E02)      | plain TS, `BigInt`, `Intl` (no tz download); decimal.js (MIT) optional                                                                                                                                       | ~75 tools                             |
| Codecs + crypto (E03)          | WebCrypto, `jose` (MIT), `@noble/curves` (MIT, Ed25519 fallback), hash-wasm (MIT, streaming hash + Argon2id), sql-formatter (MIT), curlconverter (MIT)                                                       | ~110 tools                            |
| Raster pipeline (E04)          | `createImageBitmap` + `OffscreenCanvas`; `@jsquash/*` (Apache-2.0) for AVIF (always) and WebP (Safari); OpenCV.js 4.x (Apache-2.0, 13 MB, lazy) for inpainting; gifenc/gifuct-js; Konva (MIT) for the editor | ~105 image + social tools             |
| PDF (E05)                      | `@cantoo/pdf-lib` (MIT, incl. AES-256 encrypt/decrypt), `pdfjs-dist` (Apache-2.0, legacy build), qpdf-WASM (Apache-2.0/ISC), `@embedpdf/engine` PDFium (Apache-2.0) for true redaction                       | ~63 PDF + ~10 business document tools |
| Design (E06)                   | culori (MIT), svgo (MIT), opentype.js (MIT)                                                                                                                                                                  | ~33 tools                             |
| Files (E07)                    | fflate / zip.js, hash-wasm, file-type                                                                                                                                                                        | ~12 tools                             |
| Media (E08)                    | WebCodecs + Mediabunny (MPL-2.0), Web Audio / `OfflineAudioContext`, MediaRecorder                                                                                                                           | ~40 media tools (C)                   |

## Facts that shape the build

- **AVIF output always needs WASM** (no browser encodes AVIF from canvas; it silently returns PNG). **Safari cannot encode WebP from canvas** either. Detect by checking the returned `blob.type`. (A)
- **Encryption of PDFs needs no WASM**: `@cantoo/pdf-lib` does AES-256 R6. **Secure redaction** uses PDFium (`@embedpdf/engine`), not AGPL MuPDF. (B)
- **Do not ship** mupdf.js, Ghostscript, ffmpeg.wasm's `@ffmpeg/core` (GPL-2.0+, and its `.wasm` is 30.7 MiB, over the limit), SoundTouch ports (LGPL), `ua-parser-js` 2.x (AGPL), `@imgly/background-removal` (AGPL). (A, B, D, H)
- **Video re-encoding needs WebCodecs**, which Firefox ships only from 130 and Safari before 26 only for video. Gate every media tool with `isConfigSupported` and show only the output codecs that work. `getDisplayMedia` (screen recorder) does not exist on Android or on iOS before 27. Tempo and pitch changes use our own WSOLA in an AudioWorklet. Files: `fflate` (MIT) for ZIP, `hash-wasm` for MD5, and `Blob.slice()` windows for large hex views. (C)
- **`BarcodeDetector` is not a baseline**: QR scanning uses `zxing-wasm` (MIT, ~0.96 MB). (F)
- **Ed25519 in WebCrypto** is missing on part of the browser floor: fall back to `@noble/curves`. (D)
- **HTTP client** is CORS-limited in any browser-only design; ship direct fetch with honest errors, no proxy. (D)
- **Holiday and CPI data** must be bundled from permissively licensed sources (Nager.Date MIT, US BLS public domain); `date-holidays` data is CC BY-SA. (F)
- **SheetJS**: npm `xlsx` is frozen at 0.18.5; current Apache-2.0 builds ship only from cdn.sheetjs.com (pin and self-host). (B)

## Platform and agent access

- Platform: TanStack Start static prerender on an assets-only Worker ([G](2026-12-13-G-platform.md), decision in [notes/2026-12-13-stack.md](../notes/2026-12-13-stack.md)).
- Agent access (A01): WebMCP in tool pages (no server; Chrome-only today) ([I](2026-12-13-I-mcp.md)); a Claude/ChatGPT connector via **MCP Apps** whose widget runs our engines in the host's sandboxed iframe on the user's device, with a thin, authless, stateless descriptor Worker; the iframe has no workers or `SharedArrayBuffer`, and in-frame file input must be proven in a 1–2 day spike ([J](2026-12-13-J-connector.md)).
- Open-source references and licence map: [H](2026-12-13-H-oss-landscape.md), clones in `.internal/`.
