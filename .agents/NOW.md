# Now / Next

Read first. Rewrite at the end of every slice or session.

## Progress (2026-12-17)

- **Home chat is live** (deploy `11822435`, code `62dd5a6`; [PRD A02](prds/platform/A02-home-chat/README.md), [mockup](prds/platform/A02-home-chat/mockup.html)). Visitors bring their own key; the browser calls the provider directly (CSP `connect-src` now allows `https:` and loopback). Code in `src/agent/` (registry, schemas from fields, FileShelf, providers, SSE client, loop, keys) and `src/components/chat/` (composer shell prerendered, chat app and settings lazy). 20 runners in `src/agent/runners/` mirror their Tool.tsx; they do not share code with the page yet. Not yet tried against a real provider key: the owner tests with OpenRouter.
  - OpenCode Go refuses browser origins (CORS); Figma and Google Drive MCP need a server, so not offered. YouTube download or transcript fetch is impossible browser-only and against YouTube's terms: offer local transcription instead.
- **Tool UI fixes** (`2bc17ec`, deploy `2c3e857c`): choice bars never spill (labels shrink to their longest word, options wrap last); Readout rows lay out by pane width (`@container`); pane header actions wrap; theme `color-mix` in oklab (oklch hue interpolation with white tinted success and accent surfaces pink). `check:browser` layout now fails on any element spilling out of its column; it passed at 390, 1024 and 1280 px.
- Research: [browser ML models](research/2026-12-16-browser-ml-models.md) (bg0.dev uses BiRefNet via transformers.js; top 10 model tools), [browser AI chat, BYOK, MCP](research/2026-12-16-browser-ai-chat-byok-mcp.md).
- **Chat runners: 33** (12 audio/video added, `a61be60`, deploy `01e065ae`), and an unlock prompt for a device-saved key.
- **New tool `speech-to-text`** (`f7e6fe5`, deploy `b9ecf073`): Whisper tiny.en / base q8 at pinned revisions; TXT/SRT/VTT; chat runner. Verified in Chrome on WebGPU and CPU WASM (English model). The SRI wrapper and probe now live in `src/engines/transformers-runtime/`, shared by both model tools. `browser-check.mjs heights <slug...>` measures only the named tools.
- **New tool `remove-background`** (`5ce41c8`, deploy `d8a6edf3`): BiRefNet Lite/Full via `@huggingface/transformers` in a worker; models from Hugging Face at pinned revisions; the ONNX runtime wasm (26.8 MB, over the 25 MiB file cap) and its mjs load from jsDelivr with sha384 SRI through an `env.fetch` wrapper (`src/engines/background-removal/runtime.ts`). Privacy page now covers the chat (provider calls) and model downloads. Unverified: Full model, CPU/WASM path, Safari/Firefox, HEIC. Its placeholder height is not measured yet (`node scripts/browser-check.mjs heights`).
- Shared JS: tool page 120.7 KB, home 122.8 KB (gate 128,000 B). Ratchet 261 entries after the shape-name and module-mock slice.

## Progress (2026-12-16)

- **P03 Tasks 1–7 are live** (last deploy `5c96636b`, code at `1d4ef2b`):
  - sticky top bar, footer, home shelves, category cards, tool page with rail and FAQ (`2805dd0`);
  - SEO: favicon set, web manifest, `og.png` share card, WebSite / CollectionPage JSON-LD, the JSON-LD `<` escape fixed (it replaced `<` with itself), `/tools/` restyled and cut from 1.14 MB to 0.81 MB (`03b1624`);
  - Favorites and Recent: star on tool pages, home shelves, sidebar list; the store keeps each tool's card copy so home ships no catalogue map (`8a06aa3`, `a268b66`);
  - drop any file on home: BOOT_SCRIPT capture, lazy launcher, inbox hand-off to the tool (`1d4ef2b`).
  - top-bar "Open a file" on every page (`a9a0222`); `check-dist` now fails when a tool page loses a how-it-works step or FAQ answer (`469a7d1`); `/tools/` keywords load on first search (HTML 653 KB, `d30d221`); 320 px overflow from long tokens fixed and the home hero stacks below 1280 px (`4054fd6`, deploy `95bc3166`).
- Later on 2026-12-16 (`b3905b1`, `b354cf3`, then the info pages):
  - axe `landmark-unique` is clean on every tool page: the tool section has an sr-only h2 instead of a label, and Readout tables are named after their section title;
  - the ratchet delegate's patch cleared 76 entries in 71 files (virtual-piano kept: its fix wrapped the keyboard in an unlabelled `application` role);
  - `/about/`, `/privacy/` and `/licences/` (`src/components/site/info-page.tsx`, footer links). The licence list and notices come from `src/content/licences.json`, written by `node scripts/make-licences.mjs`: rerun it after a dependency change. Privacy copy states facts the code enforces (CSP `connect-src 'self'`, no cookies or analytics); keep it true when adding anything that talks to the network.
  - the 404 page threw React error 418 on any unknown path that looked like a category or tool (`/nope/`, `/tools/nope/`): the client matched `$category`/`$slug` against HTML rendered from `/404`. `src/router.tsx` now rewrites that one path to `/404` for the router only (`cc7417a`); `check:browser` covers three unknown paths so it stays fixed.
  - each tool's loading placeholder now has that tool's measured first-render height (`src/catalog/tool-heights.json`, written by `node scripts/browser-check.mjs heights` from a build; rerun after changing a tool's first screen). Merge PDF CLS 0.072 → 0; sampled tools all 0.
- Checks run 2026-12-16: all 845 tool pages at 390 px have no horizontal overflow and no page errors (scratch Playwright scan); SEO audit of 859 pages: no duplicate titles or descriptions, every page has canonical, og:image and one H1.
- Shared JS: tool page about 118.7 KB, home 119.3 KB (gate 128,000 B).
- Review traps from this batch: a delegate put all 845 tool summaries in home loader data (HTML 186 → 386 KB) — store what the client needs instead; another queried the DOM at BOOT_SCRIPT run time, when `<body>` does not exist yet and the script never reruns on client navigation — check at event time. Delegates still add `'use client'` and single quotes; strip them.

## Resume here

0. **Editors programme (owner, 2026-12-18: "full editors like jellykit/Photopea/Stirling, visual single-purpose tools, AI/MCP editing").** Live: app frame on every tool page (`1a32fae`, deploy `01e09445`; [research](research/2026-12-18-app-frame-tool-pages.md)); Photo Editor with command registry, chat runner and WebMCP, then menus, Layers (blend, opacity), History, resize, auto-enhance (`72f0967`, deploy `3d0a8cf4`); Visual/Generator shells as stage + right inspector; PDF Studio workbench (`2cace07`); category Featured sections and skip link (`c61c60a`); visual placement on the real page for add-image-to-pdf, watermark-pdf, pdf-date-stamp, add-pdf-page-numbers via shared `src/ui/pdf-place/` (`72f0967`). Also live: PDF Studio command registry, chat runner `pdf-editor` and WebMCP (`5fe0893`); visual crop-pdf with fit-every-page and 20-file batch (`2cabd8a`, `296272b`); redact-pdf box list; Photo Editor sidebar with every layer visible; PDF Studio live thumbnails (ISS-4 closed) and in-studio redact, image and signature tools (`6b0458c`, deploy `e1200058`). Then: Photo Editor AI edit with the visitor's own OpenRouter key (`800bcc1`; not yet tried with a real key); image placement stage (`src/ui/pdf-place/PlacementStage`, `ImagePlacer`) for add-text-to-image, image-overlay, image-watermark, add-logo-to-image (`d0f31aa`); pdf-bates-numbering, pdf-header-footer, meme-generator on the stage (`7f13cda`); social-image-maker as a canvas editor with layers, undo and layouts, which every per-network preset inherits (`1604e1c`, deploy `d47bd1b2`). Waiting on the owner: calculator layout mockup (one big answer + gauge, facts row, folded tables, quick examples and recent results on the left; scratchpad `calc-mockup.html`). Candidates after that: image-cropper / circle-crop / batch-crop-to-ratio on the stage, add-caption-to-image, quote-card-maker. Next, per [editors research](research/2026-12-18-editors-and-ai-editing.md): (a) one typed command registry per editor (undo patch + schema) that the UI, the chat (`src/agent`) and a WebMCP adapter all call; (b) a shared PageView + overlay so ~100 PDF/image tools place, crop and position on the real page instead of form fields; (c) Photo Editor depth: menus, blend modes, selections, history panel; (d) BYOK image edits via OpenRouter's image API. References cloned in `.internal/reference/` (pdfcraft, Graphite, excalidraw, embed-pdf-viewer, qpdf-wasm-mssio, tldraw-agent-template: read only).
1. **Home chat next:** owner tests a real key; fix what breaks; make Tool.tsx call its runner; chat `toolPath` has no locale prefix; MCP connectors (P2). Next model tools from the [research](research/2026-12-16-browser-ml-models.md): OCR (PaddleOCR), inpainting (MI-GAN), TTS (Kokoro), upscaling (Swin2SR). RAM is tight on the owner's machine: at most two delegates, `PRERENDER_CONCURRENCY=1`, targeted browser checks.
2. **P03 leftovers** ([plan](prds/platform/P03-pages/PLAN.md)): `bun run check:browser` (`scripts/browser-check.mjs`, also in CI) covers layout at 390 px, axe, and the favourites / recent / file-launcher flows; owner review at 1440 / 1024 / 390 px.
3. **Keep improving:** tool-page UI per category. Ratchet at 261 entries (`bb60782`, `4cc723e` cleared no-unknown-parameters in 60 files and type assertions in 29). Mostly kept on purpose now: effects (71) and memos (92) the compiler needs, `||` fallbacks (41), `new Array` (13), media captions (19). Still worth doing: no-shape-in-symbol-names (13), no-module-mocking (10 tests), no-deprecated (9), the last `as` in the generic shells / `fields.ts` / `hooks.ts` / tesseract `Buffer` / markdown-formatter.
4. **Owner decisions pending:** GitHub deploy secrets; Kaspersky exclusion; which shared-JS budget is the rule (110 KB in `dependencies.md` vs the 128,000 B gate); keep `allowInTypeGuards`.

## Now

**2026-12-14: all 845 OpenJellyKit tools are imported and on `main`** (repo `dilip2882/16tools`): pdf 91, image 118, media 80, code 83, data 64, text 75, design 57, calc 89, security 43, business 64, social 48, files 33. None has `flags.network`.

- **Live at https://16tools.dilip2882.com: all 845 tools** (deploy of the media memoization commit), with engine payloads under `/vendor/` (`scripts/copy-vendor.mjs`, `vendor-manifest.json`), `/llms.txt`, `/llms-full.txt`, `/tools/<slug>/index.md`, the stale-build reload and the security headers.
- **Shared JS on a tool page: 114,065 B gzip (13.9 KB left)** against the 128,000 B gate; home 110,607 B. `src/client.tsx` is our own client entry: Start's default registered the server-function adapter and pulled seroval into every page although the site has no server functions ([ISS-3](issues/closed/ISS-3-shared-page-js-at-budget.md), [research](research/2026-12-15-shared-js-budget.md)). Route `head()` functions import `#/seo/*` lazily. Tool and meta globs are split per category (`src/catalog/loaders/`); shell icons are plain SVG. Anything new on every tool page must still pay for itself. Controls that need no React (theme toggle, mobile nav drawer) live in the inline `BOOT_SCRIPT` (`src/theme.ts`) and CSS.
- **Shared type guards** live in `src/lib/guards.ts` (isString, isNumber, isFiniteNumber, isBoolean, isBigInt, isSymbol, isFunction, isObject incl. arrays, isRecord without). `anti-slop/no-runtime-typeof` allows `typeof` only inside a `value is X` predicate (`allowInTypeGuards`) or as an existence probe: use the guards, never a local copy.
- **Lazy chunks must not import what the routes import** (icons, sidebar, locales, shared messages): the bundler then splits the shared route chunks, which cost 1.7 KB on every page for the palette. Give a lazy chunk its own small copies, or pass data in.
- **Blocker, local builds:** Kaspersky on the owner's machine quarantines JavaScript files.
  - Seen so far: `node_modules/vite/dist/vite/bin/vite.js` and its Bun cache copy, chunks in `dist/`, and `src/i18n/paraglide/runtime.js`.
  - Builds die with exit 5. Build with `PRERENDER_CONCURRENCY=1 vp build`, retry, then `node scripts/check-dist.mjs` before `bunx wrangler deploy`.
  - If `vite.js` is gone: delete the `@voidzero-dev/vite-plus-core` folder in `~/.bun/install/cache` and `node_modules/vite`, then `bun install`. If Paraglide output is gone: `bun run i18n:compile`.
- **Deploy:**
  - `bun run deploy` runs from the owner's machine with Wrangler OAuth. Or push to `main`, and `.github/workflows/deploy.yml` deploys after the gate.
  - The workflow needs the repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. They are not set yet.
  - A new deploy can 404 new pages for a minute while it propagates.
- **Stack:** TanStack Start 1.170 + React 19 (Compiler) + Tailwind 4, Vite+ (`vp`), Bun, Node 26, Paraglide (en only). It is one package and prerenders to static HTML for an assets-only Worker.
- **Tools come from OpenJellyKit** (MIT), ported whole. Owner decision 2026-12-13; licences are not a blocker.
  - Install packages first: `bun add --exact $(node scripts/kit-versions.mjs <pkg>...)` pins upstream's versions.
  - `node scripts/kit-import.mjs <category>` copies the import closure (preset hosts and `*.d.ts` included) and absorbs new lint violations into the ratchet. Locally edited files are kept unless `--overwrite`.
  - Then `UPDATE_CATALOG=1 vp test run src/catalog` regenerates `kit.json`, `kit-copy.json` and `file-routes.json`.
- **Quality gate:** lint covers the imported layer under a **ratchet** (`lint/ratchet-list.ts`, `bun run lint:ratchet`, also in CI). None of our own code is listed. See [code-quality](rules/code-quality.md), [testing](rules/testing.md).
- **Gate at `4ce48f8`:** `vp check` pass (5,151 files) · `check-types` pass · ratchet current · `vp test` 13,301/13,301 at `246f985`.

## Next

1. **Shrink the ratchet** while touching tools.
   - Effects: every category is done. The ~70 `house/no-effect-hooks` entries left are kept on purpose (abort-before-start ordering, device/AudioContext lifetimes, observers); each commit says why per file.
   - `node lint/fix-rule.mjs <rule>` applied escape-case, prefer-string-replace-all, curly and consistent-type-definitions (685 entries).
   - Accessibility: scroll regions are labelled `role="region"` with `tabIndex={0}` (the lint allows that pattern and `<pre>`); left are the native checkbox switch (the rule is wrong there) and media `media-has-caption` (user files have no captions).
   - `house/no-manual-memoization`: done (61 entries removed). The ~91 left are functions the compiler skips, or memos an effect depends on. No new `exhaustive-deps` warnings: a memo that feeds an effect stays.
   - Check a file with `node scripts/compiler-check.mjs <file>` first: the React Compiler silently skips some functions, and a manual memo there still works.
   - Done on 2026-12-14 (DeepSeek V4.1 Flash, reviewed hunk by hunk): no-array-sort (173, `toSorted`), no-array-reverse + no-useless-spread (49), switch-exhaustiveness-check (64), no-new-array + prefer-nullish-coalescing (44), ten small rules (28).
   - Kept on purpose: `new Array(n).fill()` where the length grows with input (`Array.from({ length }, fn)` is ~10x slower in V8); `||` where ''/0/false must fall back (64 sites); the copy in `lib/storage.ts` before calling subscribers.
   - 2026-12-15: no-misused-spread (79), no-array-filter-map (60), consistent-type-definitions (1,065, via fix-rule), no-conditional-empty-object-spread (67), seven small rules (68), consistent-function-scoping (both halves), catch-error-name, prefer-at, explicit-length-check (91), no-known-value-widening (everywhere: 904 sites, lookup tables read by arbitrary key became Maps), no-runtime-typeof (705 sites via `src/lib/guards.ts`), and no-type-assertion in calc, code, text, social, business, pdf, files, data, design, security and 26 engines.
   - Running: no-overzealous-destructuring; no-type-assertion in media + image tools; no-type-assertion in engines, ui, lib, shells. Left after those: require-safety-comment-for-type-assertion leftovers, no-shape-in-symbol-names (~177), no-unknown-parameters (~165), no-restricted-types (~125), no-unknown-returns (~102), no-unsafe-dictionary-type (~102).
   - Review traps seen: a header array pushed as one cell instead of spread (markdown-link-extractor; now tested); hand-written option allowlists must match `options.ts`; `in` on a Map is always false; slices that run in parallel conflict on the same lines, so keep main's shared-guard form and carry the slice's helpers over.
2. **P01 shell:**
   - Task 1b done (theme script `src/theme.ts`, toggle `src/components/site/theme-toggle.tsx`).
   - Task 2a and 2b live: sidebar, panel, top bar, and the Ctrl K palette (`src/components/shell/`; trigger registered from `src/router.tsx`, palette in its own React root). Below 1024 px the sidebar is a drawer run by `BOOT_SCRIPT`.
   - Tasks 3 (grouped hairline lists, `/tools/?q` filter after hydration), 4 (the tool page frame only; tools keep the kit `ToolLayout`) and 5 (404) are live.
   - Task 7 done: [`DESIGN.md`](../DESIGN.md) and `bun run contrast` (every pair passes).
   - Left: restyling the kit `ToolLayout`/shells to mockup-v2 (CSS and token work in `src/styles.css` costs no JS), and the noindex `/design-system/` proof page, parked: `DESIGN.md` covers its purpose and there is no budget for a route.
   - Where the shared JS goes: see the [2026-12-15 research note](research/2026-12-15-shared-js-budget.md). React DOM is ~64 KB of `index`; `useSelector` (21.6 KB) is the router core.
3. **Owner:**
   - Set the two GitHub deploy secrets.
   - Exclude the project folder and `~/.bun/install/cache` from Kaspersky.
   - Decide on languages besides English.

## Handoff notes

- **Delegation** runs on plain DeepSeek V4.1 Flash ([MODEL-WORKFLOW](agents/MODEL-WORKFLOW.md)): Command Code `deepseek/deepseek-v4.1-flash` ("latest") or OpenCode Go `opencode-go/deepseek-v4.1-flash` (the 1214 snapshot). **Never a Fast/Ultrafast variant** (owner, 2026-12-14). If a session fails to open twice, do the slice yourself. A worktree delegate runs `bun install` first and tests with `NODE_ENV=test` (the machine sets `NODE_ENV=production`). Review a big diff by printing only hunks that are not the mechanical swap. Briefs must make the delegate run `vp lint <changed files>` with the ratchet on: a fix for one rule can add violations of another in files that rule does not list.
- **Never `vp check --fix` on unabsorbed kit files:** autofix changes behaviour. For a rule whose fix is proven neutral, `node lint/fix-rule.mjs <rule>` applies only that rule to its ratchet files (all other categories off), then `--prune` and the full gate. Its header lists the fixers that were tried and rejected. It batches oxlint 100 files at a time: one call with 1,065 paths passed Windows' 32K command-line limit and failed silently, which once made a large rule look unfixable.
- **After `git cherry-pick -n` plus your own edits, `git add` those edits** before committing: `git commit` takes only what is staged (an edit once went live without being committed).
- **Commit before cherry-picking** a delegate's commit; a conflicted `lint/ratchet-list.ts` is fixed by re-running `node lint/ratchet.mjs --absorb`, not by checking out a side.
- **Formatting:** imported kit files are fmt-ignored, to keep upstream diffs readable.
- **Test timing:** tests run on the forks pool with a 3,900 KB stack and a 15 s default. Give a slow test its own timeout, never raise the global one.
