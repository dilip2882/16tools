# Catalogue

`src/catalog/` is the single source of truth for every tool page, category page, listing, search entry, sitemap URL and prerendered route.

## Must

- **One entry per tool** in `src/catalog/tools.ts`: `slug`, `name`, `summary`, `category`, `status`, optional `keywords`. The types live in `src/catalog/types.ts`; never restate them.
- **Slugs are permanent** once a tool is `live`: kebab-case, ASCII, descriptive (`pdf-merge`, `image-compress`). Renaming a live slug needs an owner decision and a `_redirects` entry in `public/`.
- **`status`:** `planned` shows a "coming soon" page; `live` requires `src/tools/<slug>/index.tsx`. A `live` entry without a widget is a bug.
- **Categories are fixed** (`CATEGORY_IDS`); adding one is an owner decision.
- **Prerender paths derive from the catalogue** (`src/catalog/paths.ts`). Never hand-list a tool URL elsewhere.

## Original copy

Jellykit's public catalogue (`https://jellykit.site/llms-full.txt`) is our checklist of _which_ tools to offer. Generic tool names ("Merge PDF", "Word Counter") are fine. Summaries, how-to steps, FAQs, feature names and UI text are **written fresh**: never paste or lightly reword Jellykit's (or anyone's) text, and never copy its code or assets. A reviewer who finds near-identical wording treats it as a must-fix.

## Summary style

One sentence, ≤ 110 characters, starts with a verb, names the input and the output: "Combine several PDFs into one file in any order."
