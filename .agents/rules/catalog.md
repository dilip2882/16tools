# Catalogue

`src/catalog/` is the single source of truth for every tool page, category page, listing, search entry, sitemap URL and prerendered route.

## Must

- **One entry per tool** in `src/catalog/tools.ts`: `slug`, `name`, `summary`, `category`, `status`, optional `keywords`. The types live in `src/catalog/types.ts`; never restate them.
- **Slugs are permanent** once a tool is `live`: kebab-case, ASCII, descriptive (`pdf-merge`, `image-compress`). Renaming a live slug needs an owner decision and a `_redirects` entry in `public/`.
- **`status`:** `planned` shows a "coming soon" page; `live` requires `src/tools/<slug>/index.tsx`. A `live` entry without a widget is a bug.
- **Categories are fixed** (`CATEGORY_IDS`); adding one is an owner decision.
- **Prerender paths derive from the catalogue** (`src/catalog/paths.ts`). Never hand-list a tool URL elsewhere.

## Original copy

Jellykit's public catalogue (`https://jellykit.site/llms.txt`, `llms-full.txt`) is our checklist of _which_ tools to offer. **OpenJellyKit** (MIT, `.internal/reference/openjellykit`) may be ported: engines, `logic.ts`, tests, option fields, and its `meta.ts` facts (accepts, limits); keep the MIT notice in `THIRD_PARTY_NOTICES.md` and a `// Ported from OpenJellyKit <path> (MIT)` line at the top of each ported file. Page copy (summaries, intros, FAQs, how-to) is written in our own voice for the public site; jellykit.site's own text and assets are not pasted.

## Summary style

One sentence, ≤ 110 characters, starts with a verb, names the input and the output: "Combine several PDFs into one file in any order."
