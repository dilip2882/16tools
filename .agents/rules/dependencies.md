# Dependencies

## Licences

Owner decision 2026-12-13: licences are not a blocker for this personal project; prefer permissive, record everything.

- **Preferred:** MIT, Apache-2.0, BSD-2/3-Clause, ISC, MPL-2.0 (use unmodified), Zlib, 0BSD, Unlicense, CC0; **OFL-1.1 for fonts**.
- **LGPL:** allowed as a separate, unmodified file (e.g. a WASM/JS file under `public/vendor/` loaded by URL in a worker), never bundled into our chunks — OpenJellyKit's pattern (LAME, libheif).
- **GPL / AGPL / non-commercial:** allowed only with a one-line note in the PRD saying which tool needs it and why no permissive option works.
- **Every** third-party notice (dependencies we ship, code ported from OpenJellyKit) goes in `THIRD_PARTY_NOTICES.md`.
- Check with `npm view <pkg> license version dist.unpackedSize` and the repo's LICENSE file; record the result in the PRD.

## Adding a dependency

1. Search what exists first (an engine, the platform API: `Intl`, WebCrypto, `CompressionStream`, `Intl.Segmenter`, canvas).
2. Prefer small, tree-shakeable, ESM, maintained in the last 12 months.
3. Pin exact versions for engine libraries and WASM (`bun add -E`); ranges are fine for tooling.
4. Note in the PR/handoff: name@version, licence, gzipped size, which tools use it.
5. Delegated implementers never add dependencies; they report the need and the coordinator adds it.

## Budgets

- The shared app shell (every page) stays under ~110 KB gzipped of JS.
- A tool's own chunk (before user action) stays under ~50 KB gzipped; heavy libraries load on action.
- No single built file over 25 MiB (Cloudflare limit), and the whole deploy under 20,000 files.
