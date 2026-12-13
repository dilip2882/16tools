# H — Open-source landscape for browser-only tool sites

Survey date: **2026-12-13**. Every row below was checked against the GitHub REST API
(`/repos/{owner}/{repo}`), the repo's licence file, README, or npm registry on that date. Stars are
rounded. "Last commit" is the API's `pushed_at` (UTC), which tracks the newest push to any branch.
Licences were read from the repo's `LICENSE` / `LICENSE.*` file, not inferred from the README badge.

Scope: browser-only multi-tool sites and the engines behind them, so we can (a) copy architecture
patterns and (b) reuse permissively licensed code. **GPL/AGPL projects are marked in bold in the
Licence column and are study-only for a closed-source site.**

## Table

| project                | repo                               | licence                                          | stars  | last commit | stack                                     | browser-only?                | tool count                         | what we can learn or reuse                                                                                                                                                    |
| ---------------------- | ---------------------------------- | ------------------------------------------------ | ------ | ----------- | ----------------------------------------- | ---------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IT-Tools               | `CorentinTh/it-tools`              | **GPL-3.0**                                      | 41.5k  | 2026-12-10  | Vue 3, TS, Vite                           | Yes                          | 86 (counted in registry)           | The cleanest small-tool registry: one folder per tool, metadata + lazy `component: () => import(...)`, category array, client-side search. **Study only — do not copy code.** |
| Omni-Tools             | `iib0011/omni-tools`               | MIT                                              | 10.9k  | 2026-12-07  | React, TS, MUI                            | Yes                          | 14 categories (no published total) | MIT tool registry, per-category modules, weighted fuzzy search with Levenshtein, i18n via `public/locales`, `script:create:tool` scaffolder. Code reusable with notice.       |
| CyberChef              | `gchq/CyberChef`                   | Apache-2.0                                       | 36.7k  | 2026-12-12  | Vanilla JS, Workers                       | Yes                          | hundreds of operations             | Recipe/Dish pipeline, per-operation `.mjs` modules, worker execution, huge catalogue of encoding/crypto/data operations. Apache = reusable with notice.                       |
| Squoosh                | `GoogleChromeLabs/squoosh`         | Apache-2.0                                       | 26.3k  | 2026-12-06  | TS, Web Components, Workers               | Yes                          | 1 (multi-codec compressor)         | Best reference for the "decode → transform → encode" pipeline: per-codec workers behind a `worker-bridge`, lazy app split, result cache.                                      |
| BentoPDF               | `alam00000/bentopdf`               | **AGPL-3.0** (dual commercial)                   | 16.7k  | 2026-12-09  | Vite, TS, Tailwind, multi-page HTML       | Yes                          | ≈110 listed in README              | Static multi-page tool site (one `.html` per tool), WASM from CDN with local fallback, COOP/COEP note for LibreOffice WASM. **Study only.**                                   |
| Stirling-PDF           | `Stirling-Tools/Stirling-PDF`      | MIT with carve-outs (`NOASSERTION`)              | 98.8k  | 2026-12-13  | Java backend, TS frontend                 | **No — server**              | broad PDF suite                    | Tool taxonomy and UX only; processing is server-side (Ghostscript/LibreOffice/OCR), so not a fit for static hosting.                                                          |
| PDFCraft               | `PDFCraftTool/pdfcraft`            | **AGPL-3.0**                                     | 10.0k  | 2026-12-01  | Next.js 15, TS, Tailwind 4, static export | Yes                          | 90+ (README)                       | Central `src/config/tools.ts` registry + per-tool SEO content, Next static export to Cloudflare Pages, visual workflow editor. **Study only.**                                |
| VERT                   | `VERT-sh/VERT`                     | **AGPL-3.0**                                     | 16.4k  | 2026-11-27  | SvelteKit, TS, WASM                       | Yes                          | 1 converter, many formats          | Converter modules in `src/lib/converters/`, worker layer, format-pair UI. **Study only.**                                                                                     |
| ConvertX               | `C4illin/ConvertX`                 | **AGPL-3.0**                                     | 19.9k  | 2026-12-12  | Bun/Elysia, TS                            | **No — server binaries**     | 1000+ formats (README)             | Format-compatibility matrix UI; impossible on static hosting without the binaries. **Study only.**                                                                            |
| DevToys                | `DevToys-app/DevToys`              | MIT                                              | 32.4k  | 2026-09-29  | C#/.NET, WinUI, Blazor                    | **No — desktop**             | dozens                             | Tool taxonomy, grouping, extension model. No web code to reuse.                                                                                                               |
| transform.tools        | `ritz078/transform`                | MIT                                              | 9.3k   | 2026-09-28  | Next.js, TS                               | Yes                          | 50+ conversion routes              | One page per conversion pair (`pages/json-to-typescript.tsx`), shared components, transform workers. MIT = reusable.                                                          |
| JSON Crack             | `AykutSarac/jsoncrack.com`         | Apache-2.0                                       | 44.7k  | 2026-11-25  | Next.js, TS                               | Yes                          | 1 (multi-format graph)             | Interactive graph layout/rendering of JSON/YAML/XML/CSV; heavy but permissively licensed.                                                                                     |
| Excalidraw             | `excalidraw/excalidraw`            | MIT                                              | 137.4k | 2026-12-13  | React, TS, Canvas                         | Yes (collab server optional) | 1 editor                           | Mature embeddable canvas editor: element model, history, export. MIT allows embedding in a proprietary site.                                                                  |
| miniPaint              | `viliusle/miniPaint`               | MIT (`MIT-LICENSE.txt`)                          | 3.5k   | 2026-12-09  | Vanilla JS, Canvas                        | Yes                          | 1 editor                           | Layers, selection, effects, Photoshop-like UI without a framework. MIT = reusable.                                                                                            |
| filerobot image editor | `scaleflex/filerobot-image-editor` | MIT                                              | 1.9k   | 2026-06-16  | JS, React                                 | Yes                          | 1 embeddable SDK                   | Crop/rotate/filter/annotate/finetune UI as a component; good reference for an "advanced image editor" tool.                                                                   |
| ffmpeg.wasm            | `ffmpegwasm/ffmpeg.wasm`           | MIT wrapper; **`@ffmpeg/core` GPL-2.0-or-later** | 18.0k  | 2026-09-29  | C/WASM, TS wrapper                        | Yes                          | 1 runtime                          | Transcoding engine, but the official core is **GPL** and the WASM is **30.7 MiB**, over the 25 MiB per-file cap. Do not bundle; see caveats.                                  |
| Mediabunny             | `Vanilagy/mediabunny`              | MPL-2.0                                          | 7.6k   | 2026-12-11  | TS, WebCodecs                             | Yes                          | 1 library                          | Demux/mux/convert MP4/WebM/MP3/WAV in pure TS over WebCodecs; the permissive path for media tools. 11.5 MiB unpacked.                                                         |
| TeXlyre                | `TeXlyre/texlyre`                  | **AGPL-3.0**                                     | 1.0k   | 2026-12-08  | React, TS, Yjs                            | Yes                          | 1 editor                           | Local-first browser LaTeX/Typst with WASM TeX engines and offline support. **Study only.**                                                                                    |
| SwiftLaTeX             | `SwiftLaTeX/SwiftLaTeX`            | **AGPL-3.0**                                     | 2.3k   | 2024-06-18  | C/WASM                                    | Yes                          | 1 editor                           | Browser LaTeX engine structure; stale (last push 2024) and AGPL. **Study only.**                                                                                              |
| qr-code-styling        | `kozakdenys/qr-code-styling`       | MIT                                              | 3.0k   | 2026-02-14  | TS, Canvas/SVG                            | Yes                          | 1 library                          | Styled QR (dots, logos, gradients) — directly reusable for social/utility QR tools.                                                                                           |
| bwip-js                | `metafloor/bwip-js`                | MIT (LICENSE says MIT)                           | 2.4k   | 2026-08-19  | JS                                        | Yes (also Node)              | 1 library                          | Broad barcode symbology writer; reusable for barcode tools.                                                                                                                   |
| ToolKnit               | `ZihangDong/toolknit`              | MIT repo, **site source proprietary**            | 58     | 2026-08-17  | HTML/CSS/JS, Cloudflare Pages             | Yes                          | 92 (README)                        | Content/SEO playbook (87 blog posts, bilingual), per-engine MIT releases. Repo is an index, not the site.                                                                     |
| BrowseryTools          | `aghyad97/browserytools`           | **AGPL-3.0**                                     | 738    | 2026-10-26  | Next.js, TS                               | Yes                          | 152 (repo description)             | 17-language i18n and SEO for a large tool catalogue. **Study only.**                                                                                                          |
| OpenJellyKit           | `OpenJellyKit/openjellykit`        | MIT                                              | 36     | 2026-12-07  | Next.js static export, TS                 | Yes                          | 800+ (README)                      | Closest match to our model: generated per-tool folders, presets, shared engines, shells, string tables, CSP, offline SW, page-weight budgets. MIT = reusable. New/unproven.   |
| 10015.io               | no public repo                     | proprietary                                      | n/a    | n/a         | unknown                                   | Yes                          | many                               | UX/IA reference only; closest OSS analogues are IT-Tools and Omni-Tools.                                                                                                      |

## Architecture patterns

### 1. One registry, one folder per tool

Every serious multi-tool project uses a registry, but they differ in how much the folder owns.

- **IT-Tools** keeps a hand-written array in [`src/tools/index.ts`](https://github.com/CorentinTh/it-tools/blob/main/src/tools/index.ts)
  (`toolsByCategory`), with a `defineTool()` helper in [`src/tools/tool.ts`](https://github.com/CorentinTh/it-tools/blob/main/src/tools/tool.ts).
  Each tool folder has an `index.ts` that declares metadata and lazy-loads the UI:
  `component: () => import('./qr-code-generator.vue')`
  ([`src/tools/qr-code-generator/index.ts`](https://github.com/CorentinTh/it-tools/blob/main/src/tools/qr-code-generator/index.ts)).
  Search lives in `src/tools/tools.store.ts`, routes are generated from paths. This is the pattern
  to copy conceptually (not code): **the folder is the tool, the registry is just a list of imports**.
- **Omni-Tools** does the same in TypeScript/React, but splits the list by category:
  [`src/tools/index.ts`](https://github.com/iib0011/omni-tools/blob/main/src/tools/index.ts)
  concatenates `imageTools`, `stringTools`, `jsonTools`, `pdfTools`, `csvTools`, `videoTools`,
  `audioTools`, `xmlTools`, `convertersTools`. Each category lives in `src/pages/tools/<category>/`.
  It also shows a good **search contract**: weighted fields (name 5, short description 3,
  description 2, keywords 4), substring match plus Levenshtein distance 1 for typos, and
  alpha+digit token merging so "base 64" finds "base64" — all in the same `src/tools/index.ts`.
- **PDFCraft** goes the other way: a single **53 KB registry** at
  [`src/config/tools.ts`](https://github.com/PDFCraftTool/pdfcraft/blob/main/src/config/tools.ts),
  with per-tool copy in `src/config/tool-content/` and i18n in `src/i18n`. Fast to add a tool, but
  one merge hotspot and no per-folder isolation.
- **OpenJellyKit** is the best answer for hundreds of tools. The one rule in
  [`docs/ADDING_A_TOOL.md`](https://github.com/OpenJellyKit/openjellykit/blob/main/docs/ADDING_A_TOOL.md):
  _"A tool's work touches only `src/tools/<category>/<slug>/`."_ The registry, routes, search,
  sitemap and smoke tests discover the folder automatically. A tool folder is
  `src/tools/<category>/<slug>/` with `meta.ts`, `options.ts`, `logic.ts`, `logic.test.ts`,
  `Tool.tsx`, `strings.ts`, optional `*.worker.ts`. A **preset** is a folder with only `meta.ts`
  that opens a host tool with different defaults (e.g. `data/json-to-csv` is
  `data/csv-json-converter` with `direction: 'json-to-csv'`). That is the cheapest way to get
  hundreds of long-tail SEO pages without hundreds of components.

**Takeaway:** adopt the folder-owned contract. Hand-maintained central registries (IT-Tools,
PDFCraft) become a merge bottleneck at 100+ tools; generated discovery (OpenJellyKit) scales.

### 2. Lazy loading and weight budgets

- IT-Tools lazy-loads only the Vue component per route; the registry itself is small.
- Omni-Tools relies on route-level code splitting; categories are separate modules.
- **OpenJellyKit enforces it**: heavy libraries must be imported _inside_ the async function
  (`const { PDFDocument } = await import('pdf-lib')`), and `pnpm weight` fails when a tool page's
  own JS exceeds **42 KB gzipped** on top of the shared bundle
  (`page-weight.config.json`). It also fails if a module is imported only for side effects.
- **CyberChef** and **Squoosh** put work in Workers rather than trying to shrink it:
  `src/core/ChefWorker.js` executes a whole recipe off the main thread; Squoosh's
  `src/client/lazy-app/worker-bridge/` does the same per codec.

**Takeaway:** two budgets are worth copying — a per-page JS budget and a "heavy work runs in a
worker" rule. Both are testable in CI.

### 3. Shared engines, not shared tool code

- **CyberChef** is the reference for a pipeline engine: `Dish` (the data), `Recipe` (the ordered
  operations), `Operation`/`Ingredient` (typed ops with args), `Chef` (execution), all in
  `src/core/`, plus one `.mjs` per operation in `src/core/operations/` and generated config in
  `src/core/config/OperationConfig.json`.
- **Squoosh** separates the app (`src/client/lazy-app/Compress/index.tsx`) from the codec workers
  behind `worker-bridge/`; each codec is loaded only when selected.
- **VERT** keeps converters in `src/lib/converters/`, workers in `src/lib/workers/`, and a
  vectorizer in `src/lib/vectorizer/` — a clean three-layer split (UI → orchestrator → WASM worker).
- **OpenJellyKit** formalises it as `src/engines/<family>/` with a public `index.ts`, private
  modules, its own tests and strings. Tools may import engines, engines may not import tools
  (lint-enforced). Vendored WASM lives in `public/vendor/<name>/`, copied by
  `scripts/copy-vendor.mjs`, with loaders in `@/lib/vendor/` (`pdfjs`, `tesseract`, `qpdf`, `mp3`,
  `heif`).

**Takeaway:** model our engines as `src/engines/<family>` with a public API; tools are thin configs
over them. This is exactly the brief's "build each engine once" idea, already proven at 800 tools.

### 4. Static pages and SEO

- **BentoPDF** is a **multi-page app**: one HTML file per tool under `src/pages/`, built with Vite.
  Its README states tool IDs are _"the page URL without `.html`"_. Every tool is a real document
  with its own title/meta — ideal for static hosting and indexing, at the cost of shared layout
  duplication.
- **transform.tools** is one Next.js page per conversion pair (`pages/json-to-typescript.tsx`,
  `pages/yaml-to-json.tsx`, …) with shared components and workers. Same idea, framework-routed.
- **PDFCraft** uses Next.js `output: 'export'`, per-locale routes (`/en`, `/zh`), per-tool content
  modules, and ships `public/_headers` for Cloudflare Pages.
- **OpenJellyKit** generates routes and the sitemap from folders, validates page copy in
  `src/lib/page-copy.ts` (title 30–65 chars, description 100–160 chars), runs
  `scripts/site-health.mjs` over the built export to check headings/canonicals/JSON-LD, and keeps
  product identity in `src/site.config.ts`.
- **ToolKnit** shows the content side: 92 tools plus 87 blog posts and bilingual pages, on pure
  HTML/CSS/JS + Cloudflare Pages.

**Takeaway:** if we want one URL per tool (we do), prefer generated static routes from a folder
registry over a client-side router with a single HTML shell.

### 5. i18n and per-tool strings

- Omni-Tools: `src/i18n/` + `public/locales/`, namespaces, coverage table in the README.
- BentoPDF: `public/locales/<lang>/common.json`, 13+ languages, build-time default language.
- PDFCraft: `src/i18n/` + locale-prefixed routes.
- OpenJellyKit: every user-visible word lives in the tool's `strings.ts`, exported as `s`, with
  **functions for sentences containing values** (`s.pageOf(n, total)`) so translators can reorder
  words. `meta.ts` holds page copy (title, description, intro, FAQ).

**Takeaway:** keep UI strings per tool and page copy in metadata; never concatenate sentences in
components.

### 6. Privacy claims enforced by tests

OpenJellyKit is worth reading just for this: a strict CSP (`connect-src 'self' blob: data:`), ESLint
rules that ban `fetch`/`XHR`/`WebSocket`/remote assets, and E2E tests that fail on any off-site
request while a page loads or a tool runs. It also bans `dangerouslySetInnerHTML`/`eval` and
requires a flag for the three sanctioned exceptions (user-requested network calls, sandboxed user
code, persisted documents).

**Takeaway:** our "no uploads" promise should be enforced by a CSP plus a test, not just copy.

### 7. Browser-support reality

OpenJellyKit's tool-authoring guide documents the exact traps in our brief: no
`SharedArrayBuffer` without COOP/COEP; iPhone canvas cap ~16.7M pixels; Safari silently returns PNG
for `canvas.toBlob('image/webp')`; HEIC/TIFF decode only in Safari; clipboard writes must be inside
a gesture; `showOpenFilePicker` is Chromium-only; `new Date('2026-01-05 10:00')` is invalid in
Safari. BentoPDF independently notes LibreOffice WASM requires cross-origin isolation and a secure
context.

## Reuse map

Licence rule for a proprietary site: **MIT / Apache-2.0 / BSD / ISC / MPL-2.0 = reuse with
attribution/notice** (MPL: changes to MPL-licensed files must be published, but linking it into a
proprietary app is fine). **GPL / AGPL / LGPL = study only, do not copy code** (LGPL only if we keep
it as an unmodified, dynamically loaded separate file — avoid for now).

| our category  | borrow from (permissive)                                                                 | study only (GPL/AGPL)                                   | concrete reuse                                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **image**     | Squoosh (Apache-2.0), miniPaint (MIT), filerobot-image-editor (MIT), OpenJellyKit (MIT)  | —                                                       | Squoosh's codec-worker bridge and resize/encode pipeline; miniPaint's layers/selection/effects model; filerobot's crop/filter UI; OpenJellyKit's `engines/image-canvas` ideas.      |
| **pdf**       | pdf-lib (MIT), pdfjs-dist (Apache-2.0), tesseract.js (Apache-2.0)                        | BentoPDF (AGPL), PDFCraft (AGPL), Stirling-PDF (server) | Reuse the libraries, not the apps. Copy the _decomposition_ (merge/split/rotate/organize/compress/OCR/convert) and the WASM-CDN-with-local-fallback pattern from BentoPDF's README. |
| **data**      | CyberChef (Apache-2.0), transform.tools (MIT), Omni-Tools (MIT), JSON Crack (Apache-2.0) | IT-Tools (GPL)                                          | CyberChef operation semantics for encode/decode/hash/compress; transform's converter-page pattern; Omni-Tools JSON/CSV/XML tools; JSON Crack only if we need graph view.            |
| **developer** | Omni-Tools (MIT), CyberChef (Apache-2.0), transform.tools (MIT)                          | IT-Tools (GPL)                                          | Registry/search/scaffolder from Omni-Tools; regex/JWT/hash/cron/HTTP tool logic from CyberChef/transform. Do not copy IT-Tools' Vue components.                                     |
| **text**      | Omni-Tools (MIT), OpenJellyKit (MIT), CyberChef (Apache-2.0)                             | IT-Tools (GPL)                                          | Diff, case, list, slug, Unicode, text-stats logic; OpenJellyKit's string-table + `TextTransformShell` model.                                                                        |
| **design**    | Excalidraw (MIT), miniPaint (MIT), JSON Crack (Apache-2.0)                               | —                                                       | Excalidraw as an embedded whiteboard/diagram tool (MIT, attribution); miniPaint for raster design; JSON Crack for data diagrams.                                                    |
| **files**     | OpenJellyKit (MIT)                                                                       | VERT (AGPL), ConvertX (AGPL)                            | OpenJellyKit's file-kind table, `accepts/produces/limits` contract, zip handling and file launcher. VERT/ConvertX only as format-matrix references.                                 |
| **utilities** | Omni-Tools (MIT), OpenJellyKit (MIT)                                                     | IT-Tools (GPL)                                          | Generators/converters/calculators as thin configs; shared shell components.                                                                                                         |
| **business**  | OpenJellyKit (MIT), Omni-Tools (MIT)                                                     | —                                                       | `CalculatorShell`-style forms with URL-shareable state; loan/percentage/unit calculators.                                                                                           |
| **social**    | qr-code-styling (MIT), bwip-js (MIT), OpenJellyKit (MIT)                                 | —                                                       | Styled QR and barcode generation; social image resize/crop.                                                                                                                         |
| **security**  | CyberChef (Apache-2.0), Omni-Tools (MIT)                                                 | IT-Tools (GPL)                                          | Hashes/HMAC/ciphers/JWT/password-strength; keep all crypto in a worker, use `crypto.getRandomValues`.                                                                               |
| **media**     | Mediabunny (MPL-2.0), OpenJellyKit (MIT)                                                 | ffmpeg.wasm core (**GPL-2.0-or-later**), VERT (AGPL)    | Mediabunny for MP4/WebM/MP3/WAV demux/mux/convert via WebCodecs; avoid GPL ffmpeg core.                                                                                             |

### Licence compatibility notes

- **IT-Tools is GPL-3.0**, not MIT. Many "awesome tool site" lists omit this. Its architecture is
  excellent to read, but copying its Vue components would force GPL on our site. Study only.
- **BentoPDF and PDFCraft are AGPL-3.0**. BentoPDF offers a $79 commercial licence, but we should
  not pay or copy; read for PDF decomposition and hosting patterns.
- **VERT and ConvertX are AGPL-3.0** and ConvertX is server-side anyway.
- **Stirling-PDF** is MIT _except_ for the `app/proprietary/`, `engine/`, `saas/` and several
  frontend subdirectories; and it is server-side. Treat as reference only.
- **ffmpeg.wasm**: the wrapper is MIT, but `@ffmpeg/core@0.12.10` is **GPL-2.0-or-later** and its
  `ffmpeg-core.wasm` is **32,232,419 bytes (30.7 MiB)** — over Cloudflare's 25 MiB per-file limit.
  `@ffmpeg/core-mt` is 32,718,323 bytes (31.2 MiB). Bundling is both a licence and a hosting
  problem. Use Mediabunny/WebCodecs, or an LGPL FFmpeg build hosted externally, and flag the
  licence.
- **OpenJellyKit is MIT**, but it vendors LGPL LAME and libheif as separate unmodified files under
  `/vendor/`; its README documents the licence gate. If we reuse those engines, keep the same
  separation and notices.
- **ToolKnit's repo is MIT but its README says the site source is proprietary**; only some
  individual engines are MIT. Do not treat the repo as the site's source.
- **DevToys is MIT but desktop-only** (C#/WinUI), so only its tool taxonomy transfers.

## Recommendation

Clone these five into `.internal/reference/` (read-only) and read them while building. Four are
permissive; the fifth is AGPL and must stay study-only.

1. **`OpenJellyKit/openjellykit` (MIT)** — the closest thing to our target: 800+ browser tools,
   Next.js static export, generated per-tool folders, presets, shared engines, shells, string
   tables, CSP, service-worker offline, licence gate and page-weight budgets. Read
   `docs/ADDING_A_TOOL.md`, `src/tools/<category>/<slug>/`, `src/engines/`, `src/shells/`,
   `src/lib/vendor/`, `page-weight.config.json`, `scripts/site-health.mjs`. Ignore its copy and
   branding; take the contract and the tests.
2. **`iib0011/omni-tools` (MIT)** — the best MIT example of registry + search + i18n + tool
   scaffolder in React. Read `src/tools/index.ts` (weighted fuzzy search), `src/pages/tools/`,
   `public/locales/`, and `script:create:tool`. Reusable with notice.
3. **`GoogleChromeLabs/squoosh` (Apache-2.0)** — the canonical image pipeline: per-codec workers,
   `worker-bridge`, lazy app, result cache. Read `src/client/lazy-app/Compress/index.tsx`,
   `src/client/lazy-app/worker-bridge/`, and the codec worker modules. Reusable with notice.
4. **`gchq/CyberChef` (Apache-2.0)** — the operation/recipe engine for data, developer, text and
   security tools. Read `src/core/Chef.mjs`, `ChefWorker.js`, `Dish.mjs`, `Recipe.mjs`,
   `src/core/operations/`. Reusable with notice; its op catalogue is a ready-made checklist.
5. **`alam00000/bentopdf` (AGPL-3.0 — study only)** — the deepest browser PDF suite: one HTML page
   per tool, WASM from CDN with local fallback, COOP/COEP requirements, OCR/compress/sign
   decomposition. Read `src/pages/`, `src/js/`, the README's WASM configuration. Do not copy code.

Optional sixth, if we want a second design reference: **`excalidraw/excalidraw` (MIT)** for a
single-tool canvas app, and **`PDFCraftTool/pdfcraft` (AGPL, study only)** if we prefer a Next.js
static-export PDF architecture over BentoPDF's multi-page HTML.

## Sources

- GitHub REST API repo metadata (stars, `pushed_at`, licence) for each repo, e.g.
  https://api.github.com/repos/CorentinTh/it-tools, https://api.github.com/repos/iib0011/omni-tools,
  https://api.github.com/repos/gchq/CyberChef, https://api.github.com/repos/GoogleChromeLabs/squoosh,
  https://api.github.com/repos/alam00000/bentopdf, https://api.github.com/repos/Stirling-Tools/Stirling-PDF,
  https://api.github.com/repos/PDFCraftTool/pdfcraft, https://api.github.com/repos/VERT-sh/VERT,
  https://api.github.com/repos/C4illin/ConvertX, https://api.github.com/repos/DevToys-app/DevToys,
  https://api.github.com/repos/ritz078/transform, https://api.github.com/repos/AykutSarac/jsoncrack.com,
  https://api.github.com/repos/excalidraw/excalidraw, https://api.github.com/repos/viliusle/miniPaint,
  https://api.github.com/repos/scaleflex/filerobot-image-editor,
  https://api.github.com/repos/ffmpegwasm/ffmpeg.wasm, https://api.github.com/repos/Vanilagy/mediabunny,
  https://api.github.com/repos/TeXlyre/texlyre, https://api.github.com/repos/SwiftLaTeX/SwiftLaTeX,
  https://api.github.com/repos/kozakdenys/qr-code-styling, https://api.github.com/repos/metafloor/bwip-js,
  https://api.github.com/repos/ZihangDong/toolknit, https://api.github.com/repos/aghyad97/browserytools,
  https://api.github.com/repos/OpenJellyKit/openjellykit
- IT-Tools registry and lazy tool definition:
  https://raw.githubusercontent.com/CorentinTh/it-tools/main/src/tools/index.ts,
  https://raw.githubusercontent.com/CorentinTh/it-tools/main/src/tools/tool.ts,
  https://raw.githubusercontent.com/CorentinTh/it-tools/main/src/tools/qr-code-generator/index.ts
- Omni-Tools registry and search:
  https://raw.githubusercontent.com/iib0011/omni-tools/main/src/tools/index.ts,
  https://raw.githubusercontent.com/iib0011/omni-tools/main/README.md
- CyberChef README and core engine:
  https://raw.githubusercontent.com/gchq/CyberChef/master/README.md,
  https://api.github.com/repos/gchq/CyberChef/contents/src/core
- Squoosh lazy app:
  https://api.github.com/repos/GoogleChromeLabs/squoosh/contents/src/client/lazy-app
- BentoPDF README (dual licence, tool list, WASM/CDN, COOP/COEP):
  https://raw.githubusercontent.com/alam00000/bentopdf/main/README.md
- Stirling-PDF licence:
  https://raw.githubusercontent.com/Stirling-Tools/Stirling-PDF/main/LICENSE
- PDFCraft README (90+ tools, Next.js static export, workflow editor):
  https://raw.githubusercontent.com/PDFCraftTool/pdfcraft/main/README.md
- VERT repo: https://github.com/VERT-sh/VERT
- ConvertX repo: https://github.com/C4illin/ConvertX
- DevToys repo: https://github.com/DevToys-app/DevToys
- transform.tools pages:
  https://api.github.com/repos/ritz078/transform/contents/pages
- miniPaint licence:
  https://api.github.com/repos/viliusle/miniPaint/license
- bwip-js licence:
  https://api.github.com/repos/metafloor/bwip-js/license
- ToolKnit README (92 tools, Cloudflare Pages, proprietary site source):
  https://raw.githubusercontent.com/ZihangDong/toolknit/main/README.md
- OpenJellyKit README and tool contract:
  https://raw.githubusercontent.com/OpenJellyKit/openjellykit/main/README.md,
  https://raw.githubusercontent.com/OpenJellyKit/openjellykit/main/docs/ADDING_A_TOOL.md
- npm registry (`npm view`): `@ffmpeg/core` 0.12.10, GPL-2.0-or-later, 64,689,644 bytes unpacked;
  `mediabunny` 1.66.7, MPL-2.0, 12,017,450 bytes; `pdfjs-dist` 6.5.438, Apache-2.0;
  `pdf-lib` 1.17.1, MIT; `tesseract.js` 7.0.0, Apache-2.0
- jsDelivr file sizes: `@ffmpeg/core@0.12.10` `ffmpeg-core.wasm` = 32,232,419 bytes,
  `@ffmpeg/core-mt@0.12.10` = 32,718,323 bytes:
  https://data.jsdelivr.com/v1/package/npm/@ffmpeg/core@0.12.10/flat,
  https://data.jsdelivr.com/v1/package/npm/@ffmpeg/core-mt@0.12.10/flat
- 10015.io (no public repository found via GitHub repo search): https://10015.io
