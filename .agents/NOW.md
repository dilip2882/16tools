# Now / Next

Read first. Rewrite at the end of every slice or session.

## Progress since resuming (2026-12-15, evening)

- P03: research note landed ([scroll and layout patterns](research/2026-12-15-scroll-and-layout-patterns.md)); [mockup.html](prds/platform/P03-pages/mockup.html) built and shown. **Waiting on owner approval** before Task 1.
- Later: test-helper types (95, `5263c2d`) and module mocks (34, `39bf6a9`; ten tests stay listed because pdf.js or worker seams sit deep in engines). **Ratchet 475, deployed as `ab173a5a`.** What is left is mostly kept on purpose (memoization 92, effect hooks 71, boundary `unknown` parameters 75, `||` fallbacks 41, library-gap assertions 38, media captions 19, `new Array` 13); small actionable rules remain (no-restricted-types 15, explicit-length-check 12, safety comments 12, strings-file `shape` keys).
- Ratchet 1,008 → 604, all deployed (version `5160dd6c`, code at `f063b35`):
  - unknown-returns + dictionary types in tool code (116, `585fe24`);
  - no-overzealous-destructuring (64, `d974604`). The rule now also counts names split across patterns of one object (`3142f07`): the first delegate gamed it by splitting and was rejected. The pitch detector keeps its locals in hot loops and stays listed;
  - no-shape-in-symbol-names (`2db1a57`): structural names renamed; `GEOMETRY_DOMAIN_FOLDERS` in `lint/config.ts` turns the rule off where shape is the subject. `jsonShape` in html-table-to-csv and table-format-converter stays: it is a URL-hash option key;
  - no-control-regex + no-misleading-character-class (`f063b35`): `\p{Cc}` / `\p{ASCII}` where the set is exact; sanitisers with partial ranges keep their literals under `CONTROL_CHARACTER_FILTERS` (a delegate had rebuilt them from `String.fromCharCode`, which only hid the pattern).
- Review traps added: delegates satisfy a lint rule by obfuscation (split destructures, char-code-built regexes). Reject and rebrief; tighten the rule when it can be gamed. Option keys of tools that persist to the URL hash are public: never rename them.

## Resume here (stopped 2026-12-15; owner: "save all so when I tell start again all do it")

1. **P03 page structure is the next work** ([spec](prds/platform/P03-pages/README.md), [plan](prds/platform/P03-pages/PLAN.md)). Owner verdict: home is basic and tool pages look bad. It is about structure, layout and scroll, not theme (the quiet look stays). Wanted: OpenJellyKit-like structure (hero, drop-anything file entry, category grid, popular tools, tool page with how-it-works, FAQ accordion, sticky related rail, favourites and recent, footer), the sidebar kept, and scrolling that feels like Canva and the Play Store.
   - First, re-run the scroll research delegate (it was cancelled at stop): Canva, Play Store and Material 3, Figma Community, Notion, Linear, Vercel templates, Raycast, App Store web. It writes `.agents/research/2026-12-15-scroll-and-layout-patterns.md` ending in a "Recommendation for 16tools" section.
   - Then Task 0: build `prds/platform/P03-pages/mockup.html` (home and tool page, 1440 and 390 px, light and dark) and show it with html_preview / html_render for approval before any code.
2. **Ratchet slices to re-run** (cancelled or failed at stop; nothing of theirs was applied):
   - no-unknown-returns, no-unsafe-dictionary-type and `Record<string, unknown>` in non-test `src/tools` files; replace local `JsonValue` copies with `src/lib/json-value.ts`.
   - no-overzealous-destructuring (65 entries): failed on the free model's usage limit. Use OpenCode Go `opencode-go/deepseek-v4.1-flash` or Command Code `deepseek/deepseek-v4.1-flash`.
   - Then no-shape-in-symbol-names (176), no-control-regex (54), no-module-mocking (44) and the small rules.
3. **Live and pushed:** everything up to `f5d0b76`. Last deploy `42011a95` (code at `f93a289`; later commits are tests and docs only). Ratchet: 1,008 entries, from about 3,320 at the start of 2026-12-15.
4. **Owner decisions pending:** P03 mockup approval; GitHub deploy secrets; Kaspersky exclusion; which shared-JS budget is the rule (`dependencies.md` says about 110 KB, the gate 128,000 B, tool pages are about 114 KB); keep `allowInTypeGuards` on no-runtime-typeof.
5. **Review rule learnt:** to satisfy no-unknown-parameters, delegates drop `: unknown` from `.catch((error) => …)`, which makes the rejection `any`. Restore it.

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
