# Testing

## What gets a test

- **Every tool's logic file and every engine function**: unit tests with `vp test` (Vitest), colocated as `*.test.ts`. Import test APIs from `vite-plus/test`.
- Cover the normal case, empty input, the largest realistic input shape, malformed input, and Unicode/emoji where text is involved.
- Binary engines (PDF, image, ZIP) test with **tiny fixtures** (< 50 KB) generated in the test or stored under `src/engines/<name>/fixtures/`.

## What does not

- **No E2E suite.** Do not add Playwright/Cypress tests or config (owner rule, shared with edtech). The coordinator checks UI in a real browser with the preview tools and reports what was checked.
- Browser-only APIs that jsdom/Node lack (canvas encode, WebCodecs, Web Audio) are covered by keeping logic behind an adapter and testing the pure part; the browser part is checked by hand and noted as such.

## Evidence words

Report each check as **PASS** (ran, output shown), **FAIL** (ran, output shown), or **BLOCKED** (could not run; give the exact command). Never claim a check passed without its output.
