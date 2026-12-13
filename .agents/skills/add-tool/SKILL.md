---
name: add-tool
description: Add or finish one browser-only tool end to end — catalogue entry, logic with tests, widget, page — or turn a planned tool live. Use for any single-tool task; use add-engine first when the logic is shared by several tools.
---

# Add a tool

Rules in play: [tools](../../rules/tools.md), [catalog](../../rules/catalog.md), [browser-only](../../rules/browser-only.md), [frontend](../../rules/frontend.md), [testing](../../rules/testing.md).

## Steps

1. **Look it up.** Find the tool's row in the [feasibility study](../../research/2026-12-13-tool-feasibility.md): verdict, engine, libraries, caveats. A `HARD` tool needs an owner go-ahead; a `CAVEAT` tool ships with its limitation stated in the UI.
2. **Catalogue entry** (coordinator-owned file) in `src/catalog/tools.ts`: slug, name, a fresh one-sentence summary, category, `status: "planned"` until the widget exists.
3. **Logic first:** `src/tools/<slug>/<verb>.ts` — or a call into `#/engines/<engine>` — with `<verb>.test.ts` beside it. Red → green with `bun run test`.
4. **Widget:** `src/tools/<slug>/index.tsx`, default export, no props. Input (picker + drop + paste as relevant) → options → result (download / copy). Heavy libraries through `await import()` on user action; long work in a Web Worker.
5. **Go live:** set `status: "live"`. The page, listing, sitemap and prerender pick it up from the catalogue.
6. **Gate:** `vp check --fix`, `vp check`, `bun run check-types`, `bun run test`, `bun run build`. Check the tool by hand in a browser (Chrome + one of Firefox/Safari when the tool uses a newer API) and record what was checked.

## Done means

- [ ] Logic tests cover normal, empty, malformed, large and Unicode inputs.
- [ ] No network request carries user data; feature detection for any non-Baseline API.
- [ ] Copy is ours; the summary follows the [catalog style](../../rules/catalog.md#summary-style).
- [ ] The tool's chunk stays within the [budget](../../rules/dependencies.md#budgets).

Reference patterns (read-only, never copy code): `.internal/reference/openjellykit/docs/ADDING_A_TOOL.md`, `.internal/reference/omni-tools/src/tools/`.
