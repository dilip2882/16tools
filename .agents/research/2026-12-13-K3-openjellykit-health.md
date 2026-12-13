# OpenJellyKit health report

## Summary

OpenJellyKit (MIT, 845 browser tools) installs cleanly on Node 26.13.1 + pnpm 11.0.0 and **typechecks and builds successfully** (886 static pages, 6,649 output files, 312.86 MiB total, no file over 25 MiB). However its code is **not healthy by the repo's own gate**: `pnpm lint` fails because Prettier reports 6,120 files with formatting issues, and `pnpm test` fails with 47 test files / 386 tests failing (19,469 passing). `pnpm weight` passes (all 870 pages within budget). Net: builds and ships, but fails its own lint+test gate.

## Commands

| Command                          | Exit | Duration | Output tail                                                                                                                                                                                                 |
| -------------------------------- | ---- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --version`                 | 0    | —        | 11.0.0 (corepack resolved pnpm@11.0.0 from packageManager despite global 12.29.0)                                                                                                                           |
| `node --version`                 | 0    | —        | v26.13.1 (engines requires >=24)                                                                                                                                                                            |
| `pnpm install --frozen-lockfile` | 0    | 75.3s    | "Done in 1m 14.1s using pnpm v11.0.0"; 689 packages (+689 added)                                                                                                                                            |
| `pnpm typecheck`                 | 0    | 95.6s    | `tsc --noEmit` clean (no output)                                                                                                                                                                            |
| `pnpm lint`                      | 2    | ~9 min   | eslint step passed (no errors); Prettier: "Code style issues found in 6120 files. Run Prettier with --write to fix." + "ELIFECYCLE Command failed with exit code 2."                                        |
| `pnpm test`                      | 1    | 135.6s   | "Test Files 47 failed \| 883 passed (930)"; "Tests 386 failed \| 19469 passed (19855)"; first failure: `src/tools/media/mic-camera-test/host.test.ts` — `TypeError: act is not a function` at mount line 38 |
| `pnpm build`                     | 0    | <10 min  | "Generating static pages using 15 workers (0/886)" … "site-health: 870 pages checked, every rule passes." "BUILD_OK"                                                                                        |
| `pnpm weight`                    | 0    | —        | "weight: all 870 pages are within budget."                                                                                                                                                                  |

## Findings

- **Install**: clean, frozen lockfile, 689 deps, no build-approval prompts needed, ~75s.
- **Typecheck**: passes (0 errors) on TS 6.0.3.
- **Lint**: fails solely on Prettier formatting across 6,120 files; eslint itself reported no errors. This is a massive formatting drift, not a logic issue.
- **Tests**: 19,855 total tests; 19,469 pass, 386 fail across 47 files. First reported failure is a React Testing Library API mismatch (`act is not a function`) in `mic-camera-test/host.test.ts`, suggesting a React 19 / testing-library version skew rather than tool logic.
- **Build**: succeeds; 886 static pages generated; 845 tool pages + 25 others; output `out/` has 6,649 files, 312.86 MiB total. Largest file 3.72 MiB (tesseract-core wasm). **No file exceeds 25 MiB** and file count (6,649) is well under Cloudflare's 20,000-file limit.
- **Page weight**: all 870 pages within budget; shared bundle 146.3 KB (budget 148.0 KB); heaviest tool own code 43.5 KB.
- **Catalog**: 845 tools (business 64, calc 89, code 83, data 64, design 57, files 33, image 118, media 80, pdf 91, security 43, social 48, text 75), 201 presets.

## Verdict

**Codebase builds and typechecks and ships within Cloudflare limits, but it does not pass its own quality gate**: lint fails on 6,120 Prettier formatting violations and tests fail 386/19,855 (React testing-library `act` mismatch). Not "healthy" as-is; needs a `prettier --write` pass and a React 19 test-harness fix before it can be considered green. License MIT confirmed.
