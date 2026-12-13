# Engines

An engine is shared logic many tools call: decode → transform → encode for images, page operations for PDFs, demux → codec → mux for media, CSV parsing, crypto, ZIP. The engine list and which tools use each is in the [feasibility study](../research/2026-12-13-tool-feasibility.md); each engine gets a PRD before it is built.

## Must

- **Folder:** `src/engines/<name>/` with an `index.ts` public API. Tools import only from `#/engines/<name>`.
- **Lazy:** an engine's heavy dependencies are loaded with dynamic `import()` inside the engine, so importing the engine's types costs nothing.
- **Workers:** CPU-heavy engines expose a worker entry; the tool talks to it through one small typed message protocol per engine.
- **Typed inputs and outputs:** `Uint8Array` / `Blob` / `File` in, `Blob` (+ suggested file name) or plain data out. No React types in an engine.

## Portability

Engines are written so the same function can later run in three places: a browser tab (the site), a WebMCP tool registered by the page, and a local MCP package on the user's machine. So:

- Prefer pure TypeScript and WASM. Keep DOM, Canvas, WebCodecs and Web Audio behind a small adapter inside the engine, never spread through its API.
- No globals, no singletons holding user data, no `window` access at module top level.

## Payload hosting

| Payload size per file | Where it is served                                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ≤ 25 MiB              | Bundled by Vite into `dist/client/assets` (same origin, immutable cache)                                                                                                      |
| > 25 MiB              | Not allowed on Cloudflare static assets. Load from jsDelivr at a **pinned version** (or a public R2 bucket the owner creates), with integrity checked where the loader allows |

Every CDN-loaded payload is named here with its URL pattern before it ships:

| Engine     | Payload | Source |
| ---------- | ------- | ------ |
| (none yet) |         |        |

## Payloads (`public/vendor/`)

Heavy engine files (wasm, workers, OCR data) are copied unchanged from their npm packages into `public/vendor/<engine>/` by `scripts/copy-vendor.mjs` and served same-origin; nothing is fetched from a CDN. This is the self-hosted form of the ≤ 25 MiB row above: payloads that must stay separate unmodified files (LGPL) or are loaded by worker/wasm URL live under `/vendor` rather than being bundled into `/assets`. `public/vendor/` is gitignored; the committed `vendor-manifest.json` records the size and SHA-256 of every placed file, and the script refuses to run when `node_modules` no longer matches it, so an engine binary changes only through a reviewed manifest update. Each package's `LICENSE`/`COPYING` is copied beside its files (extensionless notice files get `.txt`) with a short `SOURCE.txt` naming the package and version.

To add or upgrade a payload:

1. Add or update its `ASSETS` entry (`pkg`, `from`, `to`) in `scripts/copy-vendor.mjs`.
2. Run `bun run vendor:update` to copy the files and rewrite `vendor-manifest.json`, then commit the manifest. The script also fails on any file over 25 MiB.
3. Expose the same-origin path in `src/lib/vendor/urls.ts` and load it by URL in the engine's worker. LGPL payloads (LAME, libheif/libde265) stay separate unmodified files, never bundled into our chunks.
4. Record the package and its upstream licence in `THIRD_PARTY_NOTICES.md`.

`bun run dev` and `bun run build` run the script first: in verify mode it populates `public/vendor/` and exits 1 if `node_modules` has drifted from the manifest. `bun run vendor:update` is the only mode that rewrites `vendor-manifest.json`.

## Cross-origin isolation

`SharedArrayBuffer` (multi-threaded WASM such as ffmpeg's `core-mt`) needs COOP + COEP. Set them **per path** in `public/_headers` only for the tool routes that need them, prefer `Cross-Origin-Embedder-Policy: credentialless`, and always keep a single-threaded fallback. Never isolate the whole site.
