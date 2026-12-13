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

## Also enforced

- **UI text:** no literal text in JSX in routes, components or tools (`react/jsx-no-literals`). Text comes from `m.*()` ([i18n](i18n.md)).
- **Links:** no router `Link`, `useNavigate` or `redirect` in UI code. Use `#/i18n/link`.
- **Imports:** no `../` imports. Use `#/…`.
- **Components:** none created during render. Example: the tool widgets are created once in `src/tools/widget.tsx`.

## Vendored code

- `lint/anti-slop/` is a byte-for-byte copy (see its `UPSTREAM.md`). Do not edit it, and keep it out of `tsc` (`tsconfig.json` `exclude`).
- `src/components/ui/` holds **only** the shadcn CLI's output (`bunx --bun shadcn@4.24.1 add …`, style `ui-sdk-mira`). It is excluded from `vp check` (both lint in `lint/config.ts` and format in `vite.config.ts`), exactly as edtech excludes its generated `packages/ui` folder. Never hand-edit a file there and never put hand-written components in it; those live in `src/components/<area>/` and `src/lib/`. (`src/ui/` is OpenJellyKit's imported primitives; see THIRD_PARTY_NOTICES.md.) A generated file that needs a real change is re-added from the registry, not patched. The CLI runs with the `@/` aliases in `components.json` (4.24.1 mis-resolves `#/` and writes outside the repo); rewrite any generated `@/ui/…` or `@/lib/…` import to `#/…`.
- Our own rules go in `lint/house/`, with a `RuleTester` case for each rule in `rules.test.ts`.
