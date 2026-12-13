# Platform research: Cloudflare hosting + TanStack Start vs Astro (2026-12-13)

Scope: ~600 static SEO pages (551 tool pages + 12 category pages + blog/home), each tool page mostly one heavy
interactive React island, deployed as static files on Cloudflare Workers Static Assets (Free plan), browser-only tools.
All facts below checked against primary docs (official docs URLs in Sources) on 2026-12-13; live header checks were
run 2026-12-13 where noted.

## 1. Cloudflare Workers Static Assets on the Free plan

### Limits (Workers Free)

| Limit                                 | Free                | Paid (for contrast) |
| ------------------------------------- | ------------------- | ------------------- |
| Static asset files per Worker version | **20,000**          | 100,000             |
| Individual static asset file size     | **25 MiB**          | 25 MiB              |
| `_headers` rules                      | 100                 | 100                 |
| `_headers` characters per line        | 2,000               | 2,000               |
| `_redirects` static / dynamic / total | 2,000 / 100 / 2,100 | same                |
| `_redirects` characters per rule      | 1,000               | 1,000               |
| Worker (script) requests              | 100,000/day         | no daily cap        |

Cloudflare notes Wrangler ≥ 4.34.0 is required to use the increased file-count limits.
For ~600 routes this is comfortable: even with one JS chunk per tool plus shared chunks/CSS/images, expect roughly
1,500–3,000 files, far under 20,000 (re-count at build time; i18n multiplies page files — see §4).

### Assets-only Worker (no `main` script): no billed Worker requests

- `main` is explicitly **optional for assets-only Workers** (Wrangler configuration docs).
- Routing default: a URL matching a file is served **without invoking Worker code**; only a non-matching URL falls
  through to the Worker script if present, else `404 Not Found`.
- Billing: _"Requests to static assets are free and unlimited"_; _"Requests are only billable if a Worker script is
  invoked"_; storing assets has no additional cost. An assets-only Worker therefore invokes no billable Worker
  requests at all and does not consume the 100,000/day Free worker-request allowance.
- Caveat 1 — `run_worker_first`: with `run_worker_first=true` (or matching array patterns) requests **always invoke
  the Worker script**; on Free, exceeding the daily limit returns `429` instead of falling back to assets. Negative
  patterns (`!/…`) still serve assets without invoking the script. Do not use it on an assets-only deployment.
- Caveat 2 — Range requests: Static Assets ignores `Range` (returns `200` full file, no `Content-Range`/
  `Accept-Ranges`). Some clients need ranges (Cloudflare names Safari video playback). The documented workaround —
  route paths through a Worker with `run_worker_first` + `env.ASSETS.fetch()` returning `206` — costs billable
  Worker requests on Free. Avoid unless a media tool actually breaks in Safari; prefer streaming via MSE/WebCodecs
  or chunked `<video>` sources that don't need byte ranges. This is the one place a tiny Worker might ever be needed.

### `_headers` and `_redirects`

Both are plain-text files placed in the assets directory (typically authored in `public/` so the build copies them
out); neither file is itself served.

`_headers`:

- Multi-line blocks: URL pattern line, then indented `Name: value` lines; splats (`*`, referenced as `:splat`) and
  placeholders (`:name`) supported; multiple matching rules merge (same header twice = comma-joined — use the `!`
  detach syntax, placed _after_ the broader rule, to override e.g. `Cache-Control`).
- **Applies only to static-asset responses, never to Worker-generated responses** — irrelevant for assets-only, but
  it means COOP/COEP set here works only because there is no Worker. Defaults already sent: `Content-Type`,
  `Cache-Control: public, max-age=0, must-revalidate`, `ETag`, `CF-Cache-Status`.
- This is where per-path COOP/COEP for WASM pages goes (see §5).

`_redirects`:

- One redirect per line: `[source] [destination] [code?]`, default code 302; supported codes 301/302/303/307/308
  plus `200` proxying (relative URLs only; only first matching proxy applies; SEO-duplicate-canonical caution).
  No rewrites to other codes, no query-parameter or country/cookie conditionals.
- Redirects are always followed (even if an asset matches), are evaluated **before** `_headers`, and are **not**
  applied to Worker responses. Order matters; static before dynamic.
- Exceeding 2,100 total rules → Bulk Redirects (runs in front of the Worker).

### `html_handling` (trailing slash) and `not_found_handling`

`assets.html_handling` (Wrangler config), default `auto-trailing-slash`:

| Value                           | `foo.html` served at                   | `foo/index.html` served at        |
| ------------------------------- | -------------------------------------- | --------------------------------- |
| `auto-trailing-slash` (default) | `/foo` (307 from `/foo.html`, `/foo/`) | `/foo/` (307 from `/foo`)         |
| `force-trailing-slash`          | `/foo/`                                | `/foo/`                           |
| `drop-trailing-slash`           | `/foo`                                 | `/foo` (307 from `/foo/`)         |
| `none`                          | only at literal `/foo.html`            | only at literal `/foo/index.html` |

Non-canonical variants 307-redirect to canonical — good for SEO. Path matching is case-sensitive with no
ignore-case setting; handle variants with `_redirects` rules. For TanStack-style `slug/index.html` output,
`auto-trailing-slash` (canonical URLs with trailing slash) is the natural fit.

`assets.not_found_handling`:

- `"404-page"`: serve nearest `404.html` with a real `404` status (root `404.html` as fallback). Use this for a
  prerendered site so unknown URLs get a proper 404 page.
- `"single-page-application"`: serve `index.html` with `200` for any miss. Only for true SPAs — wrong for SEO pages.
- Unset: default behavior (asset match → serve; else Worker if present; else plain 404). With an assets-only
  Worker and a custom 404 page, set `"404-page"`.

Recommended assets-only config:

```jsonc
{
  "name": "16tools",
  "compatibility_date": "2026-12-13",
  "assets": {
    "directory": "./dist/client",
    "not_found_handling": "404-page",
    "html_handling": "auto-trailing-slash",
  },
}
```

### R2 free tier (for files > 25 MiB)

|                                                              | Free (per month)      | Notes                                                                                               |
| ------------------------------------------------------------ | --------------------- | --------------------------------------------------------------------------------------------------- |
| Storage (Standard class)                                     | 10 GB-month           | $0.015/GB-month beyond free today; docs announce $0.0185 from 2027-01-01 (existing subs 2027-03-15) |
| Class A ops (writes: `PutObject`, `ListObjects`, multipart…) | 1 million             | uploads are one-time, negligible                                                                    |
| Class B ops (reads: `GetObject`, `HeadObject`…)              | 10 million            | **every browser download counts**                                                                   |
| Egress                                                       | **Free, all classes** | no data-transfer charge from R2 via Workers/S3 API/`r2.dev`                                         |

Free tier applies to Standard storage only. Billing rounds up to the next unit.
For a handful of large WASM cores (tens of MB), storage is trivially within 10 GB-month; the binding constraint is
Class B reads: 10M free `GetObject`s/month is generous for lazy-loaded, immutable-cached WASM (browser/CDN cache
makes most repeats free operations-wise... note cached-at-edge repeats still count per R2's model only when they hit
R2; a custom domain in front enables Cloudflare Cache, WAF, bot management — recommended for production. The
`r2.dev` public URL is explicitly _development/non-production, rate-limited_, with no cache/WAF/bot features.
Presigned URLs are the alternative if objects must not be world-readable, but for public WASM cores/a public bucket
on a custom domain is simpler (plus a CORS policy — see §5).

### Cloudflare Web Analytics

- Available on all plans; privacy-first: **no cookies, no localStorage/client state, no fingerprinting via IP/UA**,
  visits counted by referrer change rather than unique IDs (Cloudflare launch post).
- Free: _"our analytics is free… no limits based on traffic"_ (launch post); current docs: up to 10 tracked sites when
  not proxied, unlimited sites when proxied; Rules (per-path control) are 0 on Free — inject the snippet sitewide.
- Setup: proxied zones get automatic beacon injection ("Enable"), or manual JS snippet before `</body>` for
  non-proxied domains. Workers Static Assets sites sit behind Cloudflare, so automatic setup applies.
- Interaction with COEP (§5): the beacon is a cross-origin classic script in `no-cors` mode, so under
  `COEP: require-corp` it needs a permissive CORP response from Cloudflare's insight endpoint — verify on isolated
  pages, or use `COEP: credentialless` there (the beacon needs no credentials anyway), or drop analytics on those
  few pages. Do not discover this in production.

## 2. TanStack Start as a static site

### Prerender options (official static-prerendering guide)

```ts
tanstackStart({
  prerender: {
    enabled: true, // master switch (example shows false)
    autoSubfolderIndex: true, // /page/index.html vs /page.html per page
    autoStaticPathsDiscovery: true, // merge discovered static routes with `pages`
    concurrency: 14, // parallel prerender jobs (example value)
    crawlLinks: true, // extract <a href> from rendered pages, prerender those too
    filter: ({ path }) => !path.startsWith("/do-not-render-me"),
    retryCount: 2,
    retryDelay: 1000,
    maxRedirects: 5,
    failOnError: true,
    onSuccess: ({ page }) => console.log(`Rendered ${page.path}!`),
  },
  pages: [{ path: "/my-page", prerender: { enabled: true, outputPath: "/my-page/index.html" } }],
});
```

Key semantics:

- **Automatic discovery**: all static (non-parameterised) routes are discovered and merged with `pages`. Excluded:
  routes with params (`/users/$userId`), layout routes (`_`-prefixed), component-less routes (API routes).
- **Dynamic routes**: prerender each concrete path by listing it in `pages`, or get them via `crawlLinks` — links
  found in already-prerendered pages are followed. For 551 tools: either enumerate all slugs in `pages` (generated
  from the tool registry at build time — preferable and explicit) or ensure home/category pages link every tool and
  rely on crawling. Belt-and-braces: do both, with `failOnError: true` so a missed page fails the build.
- `autoSubfolderIndex: true` emits `/tools/<slug>/index.html`, which pairs with Cloudflare's
  `html_handling: "auto-trailing-slash"` (canonical `/tools/<slug>/`).

### SPA mode (different tool — not what we want as the default)

`spa: { enabled: true }` prerenders **only the root route** to `/_shell.html` (configurable `outputPath`), rendering
the router's pending fallback instead of matched routes, with default prerender overrides
(`crawlLinks: false`, `retryCount: 0`). Docs warn SPA mode is _less SEO friendly_ (content needs JS execution) and
recommend prerendering as much as possible anyway, plus host rewrites of all 404s to the shell
(`/* /_shell.html 200`-style). We want full per-route prerendering for SEO; SPA shell mode is only a fallback for a
genuinely app-like tool that can't be prerendered.

### Where the HTML lands, and deploying assets-only

TanStack's hosting guide treats **`dist/client`** as the publishable static directory for Vite builds (e.g. Netlify
manual config `publish = "dist/client"`; Rsbuild emits `dist/client` + a `dist/server` bundle). Prerendered HTML is
written into the client output tree. The Cloudflare Workers recipe in the same guide instead builds a real SSR
Worker (`main: "@tanstack/react-start/server-entry"` + `@cloudflare/vite-plugin`) — for this site we deliberately
**skip that recipe**: no `@cloudflare/vite-plugin`, no `main`, no server functions/routes, no Nitro. Deploy only
`dist/client` as the assets-only Worker in §1 (`assets.directory: "./dist/client"`). Any server bundle in
`dist/server`/`.output` is simply not uploaded. Constraints this imposes (verify in prototype):

- No `createServerFn`/server routes in the deployed build (they would need the server entry).
- Heavy tool code must not execute during prerender: tool components that touch `window`, WASM, workers, file APIs
  must lazy-load (`React.lazy`/dynamic `import()` in an effect, or render a skeleton on the server) so the
  prerendered HTML is the SEO shell + fallback UI and the engine downloads only in the browser. This also keeps
  prerender fast (§2.1).

### 2.1 Is ~600-page prerender practical?

Yes, with the architecture above — the design is built for it:

- Prerender jobs run with configurable `concurrency` (14 in the docs example; raise/lower to machine cores/memory).
  600 lightweight React renders (static loaders reading a local registry) parallelise to well under a minute of
  render time on a typical CI/dev machine; the dominant cost is the Vite/Rolldown build of ~550 route chunks +
  shared chunks, i.e. minutes, not tens of minutes.
- Risks to prototype early: (a) memory if heavy libs are statically imported by route components (server render will
  import them — lazy-load, see above); (b) route-tree generation with 551 file routes — consider a single
  parameterised route (`$category/$slug`) driven by the registry + `pages` enumeration instead of 551 files, which
  also improves DX; (c) `crawlLinks` accidentally crawling junk — use `filter`.
- Gate: build a throwaway 600-route prototype and record wall time + peak memory + file count before committing.

## 3. Astro + Vite+

Vite+ (`vp`) facts (official Vite+ guide, checked 2026-12-13):

- `vp create` built-ins: `vite:monorepo`, `vite:application` (create-vite templates), `vite:library`,
  `vite:generator`. Recognised shorthands include **`@tanstack/start`**, `svelte`, `next-app`, `nuxt`,
  `react-router`, `vue` — **no Astro template**. Vite+'s own guidance: _"When no template fits… use your framework
  or tool's own initializer… Then follow the vp migrate guide."_
- `vp dev` _"always runs the built-in Vite dev server"_ (standard Vite config); `vp build` _"always runs the
  built-in Vite production build"_ (Vite 8 + Rolldown). To run a `package.json` script instead, Vite+ says use
  `vp run <script>` — built-ins cannot be redefined.
- `vp lint` (Oxlint), `vp fmt` (Oxfmt), `vp test` (Vitest), `vp check` (fmt+lint+typecheck) are framework-agnostic.

Astro facts (official Astro CLI reference): Astro has its **own CLI** — `astro dev`, `astro build` (writes `dist/`),
`astro preview`, `astro check` (type-checks inside `.astro` files), `astro sync` (generates types; run automatically
by dev/build/check) — with the standard generated scripts `"dev": "astro dev"`, `"build": "astro build"`.

Conclusion: **`vp dev`/`vp build` cannot drive an Astro app** — Astro's dev server/build are not plain Vite
dev/build (routing, content sync, islands, prerendering live in Astro). The workable split is:

- `astro dev` / `astro build` (own CLI, or via `vp run dev` / `vp run build` which just execute the scripts), and
- Vite+ for `vp lint` / `vp fmt` / `vp test` / `vp check` (typecheck caveat: keep `astro check` for `.astro` files;
  `vp check`'s typecheck does not replace it).
  Caution: avoid `vp migrate` blindly replacing Astro's pinned `vite` dependency — migrating is for Vite/Vitest
  projects; for Astro, add Vite+ as the lint/fmt/test layer only, unless VoidZero documents Astro support later.

## 4. Head-to-head for this site

Site shape: ~600 mostly-static SEO pages; each tool page = static explanation/SEO content + **one heavy interactive
React island**; home/categories/blog are content-only.

| Dimension                                                                                             | TanStack Start (prerendered)                                                                                                                                                                                                                                                                  | Astro + React islands                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JS shipped on a tool page                                                                             | Prerendered HTML (great SEO/no-JS content) + hydration of the **whole app shell**: React + TanStack Router/Start runtime on every page, incl. home/category/blog                                                                                                                              | Static HTML; **zero JS by default**; only the marked island ships JS (`client:load/visible/idle`). Category/blog pages ship ~0 JS. No router runtime (MPA navigation)                                                                   |
| Per-tool code splitting of heavy libs                                                                 | Automatic route code-splitting (`autoCodeSplitting`, `.lazy.tsx`, virtual routes): route component is its own chunk. Heavy lib statically imported by the component lands in that route's chunk (may preload on hover) — manual `React.lazy`/dynamic import still advised for WASM-class libs | Island = its own bundle; dynamic `import()` inside the island (e.g. on first interaction / `client:visible`) keeps pdf/ffmpeg-class chunks off the initial load entirely. Finer control per island                                      |
| Sitemap                                                                                               | No built-in sitemap in Start docs — generate from the tool registry in the build (trivial XML from the same data that drives `pages`)                                                                                                                                                         | `@astrojs/sitemap` (MIT, v3.7.8 checked) auto-crawls static routes incl. dynamic routes from `getStaticPaths()`, with `filter/serialize/customPages/chunks` and i18n `hreflang` support                                                 |
| i18n later                                                                                            | No built-in i18n routing in Start; you'd add `$locale` segment param or locale folders and multiply `pages` entries. Renders/files multiply by #locales in both frameworks (watch the 20,000-file cap)                                                                                        | Built-in i18n routing (`locales`, `defaultLocale`, `prefixDefaultLocale`, fallback, `astro:i18n` helpers like `getRelativeLocaleUrl`) — turnkey for static builds. (Per-language `domains` requires SSR — ignore for static.)           |
| Type-safe routing                                                                                     | **Strong**: typed params/search/loaders, `<Link>` checked against generated route tree; `notFoundComponent` boundaries                                                                                                                                                                        | File-based routing; links are plain `<a href="/…">` strings — typos are runtime 404s, not compile errors                                                                                                                                |
| DX for this shape                                                                                     | All-TS/TSX, one mental model, loaders; but Start brings client+server builds, server-fn concepts (unused here), route-tree codegen; 551 routes → prefer one param route + registry. Prerender must never execute browser-only tool code                                                       | `.astro` templates + MD/MDX/content collections are excellent for blog/SEO content; islands model is simple but each island is a separate React root (cross-island shared state = extra plumbing); two frameworks' conventions to learn |
| Reuse with owner's other project (TanStack Start + React 19 + ui-sdk-mira + Tailwind 4 + Vite+ + Bun) | **Direct**: same stack, `vp create @tanstack/start` exists, shared components/theme drop in unchanged; `vp dev/build` native                                                                                                                                                                  | React components port, but hosting shell, routing, data layer, and dev/build commands all differ; Vite+ used partially (§3); ui-sdk components still work inside islands                                                                |

Net assessment: on pure payload, Astro wins — for _this_ shape (page mostly static, one island) it ships strictly
less JS, especially on the non-tool pages, and its sitemap/i18n/content tooling is purpose-built. On tool pages the
gap narrows because the island dominates, and heavy engines are lazy in both. TanStack wins on type-safe routing,
single-framework DX, and — decisively here — reuse of an existing, working stack (same router, same ui-sdk
components, same Vite+/Bun toolchain, a supported `vp create` template).

## 5. Large WASM hosting with cross-origin isolation

### Rules (MDN: COEP / CORP headers)

- Cross-origin isolation = `Cross-Origin-Opener-Policy: same-origin` **plus** COEP (`require-corp` or
  `credentialless`); only then is `SharedArrayBuffer` available (`window.crossOriginIsolated`).
- Under `COEP: require-corp`, a cross-origin resource requested in `no-cors` mode (classic `<script>`, worker script,
  `fetch` without CORS, images, subresource loads) is **blocked unless** the response carries
  `Cross-Origin-Resource-Policy: cross-origin` (or `same-site` where applicable), **or** the resource is requested in
  `cors` mode and passes CORS.
- Under `COEP: credentialless`, `no-cors` cross-origin loads are allowed **without** CORP, but credentials are stripped.
  For public WASM/JS (no cookies needed) credentialless is the pragmatic choice on isolated pages.
- Same-origin resources are exempt from both checks — a WASM file served from the same origin needs no CORP/CORS.

### What jsDelivr gives you (verified 2026-12-13, HEAD requests)

`cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm` (32,232,419 bytes ≈ 30.7 MiB) and
`@ffmpeg/core-mt@0.12.10/…/ffmpeg-core.wasm` (32,718,323 bytes ≈ 31.2 MiB) and `@ffmpeg/ffmpeg@0.12.15/…/worker.js`
all respond with:

```
Access-Control-Allow-Origin: *
Access-Control-Expose-Headers: *
Cross-Origin-Resource-Policy: cross-origin
Content-Type: application/wasm (or application/javascript)
Cache-Control: public, max-age=31536000, immutable
```

So jsDelivr works under **either** COEP mode: `require-corp` via `CORP: cross-origin` for no-cors loads, and CORS
mode (`fetch(url, {mode:'cors'})`, `instantiateStreaming`) via `ACAO: *`. Note both ffmpeg cores **exceed the 25 MiB
Static Assets limit** — they cannot be shipped as Worker assets at all (single-thread too, not just -mt); options are
jsDelivr, R2, or a custom-built smaller core (ffmpeg.wasm docs explicitly support building a reduced core).
Also note `Timing-Allow-Origin: *` is present.

### What an R2 public bucket needs

R2 CORS policies produce `Access-Control-Allow-*` headers only — they do **not** set CORP. So for an R2-hosted core:

1. **CORS mode (works under `require-corp`)**: public bucket (custom domain preferred, see §1) + CORS policy
   (`AllowedOrigins` = site origin or `*`, `AllowedMethods: ["GET"]`, `ExposeHeaders` incl. `Content-Length`/`ETag`).
   Load via `fetch(url, {mode:'cors'})` → `WebAssembly.instantiateStreaming` (needs `application/wasm` MIME — set the
   object's `ContentType` on upload), or buffer via `arrayBuffer()` + `instantiate`. Workers (`new Worker(url)`) are
   CORS-mode module workers and likewise need ACAO.
2. **No-cors mode (works under `credentialless` page)**: plain `no-cors` fetch/script/worker loads from R2 succeed
   without CORP because credentials are stripped and the resource is public.
3. **Add CORP at the edge**: put the bucket behind a custom domain and add
   `Cross-Origin-Resource-Policy: cross-origin` via a Response Header Transform Rule — then no-cors loads also pass
   under `require-corp`. (Don't proxy R2 through a Worker just for this header: that would burn Free-plan Worker
   requests per download.)
   Simplest robust setup: R2 custom domain + CORS policy + Transform-Rule CORP, page uses `COEP: credentialless` (or
   `require-corp` since CORP now satisfied). `r2.dev` URLs: dev-only/rate-limited — not for production WASM delivery.

### Applying isolation on this site

Set COOP/COEP **per path** in `_headers` only for the handful of tool pages that need threads, e.g.:

```
/tools/video-converter/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: credentialless
```

Site-wide COEP is a footgun (breaks third-party embeds, analytics beacon per §1, any future ads/widgets).
Feature-detect (`globalThis.crossOriginIsolated`) and fall back to the single-thread core.

### Which engines need isolation at all?

Only engines that use `SharedArrayBuffer`/atomics across workers — i.e. **WASM threads (pthreads)** builds:

- **ffmpeg.wasm `@ffmpeg/core-mt`** — spawns extra workers sharing memory; ≈2× single-thread in ffmpeg.wasm's own
  benchmark (60.4s vs 128.8s sample transcode). Requires isolation; the single-thread `@ffmpeg/core` does **not**.
- Other Emscripten `-sUSE_PTHREADS` ports in this tool space (multithreaded builds of e.g. libvips/resize, some
  audio/video transcoders) — same requirement, only if you choose their threaded builds.
- Everything else commonly used here does **not** need isolation: single-thread WASM, WASM SIMD (SIMD ≠ threads),
  canvas/ImageBitmap pipelines, WebCodecs, Web Workers without shared memory, pdf-lib/PDF.js-class pure JS.
  Default posture: no page gets COOP/COEP unless its engine is a threaded build; prefer single-thread + good UX
  (progress, chunking) over global isolation cost/complexity. Mind licence flags from the brief (ffmpeg.wasm wrapper
  is MIT, but `@ffmpeg/core` inherits FFmpeg/library licences — e.g. x264/x265 GPL components — check per-build;
  not a hosting issue but a distribution one).

## Recommendation

**Adopt TanStack Start with full static prerendering, deployed assets-only to Cloudflare Workers Static Assets
(Free), with Vite+ (`vp dev/build/lint/fmt/test`) and Bun — i.e. reuse the owner's existing stack.**

1. Build: `prerender: { enabled: true, autoSubfolderIndex: true, autoStaticPathsDiscovery: true, crawlLinks: true,
   failOnError: true }` + explicit `pages` generated from the tool registry (one `$category/$slug` route or
   per-tool routes — prototype both for build time/file count); heavy engines lazy-loaded client-only. No SSR
   Worker, no server functions.
2. Deploy: `dist/client` → assets-only Worker (`not_found_handling: "404-page"`,
   `html_handling: "auto-trailing-slash"`, no `main`, no `run_worker_first`). `_headers` sets cache rules,
   per-path COOP/COEP only where a threaded WASM engine truly needs it; `_redirects` for legacy/alias URLs.
   Sitemap generated from the registry at build time.
3. Large WASM (>25 MiB, e.g. ffmpeg cores ≈31 MiB): serve from jsDelivr (verified CORP+CORS headers) or own R2
   public bucket on a custom domain with CORS + edge CORP header; prefer `credentialless` on isolated pages,
   feature-detect `crossOriginIsolated`, fall back to single-thread cores.
4. Analytics: Cloudflare Web Analytics (free, cookieless, proxied-auto). Verify beacon behaviour under COEP on
   isolated pages.
5. Decision gate (1–2 day prototype): 600 dummy prerendered routes — measure build wall-time/memory, files per
   deployment (must be < 20,000 with headroom for i18n), and Lighthouse JS on a tool page vs an Astro island spike.
   **Switch trigger to Astro:** if prerender build time or hydration payload/CWV on tool pages is unacceptable, or if
   content/blog/i18n requirements grow to dominate — Astro is the technically leaner static+islands choice, at the
   cost of a second framework, `astro dev/build` alongside partial Vite+, and losing type-safe routing. Absent that
   evidence, reuse wins: one stack across both projects, native `vp create @tanstack/start`, and the JS penalty is
   bounded to the pages that are interactive anyway.

## Sources

Checked 2026-12-13 unless noted.

Cloudflare Workers Static Assets / pricing / limits:

- https://developers.cloudflare.com/workers/static-assets/ (assets-only routing, `not_found_handling` values, run_worker_first)
- https://developers.cloudflare.com/workers/static-assets/binding/ (`directory`, `binding`, `run_worker_first` patterns/limits)
- https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ (static requests free/unlimited; run_worker_first Free-tier 429 warning; Range-request limitation)
- https://developers.cloudflare.com/workers/platform/limits/ (20,000 files Free / 100,000 Paid; 25 MiB; `_headers`/`_redirects` caps; Wrangler ≥4.34 note)
- https://developers.cloudflare.com/workers/platform/pricing/ (Free 100,000 requests/day; "Requests to static assets are free and unlimited"; R2 table)
- https://developers.cloudflare.com/workers/static-assets/headers/ (`_headers` format, 100 rules/2,000 chars, static-only application, detach syntax)
- https://developers.cloudflare.com/workers/static-assets/redirects/ (`_redirects` format/codes/limits, evaluated before headers, static-only)
- https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/ (SSG config, `404-page`, navigation requests)
- https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/ (`auto/force/drop-trailing-slash`, `none`; case-sensitivity)
- https://developers.cloudflare.com/workers/wrangler/configuration/#main ("The `main` key is optional for assets-only Workers")

Cloudflare R2:

- https://developers.cloudflare.com/r2/pricing/ (Free: 10 GB-month, 1M Class A, 10M Class B, egress free; operation classes; 2027 price-change note)
- https://developers.cloudflare.com/r2/buckets/public-buckets/ (custom domain vs `r2.dev` dev-only/rate-limited; cache/WAF features)
- https://developers.cloudflare.com/r2/buckets/cors/ (CORS policy fields → headers; public-bucket CORS; ExposeHeaders)

Cloudflare Web Analytics:

- https://developers.cloudflare.com/web-analytics/ ("Available on all plans", privacy-first)
- https://developers.cloudflare.com/web-analytics/get-started/ (proxied auto-injection vs manual snippet)
- https://developers.cloudflare.com/web-analytics/limits/ (10 non-proxied sites / unlimited proxied; Rules 0 on Free)
- https://blog.cloudflare.com/privacy-first-web-analytics/ (free, no traffic limits; no cookies/localStorage, no fingerprinting)

Response headers at the edge:

- https://developers.cloudflare.com/rules/transform/response-header-modification/ (set/add response headers e.g. CORP on a custom domain)

TanStack Start / Router:

- https://tanstack.com/start/latest/docs/framework/react/guide/static-prerendering (prerender options, discovery exclusions, crawlLinks)
- https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode (`/_shell.html`, SPA caveats/recommendations)
- https://tanstack.com/start/latest/docs/framework/react/guide/hosting (`dist/client` publish dir; Cloudflare SSR recipe being deliberately not used; Rsbuild `dist/client`+`dist/server`)
- https://tanstack.com/router/latest/docs/framework/react/guide/code-splitting (autoCodeSplitting, `.lazy.tsx`, virtual routes)
- npm view @tanstack/react-start → version 1.170.1, MIT (2026-12-13)

Vite+ and Astro:

- https://viteplus.dev/guide/ (toolchain overview, `vp dev/build/check/lint/fmt/test`, `vp run` vs built-ins)
- https://viteplus.dev/guide/create (built-in templates; `@tanstack/start` shorthand; no Astro; use framework initializer otherwise)
- https://viteplus.dev/guide/dev ("`vp dev` always runs the built-in Vite dev server")
- https://viteplus.dev/guide/build ("`vp build` always runs the built-in Vite production build", Vite 8 + Rolldown)
- https://docs.astro.build/en/reference/cli-reference/ (`astro dev/build/preview/check/sync`; generated `package.json` scripts)
- https://docs.astro.build/en/concepts/islands/ (zero-JS default, `client:*` directives, selective hydration)
- https://docs.astro.build/en/guides/integrations-guide/sitemap/ (`@astrojs/sitemap`: auto static/dynamic routes, i18n option, chunks)
- https://docs.astro.build/en/guides/internationalization/ (built-in i18n routing, fallback, `astro:i18n` helpers)
- npm view astro → 7.5.1 MIT; npm view @astrojs/sitemap → 3.7.8 MIT (2026-12-13)

Cross-origin isolation / WASM:

- https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy (require-corp vs credentialless; CORP-or-CORS rule; SharedArrayBuffer requires COOP+COEP)
- https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Resource-Policy (CORP directives `same-site|same-origin|cross-origin`)
- https://ffmpegwasm.netlify.app/docs/overview (single- vs multi-thread cores; worker architecture; custom reduced core)
- https://ffmpegwasm.netlify.app/docs/faq (mt ≈2× faster; licence split wrapper MIT vs core inherits FFmpeg licences)
- https://ffmpegwasm.netlify.app/docs/performance (core-mt 60.4s vs core 128.8s benchmark)
- Live HEAD checks 2026-12-13 (Invoke-WebRequest) against `https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm` (32,232,419 B), `@ffmpeg/core-mt@0.12.10/…/ffmpeg-core.wasm` (32,718,323 B), `@ffmpeg/ffmpeg@0.12.15/dist/esm/worker.js` — all returned `Access-Control-Allow-Origin: *`, `Cross-Origin-Resource-Policy: cross-origin`, immutable cache headers.
