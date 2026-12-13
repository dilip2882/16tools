# Tools

Anatomy of one tool, `src/tools/<slug>/`.

```text
src/tools/<slug>/
  index.tsx        the widget: default export, no props; UI and state only
  <verb>.ts        pure logic (or a thin call into an engine); no React, no DOM where avoidable
  <verb>.test.ts   unit tests for the logic
```

## Must

- **Logic is separate from UI.** `index.tsx` gathers input, calls a function, shows the result. The function lives in a `.ts` file (or an engine) and is unit-tested. This is also what lets the same function run in a Web Worker, in WebMCP and in a local MCP package later ([engines](engines.md#portability)).
- **Reuse an engine** when one exists; when a second tool needs the same logic, move it into `src/engines/` first.
- **Work over ~50 ms runs in a Web Worker** (`new Worker(new URL("./x.worker.ts", import.meta.url), { type: "module" })`) so typing and scrolling never stall. Batch tools process files one by one and report progress.
- **Heavy imports are dynamic.** A library over ~30 KB gzipped is `await import()`ed when the user acts, not at widget load.
- **Input:** a file picker _and_ drag-and-drop _and_ paste where it makes sense; accept attributes list real MIME types. Never assume one file.
- **Output:** a download with a sensible file name (`<original>-<tool>.<ext>`), a copy button for text, and a ZIP for many files. Revoke object URLs when replaced.
- **Errors are shown, not thrown away:** a readable message in the widget for bad input, unsupported browser features, and files too large for the device.
- **Feature-detect** browser APIs (WebCodecs, `BarcodeDetector`, `showDirectoryPicker`, AVIF encode) and show a fallback or an honest "not supported in this browser" message.
- **Accessible:** every control has a name, keyboard works, results are announced (`aria-live`) when they change.

## Never

- Import another tool's folder.
- Fetch anything with user data ([browser-only](browser-only.md)).
- Ship a widget whose catalogue entry is still `planned`, or the reverse.
