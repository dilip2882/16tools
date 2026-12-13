# Now / Next

Read first. Rewrite at the end of every slice or session.

## Now

**2026-12-14: all 845 OpenJellyKit tools are imported and on `main`** (repo `dilip2882/16tools`): pdf 91, image 118, media 80, code 83, data 64, text 75, design 57, calc 89, security 43, business 64, social 48, files 33. None has `flags.network`.

- **Live at https://16tools.dilip2882.com:** text, code, data, calc, security, design and social (460 tools), plus the stale-build reload (`src/stale-build.ts`), `/llms.txt` and the security headers.
- **Not deployed yet:** business, files, image, pdf and media.
  - PDF, HEIF, OCR and MP3 tools load engine payloads from `/vendor/...` (`src/lib/vendor/urls.ts`). Upstream's `scripts/copy-vendor.mjs` is being ported (delegated): `public/vendor/` filled from `node_modules`, with a committed hash manifest.
  - Deploy once it lands, then check a page from every category and a `/vendor/` file live.
- **Committed, not deployed:** `/llms-full.txt` and `/tools/<slug>/index.md`, rendered from the generated `src/catalog/kit-copy.json`.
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
- **Gate at `f6e5f18`:** `vp check` pass (5,135 files) · `check-types` pass · ratchet current · `vp test` 13,295/13,295 at the media commit.

## Next

1. **Vendor payloads:** review and merge the copy-vendor port, build, deploy all 845 tools, verify live.
2. **Shrink the ratchet** while touching tools. Remove tool effects first (the `house/no-effect-hooks` entries).
3. **Per-route JS:** tool pages were about 128.9 KB gzip against a 128,000 B budget. Measure with `node scripts/measure-page-js.mjs`.
4. **P01 shell:**
   - Task 1b: a theme script that sets `.dark` and `data-theme`.
   - The v2 shell: sidebar, top bar and Ctrl K. Then restyle the shells to [mockup-v2](prds/platform/P01-design-system/mockup-v2.html).
5. **Owner:**
   - Set the two GitHub deploy secrets.
   - Exclude the project folder and `~/.bun/install/cache` from Kaspersky.
   - Decide on languages besides English.

## Handoff notes

- **Delegation** uses free models only ([MODEL-WORKFLOW](agents/MODEL-WORKFLOW.md)). OpenCode's free tier hits usage limits; Command Code free models (crux-alpha, flint) work. A worktree delegate must run `bun install` first and test with `NODE_ENV=test` (the machine sets `NODE_ENV=production`).
- **Never `vp check --fix` on unabsorbed kit files:** autofix changes behaviour.
- **Commit before cherry-picking** a delegate's commit; a conflicted `lint/ratchet-list.ts` is fixed by re-running `node lint/ratchet.mjs --absorb`, not by checking out a side.
- **Formatting:** imported kit files are fmt-ignored, to keep upstream diffs readable.
- **Test timing:** tests run on the forks pool with a 3,900 KB stack and a 15 s default. Give a slow test its own timeout, never raise the global one.
