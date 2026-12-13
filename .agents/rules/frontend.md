# Frontend (TanStack Start as a static site)

TanStack Start renders every route once, at build time, to `dist/client/<path>/index.html` (`vite.config.ts` → `prerender`). After that the site is a client-side React app. There is no server at runtime.

## Route layout

File routes use **route groups**: a folder in parentheses organises files and can carry a shared layout (`route.tsx`) without adding a URL segment (same convention as Next.js `(marketing)` and the SaaSWeave reference).

```text
src/routes/
  __root.tsx                 document shell, header
  (site)/404.tsx             /404 → dist/client/404.html (one page, outside the locale)
  {-$locale}/route.tsx       optional locale segment: 404 for unknown or explicit base locale
  {-$locale}/(site)/index.tsx            /
  {-$locale}/(catalog)/$category.tsx     /<category>/ (and /<locale>/ home, see i18n rule)
  {-$locale}/(catalog)/tools/index.tsx   /tools/
  {-$locale}/(catalog)/tools/$slug.tsx   /tools/<slug>/
```

Every page sits under the optional `{-$locale}/` segment: English at `/`, other locales at `/<lang>/`. Links, text and hreflang follow [i18n](i18n.md).

## Must

- **Routes are thin.** A route file reads the catalogue, sets `head`, and renders components. Logic lives in tools, engines and components.
- **Loaders are pure and synchronous over bundled data** (the catalogue). They run at build time _and_ in the browser on client navigation, so they never fetch, never read env secrets, never touch `window`.
- **Unknown params throw `notFound()`.** The build fails on a broken page (`failOnError: true`).
- **Trailing slashes everywhere.** The router uses `trailingSlash: "always"`, links use `to="/tools/$slug/"`, canonical URLs end in `/`, and Cloudflare serves `auto-trailing-slash`. The typed router rejects a link without the slash.
- **Tool widgets mount on the client only.** `src/components/tool/tool-host.tsx` wraps the lazy `Tool.tsx` in `<ClientOnly>`, an error boundary and `<Suspense>`. The prerendered HTML carries the page copy, not the widget.
- **The catalogue loads inside loaders** (`await import("#/catalog")`), so the tool index stays out of the shared bundle.
- **A new non-tool page** adds its path to `src/catalog/paths.ts`, so it is prerendered and in the sitemap.

## State ownership

The React Compiler is on. Walk this table top to bottom and pick the first fit:

| Value                                                         | Owner                                                                         |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Catalogue data (tools, categories, copy)                      | The route loader, read with `Route.useLoaderData()`                           |
| Derived from props, loader data or other state                | A plain `const` in render. Never state plus an effect                         |
| A tool's inputs and results                                   | The tool's shell or its `useState`, inside `src/tools/<category>/<slug>/`     |
| A transition with a side effect (run, cancel, worker message) | The event handler that causes it, or one named hook in `src/ui`/`src/lib`     |
| A browser subscription (media query, storage, resize)         | One `useSyncExternalStore` hook in `src/ui`/`src/lib`, with a server snapshot |
| Reset when an identity changes                                | A `key` on the component, never an effect that copies props into state        |

- **No effects in pages, components or tools** (`house/no-effect-hooks`). Existing tool effects are on the [ratchet](code-quality.md#the-ratchet-lintratchet-listts) and are removed when the tool is touched.
- **No `useMemo` or `useCallback`** (`house/no-manual-memoization`). A value made once per module goes to module scope.
- **One status, not many flags.** Use `status: "idle" | "running" | "done" | "error"`, not `isLoading` / `isError` / `isDone`.

## Never

- `createServerFn`, server routes, middleware or anything that needs a runtime ([browser-only](browser-only.md)).
- Read `window`, `document` or browser APIs during render of a prerendered component. Do it inside a `ClientOnly` widget, or in a `useSyncExternalStore` hook with a server snapshot.
- Edit `src/routeTree.gen.ts` (generated on build and dev).
