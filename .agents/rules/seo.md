# SEO and page copy

Every tool page is prerendered HTML that ranks on its own.

## Must (per tool page)

- `<title>`: `<Tool name> · 16tools` (≤ 60 characters where possible).
- `<meta name="description">`: the catalogue `summary`.
- `<link rel="canonical">`: `https://16tools.site/tools/<slug>/`.
- One `<h1>` (the tool name), the summary, the widget, then (planned, P03) **how-to steps** and **3–6 FAQs** written fresh for the tool, plus JSON-LD (`SoftwareApplication` and `FAQPage`).
- Internal links: the category page and 3–6 related tools.
- In the sitemap (automatic: Start builds `sitemap.xml` from the prerendered pages). `/404` is excluded and `noindex`.

## Never

- Copy another site's copy ([catalog](catalog.md#original-copy)).
- Keyword-stuff, or generate pages for tools that do not exist.
