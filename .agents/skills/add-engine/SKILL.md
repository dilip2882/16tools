---
name: add-engine
description: Build a shared engine in src/engines/<name>/ (raster pipeline, PDF document ops, media transcode, CSV, crypto, ZIP, …) that several tools call, including its worker, lazy-loaded libraries and tests. Use before building the tools of a category.
---

# Add an engine

Rules in play: [engines](../../rules/engines.md), [dependencies](../../rules/dependencies.md), [browser-only](../../rules/browser-only.md), [testing](../../rules/testing.md).

## Steps

1. **Spec.** The engine has a PRD (`.agents/prds/engines/<ID>-<name>/README.md`) listing the tools it serves, taken from the [feasibility study](../../research/2026-12-13-tool-feasibility.md) "Shared engines" sections.
2. **Libraries.** Confirm each library's licence, version and size with `npm view` (the [dependency-reviewer](../../agents/dependency-reviewer.md) checklist). The coordinator installs with `bun add -E`. Payloads over 25 MiB are not bundled: add a row to the payload table in [engines](../../rules/engines.md#payload-hosting).
3. **API.** `src/engines/<name>/index.ts` exports typed functions: bytes/`Blob` in, `Blob` + file name or plain data out. Heavy libraries are imported inside the functions. Browser-only APIs (Canvas, WebCodecs, Web Audio) sit behind one adapter file so the rest stays portable ([portability](../../rules/engines.md#portability)).
4. **Worker.** If an operation can exceed ~50 ms, add `<name>.worker.ts` and a typed request/response protocol; expose progress and cancellation (`AbortSignal`).
5. **Tests.** Unit tests on the pure parts with tiny fixtures; note which browser-only paths were checked by hand.
6. **First tool.** Build the simplest tool that uses the engine ([add-tool](../add-tool/SKILL.md)) in the same slice, to prove the API.

## Done means

- [ ] Importing the engine does not pull its heavy libraries into the tool's initial chunk (check `dist/client/assets` after `bun run build`).
- [ ] Every library is permissive and pinned; no file > 25 MiB in `dist/client`.
- [ ] The PRD lists the engine API and its first tool as shipped.

Reference patterns (read-only): `.internal/reference/squoosh/` (codec workers), `.internal/reference/openjellykit/src/engines/`, `.internal/reference/CyberChef/src/core/operations/`.
