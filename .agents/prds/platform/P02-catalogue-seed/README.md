# P02: Catalogue seed and search

Status: draft · Area: platform · Updated: 2026-12-13

## Why

Every planned tool should exist in `src/catalog/tools.ts` (status `planned`) so category pages, the all-tools page, search and the build plan are complete from day one, and engines can be built against a known list.

## Scope

- One entry per tool from the [feasibility study](../../../research/2026-12-13-tool-feasibility.md) tables (~550), minus the deferred tools in the tracker. Fields: `slug`, `name`, `summary`, `category`, `status: "planned"`, `keywords`.
- **Copy is written fresh** ([catalog rule](../../../rules/catalog.md#original-copy)): generic tool names may match the benchmark's; summaries must not. One sentence, ≤ 110 characters, starts with a verb.
- Split `tools.ts` by category (`src/catalog/tools/<category>.ts`) once it passes ~300 lines; `tools.ts` concatenates them.
- Prerender: decide whether `planned` tools get a page now (indexable "coming soon" pages can hurt SEO). Default: `planned` tools are listed but **not prerendered or in the sitemap** until `live`.
- Client search over name, summary and keywords (no library, or a tiny one, MIT); keyboard-first command palette from P01.

## Acceptance criteria

- Every slug in the feasibility study is either in the catalogue or listed as deferred.
- No summary is a copy or close paraphrase of the benchmark's (reviewer spot-check of 30 random entries).
- `bun run build` passes; sitemap contains only `live` tools.

## Open questions

- Prerender planned tools or not (default above).
