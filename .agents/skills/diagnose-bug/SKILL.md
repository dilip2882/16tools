---
name: diagnose-bug
description: Diagnosis loop for bugs, flaky tests and performance regressions, ending in a regression test. Use when something is broken, throwing, failing, slow or works on your machine; not for reviewing the fix (`code-review`) or a missing feature (`add-feature`).
---

# Diagnose a bug

Every phase has a gate; skip one only with a stated reason. Violating the letter of this process is violating its spirit.

## 0. Redact before you show

Before you paste, commit or turn into a fixture **any** captured artifact — a request or response body, a log line, an error report, a screenshot — strip the secrets in it: `Authorization` and cookie headers, API keys, bearer and session tokens, `.env` values, provider credentials, and personal data. Prefer the repo's own logger fields over hand-masking; if you mask by hand, say what you removed.

## 1. Build a red loop first

Get **one command** that goes **red** on this exact symptom, is deterministic and runs in seconds. Run it once and show its output. No theory before the loop exists.

In order of preference here:

1. A failing test at the seam that reaches the bug:
   - route: `app.request(new Request("http://localhost/api/v1/…", { … }))` against the mounted app;
   - service: the exported function with the repository stubbed at its module boundary;
   - repository: a test against real Postgres (add the harness with the first one);
   - helper: a unit test next to the source.
2. An HTTP script against the dev API: `curl` with a session cookie.
3. A captured payload replayed through the code path.
4. A bisection: `git bisect run <the red command>`.

**Flaky?** Raise the reproduction rate instead of hoping for a clean repro: loop the test (`for i in $(seq 50); do vp test <file> || break; done`), run the suite in parallel, or stress the timing. Check shared state first: a dev server against the same database, ports, the test database.

**Done when:** one command fails on the user's symptom, on demand, and you have shown its output.

## 2. Reproduce and minimise

Confirm the loop shows **the user's** symptom, not a neighbouring failure. Then cut inputs, callers and data one at a time until every remaining piece is load-bearing.

**Trace upward to the original trigger.** When the failure surfaces deep in a call chain, do not fix it there. Walk back — caller by caller, layer by layer — until you reach the first place the bad value or state was created, and put the fix (and usually the test) at that origin. A guard at the symptom hides the next occurrence.

**Done when:** the minimal repro is under your control, and you can name where the bad state enters.

## 3. Hypothesise (3–5, ranked)

Each one falsifiable: "If X is the cause, changing Y makes it disappear." Share the list before testing when the user is around; they often know which one it is.

**Done when:** every hypothesis names the observation that would disprove it.

## 4. Instrument

One variable at a time. Prefer a debugger or a targeted assertion to log spam. Tag temporary logs `[DEBUG-<4 chars>]` so one grep removes them. For performance, measure a baseline first (timing, `EXPLAIN ANALYZE`, the React profiler), then change.

**Done when:** one hypothesis is confirmed by evidence, or the list is down to the failing one.

A performance regression is the same loop with a measured baseline instead of a red test: measure the route render, the request waterfall or the query plan, keep the change only if the number moves.

## 5. Fix with a regression test

- Turn the minimised repro into a test **before** the fix, at a seam that exercises the real bug pattern. Watch it fail for the right reason, fix it, then watch it pass.
- If no honest seam exists, say so: that is an architecture finding — open an issue rather than writing a test that tests a mock.
- Prefer no new test over a bad one: mostly mocks, pinned to internals, timing-dependent, or needing heavy infrastructure for a small fix.

**Done when:** the test failed before the change and passes after it, for the intended reason.

## 6. Clean up and report

- The original red loop is green; `[DEBUG-` greps empty; throwaway scripts deleted.
- `bun run check` and the touched tests pass.
- The commit message states the root cause (the hypothesis that held), the failing-before test and the passing-after run. If failing-before could not be shown, say why.

**Done when:** nothing from the investigation is left in the tree except the fix and its test.

## Signals you are doing it wrong

- You have a fix before you have a red loop.
- You changed more than one thing between runs.
- You are explaining why it "should" work instead of reading the output.
- The repro stopped reproducing and you stopped checking whether it still does.
- The symptom moved and you counted that as progress.
- You are several hypotheses deep with evidence for none.
- The person restates the symptom, or says "that's not what I asked" — go back to §1.

## Red flags

- Theory, or a fix, before a command that goes red.
- A "fix" at the line where the error surfaced, with no origin found.
- A regression test that passed on its first run.
- Untagged debug logs left in, or throwaway scripts left behind.
- Secrets in a pasted artifact, a commit or a test fixture.
- A flaky bug declared fixed after one green run.

## Verification

- [ ] One command reproduced the user's symptom and now passes.
- [ ] The repro is minimised: every remaining input and step is load-bearing.
- [ ] The root cause is named at its origin, not where it surfaced.
- [ ] A test failed before the fix, for the intended reason, and passes now.
- [ ] `[DEBUG-` greps empty; scripts deleted; `bun run check` passes.
- [ ] Nothing pasted or committed carries a secret.
