# Catalogue

Each tool's `meta.ts` is the source of truth. `src/catalog/` turns those files into every tool page, category page, listing, sitemap URL and prerendered route.

## Must

- **One folder per tool:** `src/tools/<category>/<slug>/`, holding:
  - `meta.ts` (`defineTool`: title, description, keywords, copy, limits);
  - `logic.ts` with `logic.test.ts`;
  - `Tool.tsx`, which configures a shell from `#/shells`.

  A preset is a `meta.ts` with `preset: { of, values }` and no `Tool.tsx`; it renders its host's tool. See [tools](tools.md).

- **`src/catalog/kit.json` is generated, never hand-edited.** It is the slim index (slug, category, title, description, keywords, host) that routes and the sitemap read. `UPDATE_CATALOG=1 vp test run src/catalog` regenerates it. `src/catalog/kit.test.ts` fails when it drifts, when a slug repeats, when a host has no `Tool.tsx`, or when a tool sets `flags.network`.
- **Slugs are permanent** once deployed: kebab-case, ASCII and descriptive. Renaming one needs an owner decision and a `_redirects` entry in `public/`.
- **Categories are fixed** (`CATEGORY_IDS` in `src/content/categories.ts`, OpenJellyKit's ids). Adding one is an owner decision. Only categories with at least one tool are listed and prerendered (`liveCategories()`). Each category has a `--cat-<id>` token in `src/styles.css`, and `src/styles.test.ts` checks that it exists.
- **Prerender paths derive from the catalogue** (`src/catalog/paths.ts`). Never hand-list a tool URL elsewhere.
- **No tool needs the network.** A tool with `flags.network` is not imported ([browser-only](browser-only.md)).

## Copy

- **Which tools to offer:** jellykit.site's public catalogue (`https://jellykit.site/llms.txt`) is the checklist.
- **What we port:** OpenJellyKit (MIT, `.internal/reference/openjellykit`) is ported whole by `scripts/kit-import.mjs`, including its `meta.ts` copy (titles, descriptions, intros, FAQs). The owner approved this on 2026-12-13. Its notice is in `THIRD_PARTY_NOTICES.md`, so files are copied without per-file headers.
- **What we never paste:** text or assets from the jellykit.site pages themselves. Copy we write follows the summary style below.

## Summary style

One sentence, ≤ 110 characters, starts with a verb, names the input and the output: "Combine several PDFs into one file in any order."
