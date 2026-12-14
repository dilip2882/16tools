# ISS-2: pdf-to-docx "linear time" test flakes under full-suite load

**What:** `src/tools/pdf/pdf-to-docx/logic.test.ts:479` measures wall-clock time (`performance.now()`) and fails when a join of 100,000 lines takes over 1,500 ms. On 2026-12-14 it failed all three retries in one full `vp test run` (689 files, one worker per file) and passed alone (82/82) and in the run before.

**Expected:** a test of linear time passes on a busy machine and still fails on the old quadratic join.

**Repro:** `NODE_ENV=test vp test run` on a loaded Windows laptop; sometimes.

**Severity:** low (test only; the tool is fine).

**Owner rule:** none; it makes the gate unreliable.

**Fix idea:** compare two sizes instead of an absolute budget (time at n and 4n; linear stays under ~8x, quadratic goes to ~16x), or count work done instead of timing it.

**Fixed:** the test now checks growth (a quarter of the input to all of it stays under 10x; linear is ~4x, the old quadratic join ~16x) instead of a 1.5 s budget. Measured 0.7–1.2 s per shape before and after the sort change, so it was never a regression. The catalogue loader test got a 60 s timeout for the same reason.
