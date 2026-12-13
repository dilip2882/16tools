# OpenJellyKit's architecture, and what of it we should adopt

**Question:** what is OpenJellyKit's architecture, and exactly which parts fit our stack (TanStack Start static prerender + React 19 + Tailwind 4 + Vite+ + Bun + Cloudflare assets-only + ui-sdk)?
**Snapshot:** clone at `C:\Users\patel\Desktop\personal\16tools.site\.internal\reference\openjellykit`, `HEAD 24202e2`, 34 commits, first commit `77bf2a4` 2026-12-06. MIT (`LICENSE:1-3`). Re-verify every number below against the clone before acting; this note is a snapshot, not a spec.

## Summary

1. OpenJellyKit is a single Next.js 16 App Router package with `output: 'export'`, so it is the same shape as ours: build-time HTML, client-only widgets, no server runtime (`docs/ARCHITECTURE.md:9-18`, `next.config.ts:61`).
2. Its core idea is that a route _is a folder_: `src/tools/<category>/<slug>/` holds `meta.ts` (copy + contract), `logic.ts`, `logic.test.ts`, `Tool.tsx`, optional `strings.ts`, `options.ts`, `tool.e2e.ts` (`docs/ADDING_A_TOOL.md:113-131`).
3. A Node generator scans those folders and writes a registry, one client loader module per category, and a preset-field table; its output is gitignored, so adding a tool touches no shared file (`scripts/generate-registry.mjs:3-24`, `docs/ARCHITECTURE.md:85-105`).
4. Today: 845 `meta.ts` folders, 644 with their own `Tool.tsx` and 201 presets that render a host tool with different starting values; 106 engine families; 908 unit test files, 18 shared e2e specs, 423 per-tool `tool.e2e.ts`.
5. Six shells (TextTransform 101 uses, FileConverter 108, Calculator 128, Inspector 65, Visual 61, Generator 19) give every tool the same states: limits refusal, progress, result bar, keys, 44 px touch (`docs/SHELLS.md:23-60`).
6. Weights are enforced per route from the built HTML: shared 148 KB, tool total 190.5 KB, a tool's own 44 KB (`page-weight.config.json:186-203`), in `pnpm check` and CI (`package.json:39`).
7. Offline is a hand-written service worker plus a build step that writes each page's future chunk list into its own HTML comment, so a saved page and its files always come from one build (`scripts/build-offline.mjs:2-16`, `src/sw/sw.js:45-57`).
8. Licences are one pipeline: walk deps → SPDX gate → notices; copyleft only as three named, single-version exceptions, LGPL only as a separate unmodified file under `/vendor/` loaded by URL in a worker (`scripts/licenses/policy.mjs:71-146`, `docs/DEPENDENCIES.md:545-597`).
9. Adopt: the folder-as-route contract, presets, the field DSL, page-weight budgets, a build-time site-health audit, the licence gate, the CSP/headers stance, the scaffolder. Adapt: registry generation (`import.meta.glob`, not a Node script), shells (two now, on ui-sdk), offline and search (later phases). Skip: Next-specific plumbing, Vercel analytics/error reports, the LGPL separate-file exception (our rule forbids LGPL outright), the tool-branch guard.
10. Provenance risk is real: the repo presents itself as the codebase of openjellykit.com, the initial commit is a 6,056-file drop, and the only mention of Jellykit is a disclaimer of affiliation (`src/site.config.ts:29-40`); we may take ideas, never copy, per `AGENTS.md:39` and `.agents/rules/catalog.md:13-15`.

## Tool contract

### The files of a tool

```text
src/tools/<category>/<slug>/
  meta.ts          the contract and the copy: what the route is
  strings.ts       every word the running tool shows, one typed table
  options.ts       the option fields as data (required if anything is a preset of it)
  logic.ts         pure functions; no React, no DOM
  logic.test.ts    Vitest
  Tool.tsx         'use client' default export, built on a shell
  tool.e2e.ts      optional Playwright test of this route
  *.worker.ts      optional Web Worker
```

Required for a tool: `meta.ts`, `logic.ts`, `logic.test.ts`, `Tool.tsx` — the generator refuses a folder missing one (`scripts/generate-registry.mjs:42, 139-143`). A **preset** folder holds `meta.ts` and at most `tool.e2e.ts` (`scripts/generate-registry.mjs:44, 128-134`). `options.ts` is required only when the tool hosts presets (`scripts/generate-registry.mjs:45-46, 170-175`). `strings.ts` is required as soon as the tool shows a word, enforced by a lint rule (`docs/ADDING_A_TOOL.md:128-131`).

Three worked examples, one per kind of route:

- Calculator, `calc/unit-converter`: `Tool.tsx` is 19 lines — `CalculatorShell` with `fields`, two titles and a **pure synchronous** `compute` (`src/tools/calc/unit-converter/Tool.tsx:1-19`). Its `options.ts` is 35 lines and shows the "static fields, one per case, `when`" workaround for a control whose choices depend on another field (`src/tools/calc/unit-converter/options.ts:16-35`).
- Text transform, `text/case-converter`: 21-line `Tool.tsx`, one `select` field, everything else in the shell (`src/tools/text/case-converter/Tool.tsx:10-21`, `options.ts:5-7`).
- File converter, `image/image-resizer`: 175 lines, because it must narrow the format menu to what the browser writes before rendering the shell (`src/tools/image/image-resizer/Tool.tsx:36-51`), and lazily imports its engine and logic inside `convert` (`Tool.tsx:67-87`). PDF equivalents: `pdf/merge-pdf` (`mode="combine"`, progress per file, a headline the tool words itself; `src/tools/pdf/merge-pdf/Tool.tsx:45-76`), and the file kinds come from `meta.ts`, not the component (`src/tools/pdf/merge-pdf/meta.ts:55-65`).
- Visual/canvas, `social/qr-code-generator`: `VisualShell` with `canvas: { size, draw, filename, formats, alt }` plus extra `exports` for SVG, and `persist="none"` because a QR may hold a Wi-Fi password (`src/tools/social/qr-code-generator/Tool.tsx:18-65`).

### `defineTool` fields

`defineTool` is an identity function that exists only to type the object (`src/lib/tool.ts:228-231`). The union is `OwnToolMeta | PresetToolMeta` (`src/lib/tool.ts:212`), built from:

```ts
// src/lib/tool.ts:164-185
type ToolBase = {
  slug: string; // kebab-case, equals the folder name
  category: ToolCategoryId;
  title: string; // 3-60 chars, Title Case
  description: string; // 100-160 chars: the meta description
  intro: string; // 120-900 chars of real page copy
  keywords: string[]; // 3-24
  faq: ToolFaq[]; // 2-6 {q,a}
  accepts?: ToolAccepts;
  produces?: ToolProduces;
  limits?: ToolLimits;
};

// src/lib/tool.ts:188-199 — a tool with code
type OwnToolMeta = ToolBase & {
  related: string[]; // 2-8 ids, may point at unbuilt tools
  flags?: ToolFlags;
  howItWorks: string[]; // 2-6
  preset?: undefined;
};

// src/lib/tool.ts:202-210 — a route that renders another tool
type PresetToolMeta = ToolBase & {
  preset: ToolPreset; // { of: 'category/slug', values: {...} }
  related?: string[];
  howItWorks?: string[];
  flags?: undefined; // the host's flags apply
};
```

Three of the four optional groups are the interesting ones:

```ts
// src/lib/tool.ts:141-155
type ToolLimits = {
  maxInputBytes?: number; // largest single file
  maxTextBytes?: number; // never above 32 MiB
  maxFiles?: number; // never above accepts.maxFiles
  maxTotalBytes?: number;
  warnBytes?: number; // warn, never refuse
};

// src/lib/tool.ts:35-67 — the exceptions the page must declare
type ToolFlags = { heavy?; needsWorker?; needsIsolation?; network?; sandbox?; persists? };
```

`accepts` is the file-launcher contract: `kinds` are tokens over a ~100-kind table, plus `minFiles`/`maxFiles`, a human `action` ("Merge"), an `intent` (`convert`, `edit`, `organize`, `extract`, …), `relevance` 0-100, `bestFor`, `boostWhen`, `demoteWhen`, `mustInclude`, `mixedKinds`, `prefersMany`, and pasted-text `text` signals (`src/lib/tool.ts:94-128`). `ResolvedTool` fills a preset in from its host so nothing downstream knows the difference (`src/lib/tool.ts:218-255`).

Validation is code, not documentation: `validateToolMeta` checks lengths, Title Case, token names, duplicates, copy similarity (`src/lib/tool.ts:512`), and `validatePreset` rejects a preset whose values a host control could not produce and whose copy is more than 60% similar to the host's (`src/lib/tool.ts:727, 772`, `DUPLICATE_COPY = 0.6` at `:720`).

A tool's own words live beside it, typed from the English: `defineStrings('text/case-converter', { convertTo: 'Convert to', … })`, `s.convertTo` (`src/tools/text/case-converter/strings.ts:3-13`; mechanism at `src/lib/strings.ts:75-81`). A sentence with a value in it is a function, so a translation can reorder it (`src/lib/strings.ts:1-30`).

### How the registry is generated from folders

`scripts/generate-registry.mjs` reads `src/content/categories.ts` for the fixed category ids (`:56-63`), then walks `src/tools/*/*/` (`:83-146`):

- A folder's `meta.ts` is _read as text_, not executed: a `preset:` property at the start of a line makes it a preset, and its host id is extracted by regex (`:69-76`).
- Presets are checked: not of itself, host exists, host is not itself a preset, host has `options.ts` (`:149-177`).
- Output, all into gitignored `src/generated/` (`:3-16`):
  - `registry.ts` — one static import per `meta.ts` (`:186-212`).
  - `hosts/<category>.tsx` — `createToolHost('pdf', { 'merge-pdf': () => import('@/tools/pdf/merge-pdf/Tool'), … })`; a preset's slug maps to its **host's** `Tool`, wherever the host lives (`:229-245`).
  - `preset-fields.ts` — the host's `fields` imported for value validation, server and tests only (`:214-227`).
- It runs before `dev`, `build`, `lint`, `typecheck` and `test`, and in watch mode during dev (`package.json:24-36`, `scripts/generate-registry.mjs:302-330`). Nothing generated is committed: that is what lets many tool branches merge without conflicts (`scripts/generate-registry.mjs:14-16`).
- The category route is twelve fixed folders rather than one `[category]` route, so a tool page's loader map carries ~50 siblings, not 800 (`docs/ARCHITECTURE.md:195-197`; e.g. `src/app/pdf/[slug]/page.tsx:1-16` imports only `@/generated/hosts/pdf`).

The host wrapper is small and worth reading: lazy import, skeleton while it arrives, an error boundary with retry, chunk-load-failure detection with one automatic reload, and `data-tool-ready` for tests (`src/site/tool-host.tsx:153-239`).

### Presets

A preset is a **route with its own page, title and copy** that renders another tool (its host) with different starting values; the host's other options stay available (`docs/ADDING_A_TOOL.md:493-496`). The whole folder is one file:

```ts
// src/tools/business/emi-calculator/meta.ts:3-44 (abridged)
export default defineTool({
  slug: "emi-calculator",
  category: "business",
  title: "EMI Calculator",
  description: "…",
  intro: "…",
  keywords: ["…"],
  faq: [{ q: "…", a: "…" }],
  preset: {
    of: "business/loan-calculator",
    values: { amount: 500_000, annualRate: 10.5, years: 5 },
  },
});
```

How a preset becomes a route, end to end:

1. The generator sees `preset.of` and emits the **preset's own slug** into the category host, pointing at the host's `Tool` (`scripts/generate-registry.mjs:234-235`).
2. `generateStaticParams` lists the preset's slug like any other (`src/app/pdf/[slug]/page.tsx:6-8`), so the preset gets its own HTML, `<title>`, copy, JSON-LD and sitemap entry.
3. `resolveTool` merges the host's `related`, `howItWorks`, `flags`, `accepts`, `produces` and (tightenable) `limits` into the preset (`src/lib/tool.ts:238-255`).
4. `ToolPage` passes the preset's `values` in the `ToolRuntime`, and the shell seeds its fields from them (`docs/ARCHITECTURE.md:135-141`, `docs/SHELLS.md:28-38`).
5. On a route whose shell mirrors state into the URL, only what differs from _that route's_ starting point is written, so a copied link reopens the preset in the same state and Reset returns to the preset's values (`docs/ADDING_A_TOOL.md:553-559`).

Rules that make this safe, all machine-checked: copy must be the preset's own (search engines treat two identical pages as one), `accepts` must be a subset of the host's, `limits` may only tighten, never add fields, never copy `Tool.tsx` (`docs/ADDING_A_TOOL.md:530-551`, `src/lib/tool.ts:727-780`).

Scale check: 201 presets of 845 routes (~24%), matching the doc's "about 20%" claim (`docs/ARCHITECTURE.md:971-972`).

## Shells

Six shells, one per interaction pattern, exported from one barrel (`src/shells/index.ts:1-43`). Each does four things for you: seeds options from a preset, accepts `initialValues`, offers the MIME types and file counts declared in `meta.ts`, and refuses input over `limits` **without reading it** (`docs/SHELLS.md:23-60`). Every shell ends in the same result bar (what was made, then Save, Copy, Share, Print, one filled button) and takes Ctrl/Cmd+Enter to run and Ctrl/Cmd+S to save (`docs/SHELLS.md:40-48`).

| Shell                | Handles                                                        | Key props (`src/shells/…`)                                                                                                                                                                                                       | Tools using it |
| -------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `TextTransformShell` | text in, text out, live, debounced                             | `transform(input, options, signal) → string \| {output, notice}`, `fields`, `initialValues`, `sample`, `input`, `output`, `swap`, `runOnEmpty`, `delayMs` (`TextTransformShell.tsx:48-…`, doc `docs/SHELLS.md:151-161`)          | **101**        |
| `FileConverterShell` | files in, files out, queued, progress, cancel                  | `mode: 'each' \| 'combine'`, `convert` / `combine(files, options, {signal, progress})`, `describe`, `thumbnails`, `autoRun`, `minFiles`, `headline`, `actionLabel`, `zipName` (`FileConverterShell.tsx:102-122`, doc `:217-229`) | **108**        |
| `CalculatorShell`    | form in, figures out, recalculated on every change, hash state | `compute: (values) => Readout` (pure, sync, runs during render), `persist: 'hash' \| 'none'`, `layout`, `formExtra`, `resultExtra`, `headline` (`CalculatorShell.tsx:33`, doc `:317-325`)                                        | **128**        |
| `InspectorShell`     | text or file in, structured readout out                        | `inspect({text, file}, options, {signal, progress}) → Readout`, `source: 'text' \| 'file' \| 'both'`, `input`, `file`, `optionsPlacement`, `report`, `layout` (`InspectorShell.tsx:77`, doc `:354-363`)                          | **65**         |
| `VisualShell`        | controls beside a live preview, export                         | `canvas: { size, draw, filename, formats, alt, readsPixels? }`, `preview`, `code`, `exports`, `source`, `footer`, `persist` (`VisualShell.tsx:40-…`, doc `:386-423`)                                                             | **61**         |
| `GeneratorShell`     | options in, values out, on demand, bulk                        | `generate(options, index)`, `noun`/`nounPlural`, `bulk: {default, max} \| false`, `detail`, `headline`, `persist` (`GeneratorShell.tsx:28`, doc `:278-286`)                                                                      | **19**         |

Counts: `grep -c "<TextTransformShell"` over `src/tools/*/*/Tool.tsx`, same for each shell; 644 `Tool.tsx` files in total, so 482 shell users and 162 tools on custom layouts (the interactive editors: PDF editor, image editor, video). Errors are a typed `ToolError` thrown from `logic.ts`, which the shell shows verbatim and never treats as a bug (`src/lib/errors.ts:1-20`).

The shells are not a design system: they are the _behaviour_ contract. Colour, type, spacing and components come from `src/ui` and tokens (`docs/SHELLS.md:944-993`).

## Page weight, routing, SEO, search, offline, CSP, theming

### Page weight

`pnpm weight` (`scripts/page-weight.mjs`) reads the built `out/`, sums every `<script src>` in each page's HTML, and on a tool page adds the chunks its host loads on mount (`scripts/page-weight.mjs:1-25`). Bytes are gzip level 9, KB = 1024 B; code loaded on first use, CSS and fonts are not counted (`:11-21`). "Shared" is the intersection across all pages; "own" is total minus shared (`:68-73`). A tool page's allowance grows by `perToolInCategory` bytes because the category loader map is on every page in that category (`:88-101`).

Budget file (`page-weight.config.json:186-203`): home 153,600 B, category 151,552 B, other pages 163,840 B, shared 151,552 B, tool total 195,072 B, tool own 45,056 B, +48 B per tool in the category. Measurement history and the reasoning for each raise are kept in the same file (`:12-184`); measured figures at the last batch: shared 149,942 B, home 152,752 B, tool pages 167,327-195,930 B, own up to 45,988 B (`:163-183`). About 134 KB of the shared code is React and the framework, leaving ~11 KB for the whole site chrome (`docs/ARCHITECTURE.md:311-312`).

Two enforcement paths, because a static read cannot tell an `import()` that waits for a click from one that runs on mount: the smoke test loads every page and counts what the browser actually fetched before any interaction, against the same budgets (`docs/ARCHITECTURE.md:291-298`). A page that genuinely must load more gets a named `exceptions` entry with a measurement and a reason (`page-weight.config.json:10, 203`).

### Routing and how a tool page loads

Four steps: prerendered HTML with copy, related tools and JSON-LD; the category host mounts and `import()`s the one tool; the tool renders client-only so it can touch browser APIs without hydration mismatches; heavy libraries load later still (`docs/ARCHITECTURE.md:231-241`). Twelve fixed category folders instead of one dynamic route (`:195-197`).

### SEO

Titles are 30-65 characters and descriptions 100-160, in code (`src/lib/page-copy.ts:11-12`), and every page is held to them at build time by validation and by `scripts/site-health.mjs`, which reads the finished export and checks a visible `<h1>`, both ranges, a self-canonical, parseable JSON-LD, `BreadcrumbList` everywhere but home, the trust pages present and free of vendor names, and at least four external sources on `/methodology/` (`docs/ARCHITECTURE.md:208-226`). Indexing is off unless `NEXT_PUBLIC_ALLOW_INDEXING=true`; per-device pages (`/favorites/`, `/recent/`, `/settings/`) stay `noindex` in every build (`docs/ARCHITECTURE.md:606-609`).

### Search

A dependency-free ranked matcher: whole-query title match, then title words, `keywords`, id, description; every typed word must match something; tolerates prefixes, plurals, one or two typos, a swapped pair in a three-letter word, and a 3-letter-with-no-spaces form; plus site-wide synonyms (`docs/ARCHITECTURE.md:383-387`). "X to Y" queries put converting tools that take X and produce Y first (`:389-392`); ties are broken by a hand-kept popularity list, never lifting a weaker match above a better one; a preset sits just below its host (`:393-395`). It never returns nothing: a "not here yet" row, the named category, eight tools, "Show N more", then the closest match with one word dropped (`:396-400`). Quality is pinned by a table of real phrases each with its required top-five (`e2e/search-phrases.json`, `:401-404`). The index is a static `/search-index.json`, one compact row per tool, fetched only when search is used (`:264-268`, `src/app/search-index.json/route.ts:1-11`).

### Offline

A hand-written classic service worker, no dependencies, written by the build with its config prepended (`src/sw/sw.js:43-57`, `scripts/build-offline.mjs:63-66`). Four caches: pages, static hashed assets, misc, and a vendor cache keyed by vendor manifest version (`src/sw/sw.js:45-50`). Strategy: HTML network-first with a 4 s stall fallback to the saved copy then `/offline/`; `/_next/static/` and `/vendor/` cache-first; small root files network-first; never touched: cross-origin, non-GET, range requests, and `robots.txt`/`sitemap.xml`/the IndexNow key (`docs/ARCHITECTURE.md:353-359`). The novel part: the build appends an HTML comment to each page listing every chunk that page _can_ load later, so the worker learns a page's needs from the page itself and a saved page can never be paired with a different build's files (`scripts/build-offline.mjs:2-16, 52-61`). Engines are never precached; they are saved on first use, and an engine folder without a rule fails the build (`docs/ARCHITECTURE.md:348-352`). Opening a page saves it; shell pages (`/`, `/favorites/`, `/recent/`), `/offline/`, the manifest, icons, search index and file index are saved at install (`scripts/build-offline.mjs:34-50`). A test asserts that responses served from the cache still carry the security headers (`docs/ARCHITECTURE.md:375-376`).

### CSP and headers

`vercel.json` is the single source; dev and the e2e server both read it (`docs/ARCHITECTURE.md:580-582`, `next.config.ts:17-40`). The policy: `default-src 'self'`, `connect-src 'self' blob: data:`, `'wasm-unsafe-eval'`, `worker-src 'self' blob:`, no `object`, `frame-ancestors 'none'` (`vercel.json:14`). `script-src` must include `'unsafe-inline'` because a static export inlines hydration data and has no per-request nonce — the guarantee is that no external script source and no outbound connection is allowed (`docs/ARCHITECTURE.md:584-591`). COOP `same-origin` and CORP `same-origin`, but **no COEP**, so no `SharedArrayBuffer` and no multi-threaded WASM (`:592-597`; `vercel.json:16-23`). Cache headers: immutable for hashed assets, a day for `/vendor/`, `no-cache` for `sw.js` (`vercel.json:46-72`). Analytics and error reports are compiled in only on Vercel production; everywhere else the code is not in the bundle at all (`next.config.ts:42-72`, `docs/ARCHITECTURE.md:620-655`).

### Theming and strings

Colours are CSS custom properties with light/dark values exposed to Tailwind as semantic tokens; an inline `<head>` script sets `data-theme` from the saved preference or the system setting before first paint, so there is no flash, and the same script reserves the height of the favourites/recents rows so the home page does not jump (`docs/ARCHITECTURE.md:570-576`). Strings are a property read with no message parser: `defineStrings(namespace, english)` returns an object whose keys resolve through a per-locale override map at read time (`src/lib/strings.ts:57-81`), with `Intl.PluralRules` for plurals (`:137-148`), and `stringsFor(table, locale)` for a static build that renders many languages in one process (`:118-127`). English only today; adding a locale is files beside each `strings.ts`, typed so a stale key fails to compile (`docs/ARCHITECTURE.md:150-176`).

## Licence pipeline

One pipeline produces the gate, the credits page and the notice files, so they cannot disagree; it runs before dev, build, lint, typecheck and test (`package.json:24`; `docs/ARCHITECTURE.md:764-768`).

1. **Walk** from `dependencies` through installed dependencies, installed optional deps and required peers — the closure client code can import. Native binaries for one platform are set aside only when named, with their licence, in `NATIVE_BINARIES` (`docs/DEPENDENCIES.md:601-613`).
2. **Gate**: each package's `license` is parsed as SPDX and must be satisfiable from an allow-list (`MIT, MIT-0, ISC, 0BSD, BSD-2, BSD-3, Apache-2.0, Zlib, BlueOak-1.0.0, Unlicense, CC0-1.0`, plus PSF/CC-BY data and OFL fonts); a choice such as `MPL-2.0 OR Apache-2.0` passes on the permissive branch (`scripts/licenses/policy.mjs:23-43`, `docs/DEPENDENCIES.md:534-541`). `MPL`, `EPL`, `CDDL`, `SSPL`, `UNLICENSED` and an unparseable field all fail (`:540-541`). On failure it prints the package, licence, who requires it and what to do, and exits 1 before writing anything (`docs/ARCHITECTURE.md:775-781`).
3. **Copyleft** passes only for a component named, with its exact version, in `COPYLEFT_EXCEPTIONS`. There are three today: Liberation Sans font files inside pdf.js (GPL-2.0 + font exception), LAME 3.100 inside `wasm-media-encoders` (LGPL-2.0-or-later), and `libheif-js` 1.23.5 / libde265 (LGPL-3.0) (`scripts/licenses/policy.mjs:71-130`, `docs/DEPENDENCIES.md:552-556`).
4. **Report**: per package, its own `LICENSE`/`NOTICE` files copied verbatim (or the standard text plus a sentence when it ships none); per engine, its hand-kept record in `third-party/engines.json` (packages, build commit, and every library linked in with its licence and upstream file); per bundled upstream (React, Node and legacy polyfills inside `next`), a record in `third-party/bundled.json` for one exact version (`docs/ARCHITECTURE.md:782-789`, `third-party/README.md:17-34`).
5. **Write**: `src/generated/licenses.ts` for the page and `public/notices/` one file per package plus `THIRD-PARTY-NOTICES.txt` (`docs/ARCHITECTURE.md:789-791`). ~0.5 MB of licence text exists and none of it is in a script bundle; the end-to-end suite asserts that (`:795-803`).

**How LGPL WASM is handled as separate files.** Policy allows the LGPL in exactly one form: served from our own origin as its own unmodified file, loaded by URL at run time, in a worker, never compiled into the site's scripts (`scripts/licenses/policy.mjs:132-146`; `SEPARATE_FILE.condition` at `:145`). Four machines hold that:

- the gate refuses an LGPL exception without the form, a reworded condition, or an entry that does not name its served files, copyright notices and source (`docs/DEPENDENCIES.md:570-572`);
- a unit test fails if anything under `src/` imports the LGPL package, or the permissive package it comes in — the helpers reach the files only by URL, in a worker (`:573-575`);
- `scripts/licenses/separate-files.mjs`, part of `pnpm build`, fails if any of the library's bytes (or their base64, or its `bundleMarkers` strings) appear anywhere in the export outside `/vendor/` (`:576-579`; `scripts/licenses/policy.mjs:111-113`);
- `/licenses/` shows, per library, version, licence, copyright notice, the upstream file it was read from, source repo and tag, the LGPL and GPL texts served beside it, the served files with their SHA-256, and how it was built (`:580-585`).

`pnpm licenses:check` runs steps 1-3 and writes nothing; it is a step in `pnpm check` (`package.json:25, 39`). Vendored binaries are pinned by `vendor-manifest.json` (size, SHA-256, source package+version for every file under `public/vendor/`), which the copy script recomputes and refuses to contradict (`docs/ARCHITECTURE.md:756-762`).

## Adopt / adapt / skip

Our files: `src/catalog/{types,tools,paths,index}.ts`, `src/tools/load.ts`, `src/routes/(catalog)/tools/$slug.tsx`, `vite.config.ts`, `public/_headers`, `wrangler.jsonc`, `.agents/rules/{tools,engines,frontend,seo,catalog}.md`.

| Mechanism (theirs)                                                                                          | Verdict                                | What exactly changes here                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Folder = route, `meta.ts` + `logic.ts` + `logic.test.ts` + widget** (`ADDING_A_TOOL.md:113-131`)          | **Adopt**                              | Add `src/tools/<slug>/meta.ts` as the tool's own contract; keep `index.tsx` as the widget (our rule's name, `.agents/rules/tools.md:5-10`); add `meta.ts` to the anatomy in that rule. `logic.ts` + test already is our rule.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Registry generated by a Node script into gitignored files** (`generate-registry.mjs:3-24`)                | **Adapt**                              | We already have the lazy half: `import.meta.glob('./*/index.tsx')` in `src/tools/load.ts:5`. Add a second eager glob `import.meta.glob('./*/meta.ts', { eager: true })` in a new `src/tools/registry.ts` that builds `Map<slug, ToolMeta>` at build time; derive `src/catalog/tools.ts` from it (or make `tools.ts` the projection and keep the current public API in `src/catalog/index.ts:1-6`). No Node script, no generated folder, no watcher: Vite's glob is the generator. `prerenderPaths` (`src/catalog/paths.ts:4-10`) keeps working unchanged, so prerendering and sitemap come for free. Add one test: every `meta.ts` has a catalogue entry and every `live` entry has a `meta.ts`.                                                                                                                                                               |
| **`defineTool` with `accepts`/`produces`/`limits`/`flags`** (`src/lib/tool.ts:94-212`)                      | **Adopt, trimmed**                     | New `src/tools/types.ts`: `slug`, `title` (our `name`), `description` (our `summary`), `intro` (planned P03 how-to copy), `keywords`, `faq`, `related`, `status`. Leave `accepts`/`produces`/`limits` until the first file tool ships (P04 image, P05 PDF) — then they are the launcher's contract and worth the cost. Keep our `status: planned \| live` (`src/catalog/types.ts:24-34`) as a field they do not have.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Presets: one `meta.ts` folder, own page, own copy, host's code** (`ADDING_A_TOOL.md:491-563`)             | **Adopt**                              | Highest value per line of code for us: our `/tools/<slug>/` route already exists and `prerenderPaths` is a list, so a preset is an entry with `preset: { of, values }`, a loader that resolves to the host widget, and a `<Widget initialValues={…} />` prop. Add a `validatePreset`-style test (`src/lib/tool.ts:727-780`) rejecting copy >60% similar to the host's; that also protects the catalogue rule (`.agents/rules/catalog.md:13-15`). Do not add presets before the shell/`initialValues` mechanism exists — 201 preset routes on a host with no fields would be near-duplicate pages.                                                                                                                                                                                                                                                              |
| **Six shells** (`src/shells/`, `SHELLS.md:126-423`)                                                         | **Adapt, two first**                   | Build `TextTransformShell` and `FileConverterShell` only — they cover 209 of their 482 shell users and both of our first two categories. Implement them on ui-sdk components, not their kit: the _props_ are the valuable part (`transform`/`convert` + `signal` + `progress` + limit refusal before reading). Live in `src/components/shells/`, one file each. Add `CalculatorShell` when the calc/utilities batch starts; skip `Visual`/`Inspector`/`Generator` until a category needs them.                                                                                                                                                                                                                                                                                                                                                                 |
| **`options.ts` field DSL + URL-hash state** (`SHELLS.md:62-124`)                                            | **Adopt**                              | `src/ui/fields.ts`: `field.select/segmented/number/slider/text/toggle/color` returning typed values, `defaultValues`/`startingValues`/`serializeValues`/`parseValues`. This is what makes presets, shareable links and calculators cheap. Keep it dependency-free (~200 lines) rather than porting theirs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **`defineStrings` typed string tables** (`src/lib/strings.ts`)                                              | **Adapt, later**                       | Adopt the mechanism (one table per tool, functions for sentences, property-read lookup) when i18n or a second language is actually decided; it is cheap to retrofit only if tools already keep words in one place. Until then: keep copy in `meta.ts` and component-local constants, and skip their hard-coded-strings lint rule — it costs a lint plugin and an exemption list for no user-visible gain in one language.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **`page-weight.mjs` budgets** (`page-weight.config.json:186-203`)                                           | **Adopt**                              | New `scripts/page-weight.mjs` that reads `dist/client/**/index.html`, sums `<script src>` gzip-9 plus the tool route's dynamic import (Vite's manifest `dist/client/.vite/manifest.json` gives the chunk graph — cleaner than parsing a Next loader map), and a `page-weight.config.json` with home/category/page/tool budgets. Wire as `bun run weight`, and add it to `deploy:check` and the CI gate. Set the first budgets from a measurement, not from their numbers: our shared chunk is React 19 + router only.                                                                                                                                                                                                                                                                                                                                          |
| **`site-health.mjs`: audit the finished export** (`ARCHITECTURE.md:208-226`)                                | **Adopt**                              | New `scripts/site-health.mjs` over `dist/client/`: one `<h1>`, title ≤ 60 (`seo.md:7`), description = summary, self-canonical, JSON-LD parses, `/404.html` present and `noindex`, no page missing from `sitemap.xml`. Run it at the end of `bun run build`, so a broken page fails the build rather than the visitor. This is the cheapest thing on the list and the one our rules already promise (`.agents/rules/seo.md:5-12`).                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Offline service worker + per-page chunk-list comment** (`build-offline.mjs:2-16`, `src/sw/sw.js`)         | **Adapt, phase 2**                     | The idea (a page carries the list of files it may need, so page and files come from one build) transfers; the implementation does not, because it reads Next's build output and `_next/static`. Vite equivalent: post-build step over `dist/client` writing `<!--offline {…}-->` from `manifest.json`, plus a hand-written `public/sw.js`. Defer until there are enough tools that offline is a reason to come back, and until `public/_headers` sets `sw.js: no-cache`.                                                                                                                                                                                                                                                                                                                                                                                       |
| **Ranked fuzzy search + `/search-index.json`** (`ARCHITECTURE.md:381-404`)                                  | **Adapt, later**                       | Our catalogue is bundled and small, so a client-side filter over `tools` is enough until ~150 tools. When it stops being enough: adopt the _behaviour_ (every word must match, prefixes/plurals/one typo/"mp4 to mp3" intent ranking, never-empty answer) in a new `src/lib/search.ts`, and keep the phrase table as a test. Skip the separate index route until the catalogue no longer fits in the page's JS budget.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **`vercel.json` as the single source of headers, read by dev and the test server** (`next.config.ts:17-40`) | **Adapt**                              | We already have `public/_headers` (`public/_headers:1-10`) but no CSP and no COOP/CORP. Add: `Content-Security-Policy` with `default-src 'self'; connect-src 'self' blob: data:; worker-src 'self' blob:; img-src 'self' blob: data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests` and `'wasm-unsafe-eval'` **only** on the routes that load WASM (per-path blocks, as `.agents/rules/engines.md:32-34` already requires for COOP/COEP), `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, and keep our current `strict-origin-when-cross-origin` referrer unless we decide otherwise. `script-src` keeps `'unsafe-inline'` for the same reason they need it (prerendered hydration data, no nonce). Add a `sw.js` `no-cache` block when the worker lands. |
| **Theme boot script before first paint** (`ARCHITECTURE.md:570-576`)                                        | **Adopt**                              | One inline script in `src/routes/__root.tsx` `<head>` setting `data-theme` from storage/system before paint. Skip the favourites/recents height reservation (we have neither).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Licence walk + SPDX gate + notices** (`policy.mjs`, `generate-licenses.mjs`)                              | **Adopt the gate, skip the exception** | New `scripts/licenses/check.mjs`: walk installed deps, parse each `license` as SPDX, allow-list exactly our rule's licences (`MIT, Apache-2.0, BSD-2/3, ISC, MPL-2.0, Zlib` per `AGENTS.md:40`), fail loud with the requiring path. Because we permit MPL-2.0 and refuse LGPL/GPL outright, their `COPYLEFT_EXCEPTIONS`/`SEPARATE_FILE` machinery is **not** for us: no exception list at all, and a test that no `src/` file imports an LGPL package. Their `third-party/engines.json` hand-record + marker test is worth copying in spirit only when we vendor a WASM engine whose `package.json` cannot describe what is inside it.                                                                                                                                                                                                                         |
| **`guard-tool-branch.mjs` (a tool PR may touch only its folder)**                                           | **Skip**                               | It exists to keep hundreds of parallel contributor branches conflict-free. We are one owner and one branch; our equivalent is the one-entry-per-tool catalogue rule (`.agents/rules/catalog.md:7-11`) plus the glob registry, which already removes the shared-file edit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **`new-tool.mjs` scaffolder** (`package.json:49`)                                                           | **Adopt, small**                       | `scripts/new-tool.mjs <slug> --shell text                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | file`writing`meta.ts`with`TODO:`copy,`logic.ts`, `logic.test.ts`, `index.tsx`, and appending the catalogue entry. Their rule "the build fails while a `TODO:` remains" is the valuable half. |
| **`ToolError` as the one typed failure** (`src/lib/errors.ts:1-20`)                                         | **Adopt as-is**                        | `src/lib/errors.ts`: message written for the person, optional `detail`, optional `retry`; shells show it verbatim, anything else is a bug. It is 20 lines and it is what makes "errors are shown, not thrown away" (`.agents/rules/tools.md:20`) mechanical.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **`tool.e2e.ts` beside the tool + a smoke test over every route** (`ARCHITECTURE.md:834-872`)               | **Adapt**                              | We have Vitest only. Adopt the _shape_: a Playwright project that visits every `prerenderPaths()` entry, fails on console errors, failed/off-site requests, sideways scroll and serious axe violations, and picks up new tools automatically. Defer until more than ~20 routes exist, then it pays for itself.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **`sideEffects: ['**/*.css']` so unused shells drop out** (`package.json:16-18`, `ARCHITECTURE.md:80-83`)   | **Adopt**                              | Add the same field to our `package.json` when shells arrive. It is one line and it is what keeps a page from carrying all six shells.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Vercel analytics, Sentry error reports, IndexNow, `/llms.txt`, `/tools.json`**                            | **Skip** (analytics/errors/IndexNow)   | No backend, no accounts, no vendor beacons (`AGENTS.md:36`); error reports and page-view counting are the two things they allow to leave the device and we are not adding that. `/llms.txt` and `/tools.json` are cheap and perhaps later, but not part of this decision.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Strings/content split (`src/content/` for categories, popular, synonyms, not-yet)**                       | **Adapt**                              | Our `src/catalog/categories.ts` already holds categories; when search lands, add `synonyms` and a hand-kept `popular` list beside it. The "not here yet" list is a nice touch for a site that will answer queries about tools it does not have.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## Risks

**Provenance.** The repo states no origin, and the one mention of the benchmark is a denial of affiliation: `namesake: { name: 'Jellykit', domain: 'jellykit.site', creator: 'Abhinav Jha' }` with `independenceNote: 'Independent browser toolbox, not affiliated with jellykit.site.'` (`src/site.config.ts:29-40`). `README.md:3` says it is "the open-source codebase behind openjellykit.com"; the licence names "Open Jellykit contributors" (`LICENSE:3`). Git history is one 6,056-file, 719,042-line commit dated 2026-12-06 23:36 UTC, authored by `Open Jellykit Team <hello@openjellykit.com>` with the message "Initial public release of Open Jellykit" (`git log 77bf2a4`), then 33 commits over a week. There is no "derived from", "extracted from" or attribution commit anywhere in that history. Combined with the brief's finding (327 shared slugs with Jellykit, 201 identical titles, no identical descriptions), the honest reading is: **same product, re-skinned copy, relabelled codebase, with the resemblance explicitly disclaimed.** Consequences for us:

- Their **descriptions, intros, FAQs, `howItWorks` and keywords are the highest-risk text in the repo** — a whole-catalogue rewrite of another product's copy that itself was written for the same set of pages. We must not read them while writing our copy. Our rule already says exactly this (`.agents/rules/catalog.md:13-15`), and this repo is the strongest argument for keeping it.
- **Code and architecture are safe** under MIT _and_ under our own house rule only if we write our own implementation; we should take the design, not the files. Anything we do lift must carry its MIT notice.
- **Names are not safe either**: 327 shared slugs means slugs are evidence of the derivation, not of our own taxonomy. Our slugs are already our own (`word-counter`, `pdf-merge`) and permanent once live (`.agents/rules/catalog.md:8`).

**Quality signals — good.** 908 unit test files, 18 shared e2e specs, 423 per-tool browser tests, one real `TODO` in `src/tools`. Validation is unusually concrete: title case, copy length, file-kind tokens, preset values against the host's fields, copy similarity ≤ 0.6, engine records checked against binary markers, licence gate over the real tree, service worker run in a sandbox. Docs are 340 KB and are the contract, with the type file as the reference. The page-weight config keeps a measurement history with reasons for every raise, which is the single best sign that the numbers are real.

**Quality signals — caution.** The first commit is 719k lines with no review history, so the test suite proves internal consistency, not correctness against an adversary; 845 routes × 5 browser projects is a large surface, and the docs themselves admit what automation cannot see ("check by hand before a release", `docs/ARCHITECTURE.md:562-568`). Some files are large by any standard (`src/lib/error-reports.ts` 29 KB, `file-detect.ts` 36 KB, `scripts/licenses/licenses.test.mjs` 62 KB); the shells are 600-1100 lines each. Copying the _shape_ of this at our size would be over-engineering.

**Maintenance.** 34 commits in ~7 days by one team, with a fast, force-of-nature style (batch commits adding 5-30 tools, "perf & stability" sweeps across 800 tools). No release tags, no `CHANGELOG`, no stated governance. Docs and code move together today because the same people write both; nothing suggests the docs are generated or tested as a whole. Treat the docs as _their_ description of _their_ code at `24202e2`, not as a stable spec.

**Stack mismatch, concretely.** Server components, `/_next/static/`, Next's loader-map format, `next/link` prefetch behaviour, Vercel analytics/Sentry rewrites, `generateStaticParams` — none of that transfers. Anything we adopt must be re-derived against TanStack Start's prerender, Vite's manifest and Cloudflare's `_headers`. The parts that do transfer are the contract, the shells' props, the budgets, the licence gate and the audit scripts.

**Scope.** 845 tools and 106 engines is a product decision, not an architecture: adopting the architecture does not oblige us to adopt the catalogue. The architecture works at 20 tools; the page-weight, search and offline layers only start to matter after ~100.

## Sources

Reference clone root: `C:\Users\patel\Desktop\personal\16tools.site\.internal\reference\openjellykit` (paths below are relative to it unless prefixed `our:`).

**Docs**

- `docs/ARCHITECTURE.md:9-18` stack; `:20-50` layout; `:52-83` layers and side-effect-free rule; `:85-115` registry and presets; `:117-148` tool contract and runtime; `:150-176` strings; `:178-200` routes and fixed categories; `:202-229` search/SEO/trust; `:231-245` how a tool page loads; `:247-281` keeping pages light; `:283-328` page weight; `:330-379` offline; `:381-404` search; `:406-479` home page; `:481-568` files-first; `:570-576` theming; `:578-618` CSP, headers, indexing; `:620-731` analytics and error reports; `:733-762` self-hosted engines and vendor manifest; `:764-809` licence pipeline; `:811-915` testing; `:917-960` e2e selection; `:962-985` sweep speedups; `:986-1055` CI and deploying.
- `docs/ADDING_A_TOOL.md:26-56` one rule and branch guard; `:58-77` tool/preset/engine decision; `:79-111` quick start; `:113-131` folder anatomy; `:133-160` meta.ts example; `:491-563` presets; `:565-610` engines and UI areas.
- `docs/SHELLS.md:23-60` what every shell does; `:62-124` fields DSL; `:126-168` TextTransform; `:170-254` FileConverter; `:256-288` Generator; `:290-329` Calculator; `:331-367` Inspector; `:369-423` Visual; `:425-478` custom layouts; `:480-670` Readout and ResultBar; `:944-993` tokens; `:993-1115` motion.
- `docs/DEPENDENCIES.md:519-543` licence policy table; `:545-556` copyleft exceptions; `:558-597` LGPL as separate files; `:599-621` what the gate does not see; `:623-647` requesting a dependency.
- `third-party/README.md:17-34` records and their consumers; `:69-88` updating an engine.

**Code**

- `src/lib/tool.ts:35-67` flags; `:94-128` accepts; `:131-139` produces; `:141-155` limits; `:157-162` preset; `:164-212` tool meta union; `:218-255` resolved tool and `resolveTool`; `:512` `validateToolMeta`; `:720-780` duplicate-copy threshold and `validatePreset`.
- `src/lib/strings.ts:1-30` rationale; `:57-81` `view`/`defineStrings`; `:92-127` register/setLocale/stringsFor; `:137-163` plural and `code`.
- `src/lib/errors.ts:1-20` `ToolError`.
- `src/lib/page-copy.ts:11-40` title/description ranges and `composeTitle`.
- `src/shells/index.ts:1-43` shell barrel; `src/shells/{TextTransform,FileConverter,Generator,Calculator,Inspector,Visual}Shell.tsx` prop types at `48`, `102-122`, `28`, `33`, `77`, `89`.
- `src/site/tool-host.tsx:153-239` `createToolHost`, skeleton, error boundary, retry, `data-tool-ready`.
- `src/site/registry.ts:106-260` `allTools`, `relatedTools`, `toolRuntime`, preset shelves.
- `src/app/pdf/[slug]/page.tsx:1-16` one category route; `src/app/search-index.json/route.ts:1-11` the index route.
- `src/site.config.ts:17-45` site identity, `namesake` and `independenceNote`.
- `src/sw/sw.js:43-70` cache names and constants; `:131-190` page paths, page-needs parsing; `:406-426` install/activate; `:533-600` fetch and message handlers.
- `src/tools/text/case-converter/{meta.ts:3-56,Tool.tsx:10-21,options.ts:5-7,strings.ts:3-13}`.
- `src/tools/calc/unit-converter/{Tool.tsx:8-19,options.ts:16-35}`.
- `src/tools/image/image-resizer/Tool.tsx:36-135` format narrowing, lazy engine import, `convert`.
- `src/tools/pdf/merge-pdf/{Tool.tsx:16-79,meta.ts:3-66}`.
- `src/tools/social/qr-code-generator/Tool.tsx:18-75`.
- `src/tools/business/emi-calculator/meta.ts:3-44` a whole preset folder.

**Scripts and config**

- `scripts/generate-registry.mjs:3-24` what it writes and why; `:42-50` required/preset/options files; `:56-76` categories and preset detection; `:83-184` `scanTools`; `:186-245` renderers; `:254-330` generate, write-if-changed, watch mode.
- `scripts/page-weight.mjs:1-120` what is counted, measurement, shared/own, `limitsFor`, `evaluate`.
- `scripts/build-offline.mjs:2-16` purpose; `:34-66` shell pages, misc files, offline note, worker config.
- `scripts/licenses/policy.mjs:23-43` permissive list; `:71-130` the three copyleft exceptions; `:132-146` `SEPARATE_FILE`; `:153-160` licence corrections.
- `scripts/new-tool.mjs:3-27` scaffolder contract and shells.
- `page-weight.config.json:2-11` rules; `:12-184` measurement history; `:186-203` current budgets.
- `next.config.ts:17-40` dev headers from `vercel.json`; `:42-56` analytics flag; `:58-83` static export, trailing slash, env flags.
- `vercel.json:8-44` security headers (CSP at `:14`); `:46-72` cache headers.
- `package.json:16-18` `sideEffects`; `:24-53` scripts including `gen`, `licenses:check`, `weight`, `check`, `new:tool`, `guard:tool-branch`; `:55-157` dependency list.
- `.github/workflows/ci.yml:57-113` lint/typecheck/licence/unit/build/weight jobs.

**History**

- `git log --reverse --format='%h %ad %s'`: `77bf2a4` 2026-12-06 "Initial public release of Open Jellykit"; `git rev-list --count HEAD` = 34; `git show --stat 77bf2a4` = 6,056 files, 719,042 insertions; `git log -1 --format='%an <%ae>' 77bf2a4` = "Open Jellykit Team <hello@openjellykit.com>".
- `LICENSE:1-3` MIT, "Copyright (c) 2026 Open Jellykit contributors".
- `README.md:3` self-description; `:10-12` offline, weight and licence claims; `:86-90` licence note.

**Our stack (for the adopt/adapt table)**

- `AGENTS.md:36-41` browser-only, static hosting limits, our-own-copy, licence allow-list.
- `.agents/rules/tools.md:3-10` current tool anatomy; `.agents/rules/engines.md:19-34` payload hosting and per-path COOP/COEP; `.agents/rules/frontend.md:5-34` route layout, client-only widgets, trailing slashes; `.agents/rules/seo.md:5-12` title/description/canonical/JSON-LD; `.agents/rules/catalog.md:7-19` catalogue fields, permanent slugs, original copy.
- `src/tools/load.ts:1-18` existing lazy glob; `src/catalog/{types.ts:1-34,tools.ts:1-24,paths.ts:4-10,index.ts:1-6}`; `src/routes/(catalog)/tools/$slug.tsx:8-57`; `vite.config.ts:41-56` prerender and sitemap; `public/_headers:1-10`; `wrangler.jsonc:1-13`; `package.json:8-21` scripts.

**Counts used above** (re-run before relying on them): 845 `src/tools/*/*/meta.ts`; 644 `Tool.tsx`; 201 preset folders; shell uses 101/108/19/128/65/61; 106 `src/engines/*/`; 908 `*.test.ts` under `src/`; 18 `e2e/*.spec.ts`; 423 `tool.e2e.ts`; 1 case-sensitive `TODO` in `src/tools`.
