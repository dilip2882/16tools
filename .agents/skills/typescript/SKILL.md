---
name: typescript
description: TypeScript rules for this repo — parse at boundaries, derive types from schemas and generated code, discriminated unions with exhaustiveness, and no assertions. Use when writing or reviewing any .ts or .tsx file, designing a signature, parsing external data or replacing an `as`; not for a database schema (`database`).
---

# TypeScript

The repo-wide rule is [coding-standards](../../rules/coding-standards.md); this is the fast checklist. Types come from their source, not from a second hand-written copy.

## Parse at the boundary, trust inside

- Data that crosses in is `unknown` until parsed: request input, env, cookies, provider responses, `JSON.parse`, `localStorage`, `postMessage`.
- Parse **once**, where it enters, into a named type, using the owner's schema:
  - HTTP input: the route's `createRoute` schema (`c.req.valid(...)`).
  - Env: the generated `ENV` from the package's `.env.schema`.
  - Provider data: the module's `safeParse` at that seam.
- Inside the system, do not re-check what the boundary proved: no `?.` chains on a value the type says exists. A `Record<string, unknown>` stops at the parse.
- A component receives the generated response type (`GetMeResponse`) or `Awaited<ReturnType<typeof getMe>>`; never a hand-written copy ([zero-duplication](../../rules/zero-duplication.md)).

## Derive types; don't restate them

Reach for `z.infer`, `typeof`, `ReturnType`, `Awaited`, `Parameters`, `Pick` and `Omit` before writing a new interface:

- `type Item = z.infer<typeof itemSchema>`, not a parallel `interface Item`.
- `type Me = GetMeResponse` from `@/shared/api/generated`, not a new response shape.
- A row is `typeof table.$inferSelect`; an insert input is `Pick<typeof table.$inferInsert, …>`.
- A repository's return type is its inferred return; annotate only an outcome union, a built domain shape or a primitive.

## Make illegal states unrepresentable

- Model variants as **discriminated unions** with a literal tag (`{ ok: true; data } | { ok: false; reason }`), not bags of optional fields.
- End every `switch` on a union with an exhaustiveness check (`typescript/switch-exhaustiveness-check` is on).
- Narrow in this order: discriminant `switch` → `in` → `typeof` / `instanceof` → a type guard. An `as` is not on the list.
- A type guard (`isX`, `hasX`) must really check what its name claims; a lying guard is worse than a cast.
- Two ids of the same primitive that must never mix get object arguments (`{ userId, itemId }`). Brand only after a real mix-up.
- Model so the illegal value cannot be constructed (`[T, ...T[]]`, a start plus a duration). Strengthen a type when it removes a `!` or a "should never happen" throw, not before.

## Assertions

- `unnamed/no-type-assertion` bans `as T` and `<T>x` outside tests; `as const` and `satisfies` stay.
- When a library's declared type genuinely disagrees with its runtime value, parse that one value with a narrow Zod schema at the seam and add the one-line reason the safety-comment rule asks for. The ratchet records the file until the library is fixed.
- `satisfies` for config and lookup maps (`as const satisfies Record<…>`): it checks the value without widening it.
- `unknown` over `any`, always. `typescript/no-explicit-any` and `no-restricted-types` enforce it.

## Signatures

- More than two parameters, or two of the same type → one object parameter.
- Let inference work; declare a return type at a seam (a repository's outcome union, a public helper whose shape is its contract).
- Accept dependencies and return results instead of reaching for globals or mutating inputs. A pure function tests without the framework.
- Prefer an optional field when omitting is legitimate; write `T | undefined` when the caller must pass a value.

## Async and errors

- Every promise is awaited, returned or explicitly `void`ed with a `.catch` (`no-floating-promises` is on).
- Throw `AppError` with a code from `ERROR_CODE_STATUS`; never a string or a bare `Error` for an expected failure.
- `catch (error)` is `unknown`; narrow before reading it.
- No `console` in app or package source; enrich the `evlog` event instead.

## Red flags

- `as`, `as unknown as` or `any` used to silence the compiler instead of parsing or narrowing.
- A re-check (`?.`, `|| fallback`) of a value the type already proved exists.
- A hand-written interface where `z.infer`, `typeof`, `ReturnType` or the generated client would derive it.
- A `switch` on a union with no exhaustive arm.
- A type guard whose body does not check what its name claims.
- An unawaited promise, or a `console.*`, left in shipped code.

## Before you finish

`bun run check` must be clean, with no new `@ts-expect-error`, assertion, `any` or lint-disable. If one is truly needed, name the reason on the same line and expect the reviewer to ask why.
