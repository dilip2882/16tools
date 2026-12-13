# SEO and page copy

Every tool page is prerendered HTML that ranks on its own.

## How

Every indexable page's `head` is `publicSeo({ canonicalPath, locale: params.locale, title, description })` from `#/seo/site`. It emits the title (`%s · 16tools`), description, canonical, hreflang, Open Graph, Twitter and robots tags. The 404 page uses `noindexSeo`. `src/seo/tanstack-start/` is ported from edtech's `packages/seo`; the only change is a `trailingSlash: "always"` option, with tests. The sitemap's alternates come from the same link builder (`src/catalog/paths.ts`).

## Must (per tool page)

- `<title>`: `<Tool name> · 16tools` (≤ 60 characters where possible).
- `<meta name="description">`: the catalogue `summary`.
- `<link rel="canonical">`: `<SITE.origin>/tools/<slug>/` (today `https://16tools.dilip2882.com`), always with the trailing slash.
- One `<h1>` (the tool name), the summary, the widget, then (planned, P03) **how-to steps** and **3–6 FAQs** written fresh for the tool, plus JSON-LD (`SoftwareApplication` and `FAQPage`).
- Internal links: the category page and 3–6 related tools.
- In the sitemap (automatic: Start builds `sitemap.xml` from the prerendered pages). `/404` is excluded and `noindex`.

## Never

- Copy another site's copy ([catalog](catalog.md#original-copy)).
- Keyword-stuff, or generate pages for tools that do not exist.
