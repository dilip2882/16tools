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

A change that adds any network call goes through `security-privacy-reviewer`.
