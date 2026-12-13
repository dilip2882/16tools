# Browser-only

Every tool runs on the visitor's device. This is the product, not an optimisation.

## Must

- **No server code.** No `createServerFn`, server routes, API routes, Worker `main`, Durable Objects, KV, D1 or R2 writes. The deploy is `dist/client` and nothing else (`wrangler.jsonc` has no `main`).
- **No user data leaves the device.** File bytes, pasted text, form values and results are never sent with `fetch`, `sendBeacon`, `WebSocket`, image URLs or query strings. The only network requests a tool may make are `GET`s for our own static assets and for a pinned engine payload on a CDN named in [engines](engines.md).
- **No accounts, no cookies, no tracking pixels.** Analytics, if any, is Cloudflare Web Analytics (cookieless, page views only), added by the owner.
- **Persistence is local.** Drafts and settings use `localStorage` or IndexedDB on the device, and each tool that stores something offers a clear "delete" action.
- **Say it on the page.** Every tool page states that processing happens in the browser (the tool page template does this).

## When a tool seems to need a server

Redesign it first; drop it second; never add a backend.

| Need                              | Browser-only answer                                                                 |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| Fetch a third-party URL (CORS)    | Direct `fetch` only; explain CORS in the UI; optional user-supplied proxy URL field |
| Exchange rates, CPI, holidays     | A dated static dataset bundled at build time, with its source shown                 |
| A large engine (TeX Live, ffmpeg) | Lazy-loaded from a pinned CDN; see [engines](engines.md)                            |
| AI features                       | On-device only (built-in browser AI or WASM models); otherwise out of scope         |

## Headers

`public/_headers` (Cloudflare `_headers` syntax) applies to `/*`. The values follow OpenJellyKit's production policy (`vercel.json`), which the imported tools were built and tested against. `src/headers.test.ts` checks it.

- **CSP names no other origin.** `connect-src 'self' blob: data:`: tools read their own object and data URLs, never another site. The test fails on any `http(s):` source.
- **Exceptions, and why:**
  - `script-src 'unsafe-inline'`: TanStack Start's inline hydration scripts.
  - `'wasm-unsafe-eval'`: WebAssembly engines.
  - `blob:` in `script-src`, `worker-src` and `child-src`: workers built from blobs.
  - `frame-src 'self' blob:`: previews such as css-playground.
- **Locked down:** `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'` (plus `X-Frame-Options: DENY`) and `upgrade-insecure-requests`.
- **Other headers:** HSTS for one year with `includeSubDomains`. COOP and CORP `same-origin`. `nosniff`. `Referrer-Policy: no-referrer`.
- **Permissions-Policy:** camera, microphone, display capture, clipboard, autoplay and fullscreen are allowed on this origin only, for the media and copy tools. Everything else is denied.
- **`/assets/*`:** cached for a year as `immutable`, because the file names are content-hashed.

A change that needs another origin is a browser-only question first (see the top of this rule), not a header edit.
