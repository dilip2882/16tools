# P03 plan

Spec: [README.md](README.md). Order: the frame first (cheap, visible everywhere), then the tool page, then the home page, then the file entry (highest risk), then favourites and recent. Every task ends with the page JS measure and the headless smoke, because shared code is 14 KB under budget.

Common exit commands:

- `bun run check-types` · `vp lint <changed files>` · `NODE_ENV=test vp test run <dirs>`
- `node scripts/copy-vendor.mjs && PRERENDER_CONCURRENCY=1 vp build && node scripts/check-dist.mjs`
- `node scripts/measure-page-js.mjs tools/word-counter --max-bytes=128000` and `... "" --max-bytes=128000`

## Task 0: Mockup approved

**Delivers:** the owner signs off the structure and scroll behaviour before code changes. Uses the [scroll research note](../../../research/2026-12-15-scroll-and-layout-patterns.md).
**Files:** `.agents/prds/platform/P03-pages/mockup.html`

- [x] Home and tool page in our theme, desktop and phone widths, light and dark
- [x] Exit check: owner approval in chat; changes folded into the mockup

## Task 1: Shell frame (top bar and footer)

**Delivers:** centred search, "Open a file" and theme in a sticky top bar that gains a hairline once scrolled; window scroll only, `scrollbar-gutter: stable`, `scroll-margin-top` on headings; a footer on every page.
**Files:** `src/components/shell/top-bar.tsx`, `src/components/shell/app-shell.tsx`, new `src/components/shell/site-footer.tsx`, `src/i18n/messages/en.json`
**Depends on:** 0

- [x] Top bar `position: sticky`; the scrolled hairline is CSS-only (scroll-driven animation, falling back to always-on)
- [x] Footer links: about (includes how it works), privacy, licences; "source" waits on the owner saying whether the repo is public
- [ ] "Open a file" opens the native picker and hands off to Task 6 (button hidden until Task 6 lands)
- [ ] Exit check: build; page JS ≤ 128,000 B; smoke passes

## Task 2: Tool page layout

**Delivers:** larger H1 and body copy, actions row, main + sticky rail below the tool, numbered how-it-works.
**Files:** `src/components/tool/tool-page.tsx`, `src/components/catalog/tool-list.tsx` (fix the blank indent), `src/styles.css`
**Depends on:** 0

- [ ] Test: prerendered `/tools/merge-pdf/` still contains H1, intro, every how-it-works step and every FAQ question
- [x] Related rail: dot, name, two-line description; "All <category> tools" link
- [ ] Exit check: test above passes; build; page JS ≤ 128,000 B

## Task 3: FAQ accordion

**Delivers:** questions collapse with `<details>`/`<summary>`; no JS; first one open.
**Files:** new `src/components/tool/faq.tsx`, `tool-page.tsx`
**Depends on:** 2

- [ ] Test: every answer is in the HTML (closed `<details>` still prerenders its text)
- [ ] Exit check: test passes; FAQ JSON-LD unchanged

**Checkpoint A:** owner looks at a tool page on a preview deploy.

## Task 4: Home: hero, category grid, popular tools

**Delivers:** the new home page minus the file entry: hero, search field, sticky category chip row, 4-column category grid, popular tools as a horizontal shelf (scroll-snap, next-card peek, arrow buttons on desktop, swipe on touch), footer.
**Files:** `src/routes/{-$locale}/(site)/index.tsx`, new `src/components/home/*`, `src/catalog/popular.ts` (ids chosen by us), `en.json`
**Depends on:** 1

- [x] Test: popular ids all exist in the catalogue
- [x] Shelf is keyboard reachable (each card a link in tab order; arrows are buttons with labels) and honours reduced motion
- [ ] Search field filters in place after hydration (reuse `palette-search.ts`)
- [x] Exit check: build; home JS ≤ 128,000 B; smoke on `/`

## Task 5: Category page cards

**Delivers:** category pages list tools as name + description cards in the same frame.
**Files:** `src/routes/{-$locale}/(catalog)/$category.tsx`, `src/components/catalog/*`
**Depends on:** 2

- [x] Exit check: build; prerendered `/pdf/` lists all 91 tools

**Checkpoint B:** owner looks at home and a category page.

## Task 6: Drop anything (file entry and hand-off)

**Delivers:** drop, choose or paste on home (and "Open a file" in the top bar); a panel lists matching tools; picking one navigates client-side and the tool starts with the file loaded.
**Files:** new `src/lib/file-inbox.ts` (port `file-inbox.ts`), `src/components/home/file-launcher.tsx` (lazy; port the parts of `FileLauncher.tsx` we need), shells' file intake (`src/shells/*`, `src/ui/*` drop zones), `src/lib/file-routes.ts`
**Depends on:** 4

- [x] Test: `file-inbox` hands a file to the first consumer once and then is empty
- [x] Test: a `.png` ranks image tools first; a `.pdf` ranks PDF tools first; pasted JSON text routes to JSON tools
- [x] The launcher chunk loads only on drop, paste or click (not in the home's initial JS)
- [x] Headless test: drop a PNG on `/`, pick the compressor, the tool shows the image without a second pick (run by hand with a scratch Playwright script, 2026-12-16; not yet in the repo)
- [x] Exit check: tests pass; home JS ≤ 128,000 B

## Task 7: Favorites and Recent

**Delivers:** star on tool pages; Favorites and Recent in the sidebar and on home (hidden when empty).
**Files:** new `src/lib/user-tools.ts` (port `user-data.ts`, on `src/lib/storage.ts`), `tool-page.tsx`, sidebar, home
**Depends on:** 2, 4

- [x] Test: recent keeps the last 8, newest first, no duplicates; favourites toggle
- [x] Prerendered HTML has no favourites markup (client-only, no hydration mismatch)
- [x] Exit check: tests pass; page JS ≤ 128,000 B; smoke passes

**Checkpoint C:** full gate (`vp check`, `check-types`, `vp test`, build, measures, smoke), deploy, owner review at 1440 / 1024 / 390 px.
