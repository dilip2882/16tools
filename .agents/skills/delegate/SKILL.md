---
name: delegate
description: Brief and run delegated work (research, planning, implementation, review) on free / DeepSeek-Flash models through T3 Code delegate_task, several in parallel, and verify what comes back. Use whenever the coordinator hands work to another agent.
---

# Delegate to free models

Owner rule: delegates use DeepSeek Flash or free models only, never Claude subagents or paid models. Roster and allocation: [MODEL-WORKFLOW](../../agents/MODEL-WORKFLOW.md).

## Steps

1. `orchestrator_capabilities` with search `free` and `deepseek`; pick from the roster; spread parallel tasks across providers (the `opencode/*-free` models share one limit).
2. One question or one slice per delegate. Parallel implementers only on disjoint folders. The coordinator keeps `src/catalog/tools.ts`, `package.json`, `vite.config.ts`, `public/_headers`, `.agents/NOW.md` and rule files.
3. `delegate_task` with `role` (`research`, `implementation`, `review`), the model, and the brief below. For Command Code models set `_t3/session-mode: bypass` and `effort: high`; for OpenCode set `variant: high`.
4. Do not poll; completion wakes the coordinator. On a usage-limit failure, resend the same brief to another roster model.
5. Verify: open the report or diff yourself, spot-check claims (`npm view`, `path:line`), run the [gate](../../rules/development.md#validation-gate). Cheap reviewers report non-problems; act only on verified findings.

## Brief template

```text
Read <.agents/agents/ROLE.md> and AGENTS.md, then do this task.
Requirement: <behaviour and acceptance criteria>
Allowed files: <exact paths>                 (research: "only the report file <path>")
Rules: <.agents/rules/... that apply>
References (read-only, never copy code): <.internal/reference/... paths, research files>
Checks: <commands and the evidence to return>
Stop conditions: report and stop if you need a file outside your list, a dependency, a catalogue/vite/_headers change, or an unresolved contract.
Constraints: no git checkout/restore/stash/reset/clean/commit/branch; no installs; no deploys; no further agents; scratch output under tmp/ and delete it; do not run `bun run dev` unless told you are the only one.
Return: changed files (or report path), behaviour, commands with output tails, risks, unmet criteria.
```

Research briefs also say: verify with `npm view` / primary docs, flag GPL-family licences and files > 25 MiB, cite sources.
