# Now / Next

Read first. Rewrite at the end of every slice or session.

## Now

**2026-12-14: 158 tools (text 75, code 83) are live at https://16tools.dilip2882.com** (repo `dilip2882/16tools`, branch `main`).

- **Blocker, local builds:** Kaspersky on the owner's machine quarantines JavaScript files.
  - Seen so far: `node_modules/vite/dist/vite/bin/vite.js` and its Bun cache copy, chunks in `dist/`, and `src/i18n/paraglide/runtime.js`.
  - Builds die with exit 5 or a missing module. Until the project folder and `~/.bun/install/cache` are excluded, builds only finish by luck.
  - `scripts/check-dist.mjs` stops `bun run deploy` from shipping a damaged `dist/`.
  - `/llms.txt` (`src/seo/llms.ts`, emitted at build) is committed but not deployed yet.

- **Deploy:**
  - `bun run deploy` runs from the owner's machine with Wrangler OAuth. Or push to `main`, and `.github/workflows/deploy.yml` deploys after the gate.
  - The workflow needs the repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. They are not set yet.
- **Stack:** TanStack Start 1.170 + React 19 (Compiler) + Tailwind 4, Vite+ (`vp`), Bun, Node 26, Paraglide (en only). It is one package and prerenders to static HTML for an assets-only Worker.
- **Tools come from OpenJellyKit** (MIT), ported whole. Owner decision 2026-12-13; licences are not a blocker.
  - `node scripts/kit-import.mjs <category>` copies the category's import closure into `src/{content,engines,lib,shells,strings,ui,tools}`. It prints the packages to install at upstream's exact versions.
  - Then `UPDATE_CATALOG=1 vp test run src/catalog` regenerates `src/catalog/kit.json`.
  - Pages: `src/components/tool/` (host and page), `src/catalog/tool-page.ts`, and the routes under `{-$locale}/(catalog)/`.
- **Quality gate (adopted from edtech on 2026-12-13):**
  - Lint covers the imported layer under a **ratchet** (`lint/ratchet-list.ts`, `bun run lint:ratchet`, also in CI). 47 rules list kit files; none of our own code is listed.
  - New `house/no-effect-hooks` rule: no `useEffect` or `useLayoutEffect` in routes, components or tools.
  - Updated: [code-quality](rules/code-quality.md), [frontend](rules/frontend.md) (state ownership), [coding-standards](rules/coding-standards.md), [testing](rules/testing.md), [catalog](rules/catalog.md).
- **Gate at the last commit:** `vp check` pass (534 files) · `check-types` pass · `i18n:check` pass · `lint:ratchet` current · `vp test` 1130/1130 · build prerenders 79 pages (281 files).
- **Audit:** [principal audit](audits/2026-12-13-principal-audit.md).

## Next

1. **Import the next categories**, one commit and deploy each: code, data, calc, security, design, social, then image, pdf, media, files, business.
   - Skip any tool with `flags.network`.
   - After each import: fix `tsc` errors and correctness findings, run `node lint/ratchet.mjs --absorb`, then the gate. The import keeps locally edited files (`--overwrite` replaces them).
2. **Shrink the ratchet** while touching tools. Remove tool effects first (the `house/no-effect-hooks` entries).
3. **ISS-1:** generate `/file-routes.json` or inline it.
4. **Per-route JS:** tool pages are about 128.9 KB gzip against a 128,000 B budget. Measure with `node scripts/measure-page-js.mjs`.
5. **P01 shell:**
   - Task 1b: a theme script that sets `.dark` and `data-theme`.
   - The v2 shell: sidebar, top bar and Ctrl K. Then restyle the shells to [mockup-v2](prds/platform/P01-design-system/mockup-v2.html).
6. **Headers:** CSP and HSTS in `public/_headers` (`connect-src 'self'`, `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'`).
7. **Owner:**
   - Set the two GitHub deploy secrets.
   - Decide on languages besides English.
   - Buy 16tools.site when ready.

## Handoff notes

- **Delegation** uses free models only ([MODEL-WORKFLOW](agents/MODEL-WORKFLOW.md)). `opencode-go/*` hit its monthly limit on 2026-12-13.
- **Formatting:** imported kit files are fmt-ignored, to keep upstream diffs readable. A fix we make there is overwritten by a re-import, so check `git diff` afterwards.
- **Test timing:** wall-clock tests in the kit are load-sensitive. Give a flaky one several times its measured cost (as in `word-wrap/logic.test.ts`), never a global timeout.
