# Issues: defects and debt in code that exists

A defect you find and do not fix now becomes a file here, not a comment.

```text
.agents/issues/
  README.md
  open/<ID>-<slug>.md      ID: ISS-<n>
  closed/<ID>-<slug>.md    moved here when fixed, with the fixing change named
```

Each issue: **What** (observed behaviour, `path:line`), **Expected**, **Repro**, **Severity** (`high` breaks a tool or leaks data; `medium` wrong output in an edge case; `low` polish), **Owner rule** it breaks, **Fix idea**.

Open issues: [ISS-2](open/ISS-2-pdf-to-docx-timing-test-flakes.md) pdf-to-docx "linear time" test fails on wall-clock time under full-suite load.

Closed issues: [ISS-1](closed/ISS-1-file-routes-json-missing.md) "try another tool" suggestions now lazy-import a generated route catalogue instead of fetching a file the build never writes.
