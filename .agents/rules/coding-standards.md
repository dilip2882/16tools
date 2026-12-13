# Coding standards

- **TypeScript strict** (`tsconfig.json`, incl. `noUncheckedIndexedAccess`). No `any`, no non-null `!`, no `as` (lint-enforced; the reviewed exceptions are listed in [code-quality](code-quality.md)).
- **Derive types** from the source (`(typeof CATEGORY_IDS)[number]`), never restate them.
- **Pure functions for logic**; React components only orchestrate. Inputs validated at the edge of the tool (user input, files).
- **Names:** files kebab-case; components PascalCase; functions say what they do (`compressImage`, not `process`). A tool folder is named exactly its slug.
- **Imports:** `#/…` for anything outside the current folder; `./` inside it; never `../` (lint-enforced). No barrel re-exports except an engine's or the catalogue's `index.ts`.
- **Errors:** throw `Error` with a message a user can read; the widget catches and shows it. No silent `catch {}`.
- **Async:** no floating promises; every promise is awaited, returned or explicitly `void`ed with a reason.
- **Comments are rare:** a browser quirk, a constraint, or a trade-off, in one or two lines. Never narrate the code. No JSDoc on app code.
- **Size:** a file over ~300 lines is split by responsibility.
