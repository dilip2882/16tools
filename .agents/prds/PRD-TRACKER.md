# PRD Tracker

Status: `draft` → `ready` → `building` → `shipped` → `archived`. Tool counts come from the [feasibility study](../research/2026-12-13-tool-feasibility.md). Build order is top to bottom.

| ID  | Status  | Area     | Title                                                                                           | Tools | Spec                                                                 |
| --- | ------- | -------- | ----------------------------------------------------------------------------------------------- | ----- | -------------------------------------------------------------------- |
| P00 | shipped | platform | Foundations: Start static prerender, catalogue, tool loader, Cloudflare assets-only, first tool | 1     | (this setup; see NOW.md)                                             |
| P01 | ready   | platform | Design system: UI SDK + shadcn `ui-sdk-mira`, tokens, light/dark, app shell                     | —     | [platform/P01-design-system](platform/P01-design-system/README.md)   |
| P02 | draft   | platform | Catalogue seed: all ~550 tools as `planned` entries with our own copy; search                   | ~550  | [platform/P02-catalogue-seed](platform/P02-catalogue-seed/README.md) |
| P03 | draft   | platform | Page structure: home (hero, drop anything, categories, shelves), tool page, scroll and feel     | —     | [platform/P03-pages](platform/P03-pages/README.md)                   |
| E01 | draft   | engines  | Text, case, fancy-text, Markdown, JSON, CSV engines                                             | ~150  | (spec to write)                                                      |
| E02 | draft   | engines  | Calculator + date engines (utilities, business calculators)                                     | ~75   | (spec to write)                                                      |
| E03 | draft   | engines  | Codecs, crypto, JWT, keys, generators (developer + security)                                    | ~110  | (spec to write)                                                      |
| E04 | draft   | engines  | Raster pipeline + effects + templates (image + social), jSquash fallbacks                       | ~105  | (spec to write)                                                      |
| E05 | draft   | engines  | PDF: `@cantoo/pdf-lib`, `pdfjs-dist`, qpdf-WASM, PDFium redaction; business documents           | ~75   | (spec to write)                                                      |
| E06 | draft   | engines  | Design: colour (culori), CSS generators, SVG (svgo), fonts (opentype.js)                        | ~33   | (spec to write)                                                      |
| E07 | draft   | engines  | Files: ZIP, streaming hash, file-type, hex viewer, folder input                                 | ~12   | (spec to write)                                                      |
| E08 | draft   | engines  | Media: WebCodecs + Mediabunny, Web Audio, recorders                                             | ~40   | (spec to write)                                                      |
| A01 | draft   | platform | Agent access: WebMCP in the page; Claude/ChatGPT connector that runs tools on the user's device | —     | [platform/A01-agent-access](platform/A01-agent-access/README.md)     |
| A02 | draft   | platform | Home chat: bring your own key, our tools as model tools, MCP connectors, all in the browser     | —     | [platform/A02-home-chat](platform/A02-home-chat/README.md)           |

## Deferred (owner decision needed)

| Tool                    | Why                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| `latex-editor`          | Every in-browser TeX engine (SwiftLaTeX, BusyTeX) is AGPL and ships files > 25 MiB; breaks the licence rule |
| `pptx-to-pdf`           | No browser engine lays out PowerPoint faithfully; only partial permissive renderers exist                   |
| `pdf-watermark-remover` | Needs our own PDF content-stream editor (~600–900 lines); easy cases (annotation/XObject stamps) only       |
