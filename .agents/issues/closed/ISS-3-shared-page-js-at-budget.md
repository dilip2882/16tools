# ISS-3: shared page JS sits 62 B under its 128,000 B budget

**What.** `node scripts/measure-page-js.mjs tools/word-counter --max-bytes=128000` reports 127,938 B gzip after `53a743f` (2026-12-15). The entry chunk `index-*.js` is 89,713 B and `useSelector-*.js` 21,521 B. Any small addition to code every tool page loads (`src/lib/storage.ts`, `src/lib/tool.ts`, `src/lib/guards.ts`, the shells) fails the deploy gate.

**Expected.** Room for ordinary changes: a few KB under budget.

**Repro.** `node scripts/copy-vendor.mjs && PRERENDER_CONCURRENCY=1 vp build`, then the measure command above.

**Severity.** medium: it blocks deploys rather than breaking a tool.

**Owner rule.** [dependencies, Budgets](../../rules/dependencies.md): "the shared app shell stays under ~110 KB gzipped". The deploy gate uses 128,000 B (P01 plan); both numbers are over-run in spirit, and the rule and the gate disagree.

**Fix idea.** Find what in `index-*.js` is not needed on first paint of a tool page (route tree entries, search, motion helpers, icons) and move it behind a lazy import; check whether `useSelector-*.js` pulls a whole store library for one hook. Measure each move.

**Fixed** (2026-12-15). `src/client.tsx` replaces Start's default client entry, which registered the server-function RPC adapter and pulled the seroval encoder into every page although the site has no server functions (−12.5 KB). Route `head` functions load `#/seo/*` lazily (−1.4 KB). Tool pages now load 114,065 B, the home page 110,607 B. A headless Chrome check confirmed hydration, typing, client-side navigation and title updates with no page errors. Findings: [research note](../../research/2026-12-15-shared-js-budget.md).
