# Testing

## What gets a test

- **Every tool's logic file and every engine function**: unit tests with `vp test` (Vitest), colocated as `*.test.ts`. Import test APIs from `vite-plus/test`.
- Cover the normal case, empty input, the largest realistic input shape, malformed input, and Unicode/emoji where text is involved.
- Binary engines (PDF, image, ZIP) test with **tiny fixtures** (< 50 KB) generated in the test or stored under `src/engines/<name>/fixtures/`.

- **Every tool mounts.** `src/components/tool/tools.smoke.test.tsx` renders each catalogue host in jsdom and fails on a thrown error or an empty render. `src/catalog/kit.test.ts` keeps `kit.json` in step with the `meta.ts` files (`UPDATE_CATALOG=1 vp test run src/catalog` regenerates it).
- **A load-sensitive test sets its own timeout**, sized to its measured cost, as a named constant.
  - The global default is 15 s: the imported OpenJellyKit suite is written against that value, which is in its own `vitest.config.ts`. Do not raise it further.
  - Tests run on the `forks` pool, as upstream runs them: tests that change `process.env.TZ` only work in a forked process. `execArgv: ["--stack-size=3900"]` gives deep-nesting tests the stack a browser has.
  - `src/lib/growth.ts` times processor time per thread, and wall-clock time on Windows, because processor time there ticks in 15.6 ms. A wall-clock assertion guards against a complexity regression (quadratic, freezing), not a speed: give it several times the measured cost.
- **A new check must fail on a deliberately bad example before it is trusted.** Lint rules get a `RuleTester` case; a source scan gets a fixture that breaks it.
- **Arrange, act, assert.** Each test makes its own data. Test behaviour, not implementation. In component tests, query by role and accessible name, not `data-testid`.
- **Don't weaken or delete a test to get green.** Change the expectation in the change that changes the behaviour.

## What does not

- **No E2E suite.** Do not add Playwright/Cypress tests or config (owner rule, shared with edtech). The coordinator checks UI in a real browser with the preview tools and reports what was checked.
- Browser-only APIs that jsdom/Node lack (canvas encode, WebCodecs, Web Audio) are covered by keeping logic behind an adapter and testing the pure part; the browser part is checked by hand and noted as such.

## Evidence words

Report each check as **PASS** (ran against the final edits, output shown), **FAIL** (ran, failing lines quoted), **BLOCKED** (could not run; give the exact command and what would unblock it) or **NOT REQUIRED** (say why, e.g. a Markdown-only change). A previous run, static reading or "it should pass" is not evidence.
