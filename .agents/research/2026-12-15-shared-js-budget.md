# Shared page JS budget: what is in `index-*.js` and where the bytes went

Date: 2026-12-15
Scope: [ISS-3](../issues/closed/ISS-3-shared-page-js-at-budget.md), shared JS every tool page loads.

## Method

Baseline: `node scripts/copy-vendor.mjs && PRERENDER_CONCURRENCY=1 vp build`, then
`node scripts/measure-page-js.mjs tools/word-counter --max-bytes=128000`.

Attribution: one temporary local build with `build.sourcemap: true` (reverted afterwards), decoded
with `@jridgewell/trace-mapping`. Each module's generated slice was gzipped separately. Separate
gzip overstates a whole chunk because modules share a dictionary, so the per-module numbers below
are relative weights, not additive chunk sizes. The sourcemap comment itself added ~37 B per chunk
in that build (`index-*.js` 89,750 B there vs 89,713 B in the real build).

## Baseline (2026-12-15, before changes)

`tools/word-counter`: **127,938 B gzip** (gate 128,000 B, 62 B headroom).

| Chunk                 |      B gzip |
| --------------------- | ----------: |
| `index-*.js`          |      89,713 |
| `useSelector-*.js`    |      21,521 |
| `site-*.js`           |       5,503 |
| `jsx-runtime-*.js`    |       3,113 |
| `_slug-*.js`          |       2,979 |
| `runtime-*.js`        |       1,360 |
| `preload-helper-*.js` |         828 |
| `tool-list-*.js`      |         808 |
| `rolldown-runtime-*`  |         711 |
| `loaders-*.js`        |         658 |
| `tool-runtime-*.js`   |         287 |
| `compiler-runtime-*`  |         231 |
| `home__title-*.js`    |         140 |
| `route-*.js`          |          86 |
| **total**             | **127,938** |

Home (`/`) was 124,676 B in the sourcemap build (four chunks fewer: `_slug`, `loaders`,
`tool-list`, `tool-runtime`).

## Byte attribution

### `index-*.js` (89,713 B)

| Module                                                | B gzip (slice) |
| ----------------------------------------------------- | -------------: |
| `react-dom/cjs/react-dom-client.production.js`        |         62,912 |
| `seroval/dist/opaque-reference-*.js`                  |          3,414 |
| `seroval/dist/read-*.js`                              |          2,927 |
| `seroval/dist/parser-*.js`                            |          2,012 |
| `seroval/dist/write-*.js`                             |          1,885 |
| `scheduler/cjs/scheduler.production.js`               |          1,486 |
| `react-dom/cjs/react-dom.production.js`               |          1,237 |
| `@tanstack/start-client-core/.../serverFnFetcher.js`  |          1,179 |
| `@tanstack/start-client-core/.../frame-decoder.js`    |          1,068 |
| `@tanstack/react-router/dist/esm/Match.js`            |            953 |
| unmapped glue                                         |            846 |
| `@tanstack/store/dist/atom.js`                        |            822 |
| `@tanstack/store/dist/alien.js`                       |            805 |
| `src/components/shell/sidebar.tsx`                    |            786 |
| `@tanstack/react-router/dist/esm/Asset.js`            |            765 |
| `@tanstack/react-router/dist/esm/headContentUtils.js` |            722 |
| `seroval-plugins/dist/web.js`                         |            677 |
| `src/routes/__root.tsx`                               |            643 |
| `@tanstack/react-router/dist/esm/CatchBoundary.js`    |            626 |
| `src/components/site/icons.tsx`                       |            560 |
| `src/components/shell/top-bar.tsx`                    |            523 |
| `seroval/dist/error-*.js`                             |            491 |
| `src/seo/json-ld.ts`                                  |            470 |
| `@tanstack/react-router/dist/esm/Transitioner.js`     |            450 |
| `router-core/.../serializer/rawStreamCodec.js`        |            444 |
| `src/components/shell/palette-trigger.ts`             |            441 |
| `src/stale-build.ts`                                  |            422 |
| `src/routes/.../tools/$slug.tsx`                      |            397 |
| `src/routes/.../$category.tsx`                        |            376 |
| `src/components/shell/app-shell.tsx`                  |            359 |
| `src/routes/(site)/404.tsx`                           |            354 |
| `@tanstack/react-router/dist/esm/Matches.js`          |            342 |
| `router-core/.../manifest.js`                         |            329 |
| remaining modules                                     |       < 310 ea |

The large non-React block is the **server-function RPC + seroval stack**:

- `seroval` modules: 3,414 + 2,927 + 2,012 + 1,885 + 491 + 677 = **11,406 B**
- Start client RPC: `serverFnFetcher` 1,179 + `frame-decoder` 1,068 +
  `createClientRpc` 145 + `ServerFunctionSerializationAdapter` 159 +
  `getDefaultSerovalPlugins` 104 + `constants` 120 = **2,775 B**
- router-core serializers (`rawStreamCodec` 444, `RawStreamJSONPlugin` 194,
  `ShallowErrorPlugin` 176, `makeSerovalPlugin` 172, `RawStreamRPCPlugin` 129,
  `RawStream` 83) = **1,198 B**

It was pulled in only because TanStack Start's default client entry
(`node_modules/@tanstack/start-client-core/dist/esm/client/hydrateStart.js:21`) always pushes
`ServerFunctionSerializationAdapter`; that adapter imports `createClientRpc`, which imports
`serverFnFetcher` and `seroval` (`serverFnFetcher.js:5`). The site has no server functions
(no `createServerFn`, browser-only), and the prerendered hydration scripts contain no
`$_TSR.p(` deferred calls (0 of 859 pages).

### `useSelector-*.js` (21,521 B)

This is not a store library pulled in for one hook. The file name is just the last export in the
chunk; it is the TanStack Router client core:

| Module                                                     | B gzip (slice) |
| ---------------------------------------------------------- | -------------: |
| `@tanstack/router-core/dist/esm/load-client.js`            |          7,104 |
| `@tanstack/router-core/dist/esm/router.js`                 |          5,959 |
| `@tanstack/router-core/dist/esm/new-process-route-tree.js` |          3,042 |
| `@tanstack/history/dist/esm/index.js`                      |          1,849 |
| `@tanstack/router-core/dist/esm/utils.js`                  |          1,426 |
| `@tanstack/router-core/dist/esm/scroll-restoration.js`     |          1,155 |
| `@tanstack/router-core/dist/esm/path.js`                   |            835 |
| `use-sync-external-store` shim + with-selector             |      419 + 372 |
| `@tanstack/router-core/dist/esm/stores.js`                 |            400 |
| other router-core modules                                  |         ~1,700 |

### Other shared chunks

- `site-*.js` (5,503 B): `@tanstack/react-router` `link` 1,952, SEO helpers
  (`generate-tanstack-start-seo.ts` 715, `seo/site.ts` 297, alternate links 213,
  Open Graph 198, robots 192, localized canonical 146, normalize 135, title 111 = **2,007**),
  router-core `route` 549 + react-router `route` 259, `i18n/link` 263, `i18n/paths` 291,
  `i18n/locales` 241, route hooks (`useMatch` 235, `useParams` 156, `useSearch` 130,
  `useLoaderData` 118, `useNavigate` 110, `useLoaderDeps` 95, `useRouteContext` 82).
- `jsx-runtime-*.js` (3,113 B): React 2,930 + jsx runtime 231.
- `_slug-*.js` (2,979 B): `tool-page.tsx` 1,324, `tool-host.tsx` 921, messages and glue.
- `runtime-*.js` (1,360 B): Paraglide runtime (`src/i18n/paraglide/runtime.js`).

Checked and clean:

- **Catalogue data** is not in the shared entry: `catalog-*.js` is not referenced by any tool
  page HTML; loaders use `await import("#/catalog")` (root `src/routes/__root.tsx:14`,
  tool `$slug` loader `src/routes/{-$locale}/(catalog)/tools/$slug.tsx:11`).
- **Search / command palette** is already lazy: `src/components/shell/palette-trigger.ts:38,56`
  dynamically imports `./command-palette`, and `command-palette-*.js` is absent from page HTML.
- **Devtools** imports in `src/routes/__root.tsx` are dead-code eliminated in production
  (`TanStackDevtools` / `TanStackRouterDevtoolsPanel` absent from the bundle; only React's
  `__REACT_DEVTOOLS_GLOBAL_HOOK__` string remains).
- **i18n** ships only the Paraglide runtime and the message modules used; no all-locale bundle.
- **Icons** are already inline SVGs (`src/components/site/icons.tsx`, 560 B).

## Changes kept

### 1. Slim client hydration entry: `src/client.tsx` (-12,466 B total)

TanStack Start resolves a user `src/client.tsx` as the client entry
(`@tanstack/start-plugin-core/dist/esm/planning.js:23,63`; `resolve-entries.js`), so no framework
alias or patch is needed. The new entry reproduces Start's behaviour minus the server-function
adapter: `getRouter()` from `#/router`, `router.update({ basepath })` derived from
`import.meta.env.BASE_URL`, `hydrate(router)` when `router.stores.ids` is empty, and
`window.$_TSR?.h()` after hydration. It does not register a `ServerFunctionSerializationAdapter`
or serialization plugins because the site has no server functions (`startInstance` is `undefined`
in the default start entry, `node_modules/@tanstack/react-start/dist/plugin/default-entry/start.ts`).

Measured after rebuilding:

- total: **127,938 -> 115,472 B (-12,466 B)**
- `index-*.js`: **89,713 -> 77,135 B (-12,578 B)**; all `seroval`, `seroval-plugins`,
  `serverFnFetcher`, `frame-decoder`, `createClientRpc`, `ServerFunctionSerializationAdapter` and
  serializer modules are gone from the built JS.
- `useSelector-*.js`: 21,521 -> 21,641 B (+120 B, chunk boundary shifted).
- prerendered HTML is content-identical (normalised for asset hashes/modulepreload tags and the
  hydration data script) for `/tools/word-counter/`, `/tools/json-formatter/`, `/` and `/404.html`.

Trade-off: if server functions are ever added, the app needs Start's default client entry again
(or the adapter explicitly added in `src/client.tsx` and `window.__TSS_START_OPTIONS__` populated).
Today there are none, and the build is fully static.

### 2. `head`-only SEO behind dynamic imports (-1,380 B total)

`head` accepts `Awaitable` (`node_modules/@tanstack/router-core/dist/esm/route.d.ts:352`) and both
the client and server await it (`load-client.js:608`, `load-server.js:384`), so the five routes
that build SEO now `await import("#/seo/site")` (and `#/seo/json-ld` on the tool page) inside
`head`:

- `src/routes/{-$locale}/(catalog)/tools/$slug.tsx`
- `src/routes/{-$locale}/(catalog)/$category.tsx`
- `src/routes/{-$locale}/(catalog)/tools/index.tsx`
- `src/routes/{-$locale}/(site)/index.tsx`
- `src/routes/(site)/404.tsx`

Measured after rebuilding:

- total: **115,472 -> 114,092 B (-1,380 B)**
- `index-*.js`: 77,135 -> 77,015 B (-120 B; `json-ld.ts` moved out)
- `site-*.js` (5,498 B) split into `link-*.js` (3,723 B) + `locales-*.js` (521 B); the SEO
  helper code no longer ships on first load.
- prerendered HTML remains content-identical (meta, canonical/hreflang, JSON-LD, body markup).

## Result

`tools/word-counter` and `tools/json-formatter`: **114,092 B gzip**, down **13,846 B (10.8%)**
from 127,938 B. Home `/`: **110,635 B gzip**. Per-chunk final totals for `tools/word-counter`:

| Chunk                 |      B gzip |
| --------------------- | ----------: |
| `index-*.js`          |      77,015 |
| `useSelector-*.js`    |      21,641 |
| `link-*.js`           |       3,723 |
| `jsx-runtime-*.js`    |       3,113 |
| `_slug-*.js`          |       2,976 |
| `runtime-*.js`        |       1,360 |
| `preload-helper-*.js` |         828 |
| `tool-list-*.js`      |         803 |
| `rolldown-runtime-*`  |         711 |
| `loaders-*.js`        |         657 |
| `locales-*.js`        |         521 |
| `tool-runtime-*.js`   |         287 |
| `compiler-runtime-*`  |         231 |
| `home__title-*.js`    |         140 |
| `route-*.js`          |          86 |
| **total**             | **114,092** |

## Considered and rejected

- **Dropping `scrollRestoration: true`** (`src/router.tsx:11`): removes `scroll-restoration.js`
  (~1,155 B slice) and router glue, but changes back/forward scroll behaviour. Not a no-op.
- **Replacing React/React DOM or `@tanstack/router-core` features**: React DOM + scheduler is
  ~64.4 KB gzip and unavoidable for React hydration; changing framework/dependency is out of
  scope and would change behaviour or require a dependency change.
- **Lazy-loading `NotFoundPage` / tool page shell**: at most ~350 B, risks a flash of missing
  404/related content and prerender suspense; not worth it once the RPC entry is gone.
- **Removing devtools imports**: already tree-shaken to 0 B in production.
- **Aliasing `serverFnFetcher` or `seroval` to stubs in Vite**: would work but pokes inside
  framework paths; the supported `src/client.tsx` entry resolves the same bytes cleanly.
- **Catalogue, search, palette, i18n, icons**: already lazy or per-message/inline SVG; measured
  above and left alone.

## Sources

- Baseline/measures: `scripts/measure-page-js.mjs`, `scripts/copy-vendor.mjs`,
  `scripts/check-dist.mjs`.
- TanStack Start entry resolution:
  `node_modules/@tanstack/start-plugin-core/dist/esm/planning.js:23-94`,
  `node_modules/@tanstack/start-plugin-core/dist/esm/resolve-entries.js:1-35`,
  `node_modules/@tanstack/react-start/dist/plugin/default-entry/client.tsx`,
  `node_modules/@tanstack/react-start/dist/plugin/default-entry/start.ts`.
- Default hydration + server-function adapter:
  `node_modules/@tanstack/start-client-core/dist/esm/client/hydrateStart.js:1-49`,
  `node_modules/@tanstack/start-client-core/dist/esm/client/ServerFunctionSerializationAdapter.js:1-20`,
  `node_modules/@tanstack/start-client-core/dist/esm/client-rpc/createClientRpc.js:1-18`,
  `node_modules/@tanstack/start-client-core/dist/esm/client-rpc/serverFnFetcher.js:1-40`.
- Router `hydrate`, `head` awaitable, and hydration scripts:
  `node_modules/@tanstack/router-core/dist/esm/load-client.js:608,1111-1182`,
  `node_modules/@tanstack/router-core/dist/esm/load-server.js:374-386`,
  `node_modules/@tanstack/router-core/dist/esm/route.d.ts:352`,
  `node_modules/@tanstack/router-core/dist/esm/ssr/tsrScript.js:1`,
  `node_modules/@tanstack/router-core/dist/esm/ssr/hydrationScripts.js:1-20`.
- App files changed:
  `src/client.tsx`,
  `src/routes/{-$locale}/(catalog)/tools/$slug.tsx`,
  `src/routes/{-$locale}/(catalog)/$category.tsx`,
  `src/routes/{-$locale}/(catalog)/tools/index.tsx`,
  `src/routes/{-$locale}/(site)/index.tsx`,
  `src/routes/(site)/404.tsx`.
