# ISS-1: "Try another tool" suggestions fetch a file the build never writes

- **What:** `src/ui/refusal.ts:46` fetches `FILE_ROUTES_PATH` (`/file-routes.json`, `src/lib/file-routes.ts:23`) to suggest a tool that accepts a refused file. Upstream generates that file in its own build, under `src/generated/` and `scripts/`, which `scripts/kit-import.mjs` does not copy. Our build has no `/file-routes.json`, so the fetch 404s. The error is caught, and the suggestion silently never appears.
- **Expected:** dropping a file a tool cannot take offers the tools that can, as upstream does.
- **Repro:** on `/tools/epub-to-text/`, drop a `.png`. No "open it in…" suggestion appears, and the network tab shows a 404 for `/file-routes.json`.
- **Severity:** low. It is polish, no data leaves the device, and the fetch is same-origin.
- **Owner rule:** [browser-only](../../rules/browser-only.md) allows same-origin static files. `house/no-network` flags the `fetch`, so the file is on the lint ratchet.
- **Fix idea:** generate `public/file-routes.json` from the catalogue at build time, from `accepts` in each `meta.ts`, in the shape `decodeFileRoutes` reads. Or inline the routes into a lazily imported module and drop the fetch. The second also removes the file from the ratchet.
- **Closed (2026-12-13):** took the second idea. `src/catalog/kit.test.ts` now also generates `src/catalog/file-routes.json` from each own (non-preset) tool's `accepts` and `produces`, drift-tested exactly like `kit.json`; `src/ui/refusal.ts` lazy-imports that JSON with `await import()` instead of `fetch(FILE_ROUTES_PATH)`, and the `house/no-network` entry for `src/ui/refusal.ts` was pruned from `lint/ratchet-list.ts`.
