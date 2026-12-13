# Code quality gate

`vp check` enforces this. It is the same gate as the owner's edtech repo, ported on 2026-12-13. A rule here is a check, not advice: if it fails, fix the code, not the config.

## What runs

| Layer           | Where                   | What it enforces                                                                                                   |
| --------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| TypeScript      | `tsconfig.json`         | `strict`, `noUncheckedIndexedAccess`, `isolatedModules`, `noUnused*`                                               |
| Oxlint rule set | `lint/config.ts`        | eslint, react, react-perf, jsx-a11y, typescript (type-aware), import, promise, unicorn; edtech's choices on top    |
| React Compiler  | `vite.config.ts`, lint  | `viteReact({ compiler: true })`, plus the `react-hooks-js/*` rules (purity, refs, static components, …)            |
| TanStack Router | lint                    | `create-route-property-order`                                                                                      |
| anti-slop       | `lint/anti-slop/` (MIT) | No widening then asserting, no chained or unexplained assertions, no `unknown` dictionaries, no runtime `typeof` … |
| House rules     | `lint/house/` (+ tests) | See below                                                                                                          |

## House rules (`lint/house/`)

- **`no-network`** in `src/routes`, `src/components`, `src/tools` and `src/ui`: no `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` or `sendBeacon`. This is the [browser-only](browser-only.md) promise as a check. Engine payloads load through one reviewed loader in `src/engines/` (planned).
- **`no-type-assertion`** in `src/`: no `as` except `as const`.
  - The allow-list is in `lint/config.ts`. Each listed file has one assertion, with a `// SAFETY:` comment saying why it holds.
  - Add a file only after review. Today the list is `src/i18n/link.tsx` only: the generic-to-union widening TypeScript cannot prove.
- **`no-manual-memoization`**: no `useMemo` or `useCallback`, because the React Compiler memoizes.
- **`no-overzealous-destructuring`**: at most 5 names per object pattern. The ported SEO helpers are exempt, as they are in edtech.
- **`no-effect-hooks`** in `src/routes`, `src/components` and `src/tools`: no `useEffect`, `useLayoutEffect` or `useInsertionEffect`. Effects are only for synchronising with something outside React, such as a subscription, a timer, a canvas or a DOM API. That code goes in one named hook in `src/ui` or `src/lib`, and the page or tool calls the hook. Otherwise:
  - derive the value in render;
  - do the work in the event handler;
  - reset state with a `key`.

  See [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect). `useState` stays allowed: a tool's inputs are local UI state, and nothing here has a server cache or a form library to own them.

## Also enforced

- **UI text:** no literal text in JSX in routes, components or tools (`react/jsx-no-literals`). Text comes from `m.*()` ([i18n](i18n.md)).
- **Links:** no router `Link`, `useNavigate` or `redirect` in UI code. Use `#/i18n/link`.
- **Imports:** no `../` imports. Use `#/…`.
- **Components:** none created during render. Example: the lazy tool elements are created once, at module scope, in `src/components/tool/tool-host.tsx`.

## The ratchet (`lint/ratchet-list.ts`)

Every rule is an error everywhere, including the imported OpenJellyKit layer. The files that already broke a rule when it was introduced are listed in `lint/ratchet-list.ts`, and that rule is off for exactly those files. A new violation anywhere else fails `vp check`, and the list only shrinks. The ratchet is ported from edtech.

- `bun run lint:ratchet` fails when a listed file now passes its rule. Run `node lint/ratchet.mjs --prune` in the same change as the fix.
- A new rule records today's violators once with `node lint/ratchet.mjs --introduce <rule>`. The script refuses a rule that is already listed. **Never add a file to the list by hand.**
- `node lint/ratchet.mjs --list` prints the number of files breaking each rule with the ratchet off.
- A file that moves keeps its entries. Rewrite the path under the same rule in the change that moves it.
- **An imported category is linted like the rest.** After `scripts/kit-import.mjs`, take these steps:
  1. The script runs `node lint/ratchet.mjs --absorb` itself, before anything else touches the new files. It lists their violations, but only in files git does not track yet and only under the kit paths, so first-party code can never be absorbed.
  2. **Never run `vp check --fix` or `vp lint --fix` on unabsorbed kit files.** Some autofixes change behaviour. `unicorn/no-useless-spread` turns `[...text].length` (code points) into `text.length` (UTF-16 units), and `unicorn/catch-error-name` renames a shorthand `cause` into an unknown `error` option.
  3. Fix the type errors (`bun run check-types`) and correctness findings by hand, run `node lint/ratchet.mjs --prune`, and commit the import with its entries.

## Vendored code

- `lint/anti-slop/` is a byte-for-byte copy (see its `UPSTREAM.md`). Do not edit it, and keep it out of `tsc` (`tsconfig.json` `exclude`).
- The OpenJellyKit layer (`src/{content,engines,lib,shells,strings,ui}`, `src/tools/<category>/<slug>/`) is copied by `scripts/kit-import.mjs`. It is **format-ignored**, so upstream diffs stay readable. It is **linted** under the ratchet above. A fix we make there is ours to keep: re-importing a file overwrites it, so check `git diff` after any re-import.
- `src/components/ui/` holds **only** the shadcn CLI's output (`bunx --bun shadcn@4.24.1 add …`, style `ui-sdk-mira`). It is excluded from `vp check` (both lint in `lint/config.ts` and format in `vite.config.ts`), exactly as edtech excludes its generated `packages/ui` folder. Never hand-edit a file there and never put hand-written components in it; those live in `src/components/<area>/` and `src/lib/`. (`src/ui/` is OpenJellyKit's imported primitives; see THIRD_PARTY_NOTICES.md.) A generated file that needs a real change is re-added from the registry, not patched. The CLI runs with the `@/` aliases in `components.json` (4.24.1 mis-resolves `#/` and writes outside the repo); rewrite any generated `@/ui/…` or `@/lib/…` import to `#/…`.
- Our own rules go in `lint/house/`, with a `RuleTester` case for each rule in `rules.test.ts`.
