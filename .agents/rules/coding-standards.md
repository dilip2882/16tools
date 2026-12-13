# Coding standards

- **TypeScript strict** (`tsconfig.json`, incl. `noUncheckedIndexedAccess`). No `any`, no non-null `!`, no `as` (lint-enforced; the reviewed exceptions are listed in [code-quality](code-quality.md)).
- **Derive types** from the source (`(typeof CATEGORY_IDS)[number]`), never restate them.
- **Pure functions for logic**; React components only orchestrate. Inputs validated at the edge of the tool (user input, files).
- **Names:** files kebab-case; components PascalCase; functions say what they do (`compressImage`, not `process`). A tool folder is named exactly its slug.
- **Imports:** `#/…` for anything outside the current folder; `./` inside it; never `../` (lint-enforced). No barrel re-exports except an engine's or the catalogue's `index.ts`.
- **Errors:** throw `Error` with a message a user can read; the widget catches and shows it. No silent `catch {}`.
- **Async:** no floating promises; every promise is awaited, returned or explicitly `void`ed with a reason.
- **Comments are rare:** a browser quirk, a constraint, or a trade-off, in one or two lines. Never narrate the code. No JSDoc on app code.
- **Size:** split a file because it mixes responsibilities, not because of its line count. About 300 lines per module and 250 per component is a guide to whether it still reads as one thing.

Ported from edtech's coding standards (2026-12-13):

- **An indexed read is `T | undefined`.** Narrow it where you read it: use a guard, `?.`, `.at()` with a check, or `find` instead of `[0]`. Never use `!` or `as`.
- **`satisfies` for lookup and config maps.** Use `as const` objects, not `enum`. Use `interface` for object shapes and `type` for unions and mapped types.
- **Readable at the call site:**
  - no `d`, `x`, `tmp` or `res2`;
  - a blank line after a guard;
  - early returns, not `else` pyramids;
  - no nested ternary;
  - at most three positional parameters, otherwise one object;
  - no `await` inside an object literal.
- **Magic values get a name** when used twice or when their meaning is not obvious.
- **Search before writing a helper** (`src/lib`, `src/ui`, `src/engines`). Never duplicate one.
- **A wrapper must add something:** validation, mapping or a seam. A function that only forwards is not a layer.
- **Cancellable work takes an `AbortSignal` and passes it on.** Combine signals with `AbortSignal.any`. A worker, stream reader or object URL is released on every path, with `try … finally`.
- **Complexity for an unlikely case needs the owner's yes.** First write down the failure scenario, how likely it is and what it costs.
- **No suppressions:** no `@ts-ignore`, `@ts-expect-error` or lint-disable comments. Fix the type or the code. A rule that is wrong for a file goes through review in `lint/config.ts`.
