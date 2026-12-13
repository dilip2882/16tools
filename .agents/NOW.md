# Now / Next

Read first. Rewrite at the end of every slice or session.

## Now

**2026-12-13: P00 Foundations shipped and live at https://16tools.dilip2882.com** (repo `dilip2882/16tools`, branch `main`).

- **Deploy:** `bun run deploy` (Wrangler OAuth on the owner's machine), or push to `main`: `.github/workflows/deploy.yml` runs the gate and then deploys. It needs the repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (not set yet; `gh` is not signed in). Pull requests run `ci.yml`.

- **Stack:** TanStack Start 1.170 + React 19 + Tailwind 4, Vite+ 1.7 (`vp`), Bun 1.4.5, Node 26. One package. Decision note: [notes/2026-12-13-stack.md](notes/2026-12-13-stack.md).
- **Static output:** every route is prerendered to `dist/client/**/index.html` with `sitemap.xml` and `404.html`; `wrangler.jsonc` is an assets-only Worker (no `main`). `bun run deploy:check` passes (46 assets, no bindings).
- **Code:** catalogue in `src/catalog/` (12 categories, 1 live tool), lazy per-tool widgets via `src/tools/load.ts`, routes in groups `(site)/` and `(catalog)/`, first tool `word-counter` with tests.
- **Gate (2026-12-13):** `vp check` pass · `bun run check-types` pass · `bun run test` 2/2 pass · `bun run build` 16 pages prerendered.
- **Research:** ten delegated reports (A–J, all on free models) → [tool feasibility](research/2026-12-13-tool-feasibility.md): no tool needs a server; three deferred (`latex-editor`, `pptx-to-pdf`, `pdf-watermark-remover`).
- **Since:** C (media and files) landed: 52 tools, none needs a server. K1 (architecture), K2 (engines: covers 533 of our 551 tools; 68 engines port as-is, 35 need an adapter; drop LGPL LAME and libheif) and K3 (health: builds, but its own lint and tests fail) landed. Pending: a port-or-fork recommendation. L (plugin, tool and skill naming from the ChatGPT and Claude directories) is applied to A01.
- **i18n (2026-12-13):** Paraglide JS 3.5.1 (MIT), set up like edtech as `src/i18n/` ([rule](rules/i18n.md)).
  - Pages live under `{-$locale}/`, with UI text in `m.*()`, a localized `Link`, hreflang in `head` and sitemap alternates.
  - Only `en` ships. A temporary `hi` build was verified end to end, then removed.
  - Runtime cost: about 1.4 KB gzipped.
- **Agent system:** rules, skills (linked into `.claude/skills/`), roles, free-model workflow, PRDs, notes, issues; reference clones in `.internal/` (see `.internal/README.md`).

## In flight (2026-12-13, later)

- **Owner decisions today:** (1) port OpenJellyKit (MIT) directly, notices in `THIRD_PARTY_NOTICES.md`; licences are not a blocker (LGPL as a separate file OK, GPL with a PRD note), page copy still our own; (2) UI feel = quiet near-monochrome productivity app ([mockup-v2](prds/platform/P01-design-system/mockup-v2.html)); v1 with tinted tiles was rejected as "AI slop"; (3) Inter (OFL) allowed; (4) keep TanStack Start layout, group `src/components/{shell,catalog,tool}`, generated `src/ui` excluded from lint/fmt, import direction enforced by lint (P01 Task 7).
- **P01:** plan [Revision 2](prds/platform/P01-design-system/PLAN.md) + [review](prds/platform/P01-design-system/PLAN-REVIEW.md). Task 0 (deps) done by the coordinator. Task 1a delegated (Command Code `deepseek/deepseek-v4.1-flash`). Then 1b → 2a → 2b → 3 → 4 → 5 → 6a/6b → 7, serial.
- **Tool pipeline (parallel to P01, disjoint files):** per batch of engines: read the OpenJellyKit engine + its tools, quick best-practice research, port with tests into `src/engines/<name>/` (notice line on top), pass our stricter lint. Batch 1 delegated: text-case, text-lines, text-stats, text-extract, unicode-text-styles, base64, json-source + `src/lib/{growth,strings,errors}`. Tool pages wire up after P01 Task 4 (tool layout) and P02 (per-tool folder contract, K1 §Tool contract, `import.meta.glob` registry so parallel agents never share one catalogue file).
- **Research M** (UI component sources: ReUI, shadcn, Origin, Kibo, Base UI, cmdk, code editors) delegated.

## Next

1. **Owner decisions:** which languages to ship besides English (each needs translated catalogue copy); brand/primary colour (P01); whether `planned` tools get pages (P02, default no); set the two GitHub deploy secrets; buy 16tools.site when ready (then change `SITE.origin`, `robots.txt` and the `wrangler.jsonc` route together).
2. **P01 Design system** (ready): delegate to Command Code `deepseek/deepseek-v4.1-flash` with the [delegate skill](skills/delegate/SKILL.md) brief.
3. **P02 Catalogue seed** in parallel (data only, disjoint from P01's files): split into per-category files written by several free models; coordinator merges into `src/catalog/`.
4. **P03 Tool page template**, then engines in tracker order: E01 text/data and E02 calculators first (≈225 easy tools), then E04 raster, E05 PDF, E03 dev/security, E06 design, E07 files, E08 media.
5. **A01 Agent access:** spike an MCP Apps widget (file input inside the host iframe) before committing; WebMCP on tool pages is cheap once engines exist.

## Handoff notes

- Delegation: free models only ([MODEL-WORKFLOW](agents/MODEL-WORKFLOW.md)); `opencode-go/*` hit its monthly limit on 2026-12-13.
- `vp check --fix` must not touch vendored skills (ignored in `vite.config.ts`); if one is changed, re-copy it from the edtech repo.
