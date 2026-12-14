# Models and the delegation workflow

The main session is the **coordinator**: it fixes requirements, writes briefs, integrates, verifies and reports. Research, planning, review and implementation are delegated to **cheap or free models** through T3 Code's `delegate_task`, several in parallel. Same workflow as the owner's edtech repo.

## Owner rule (2026-12-13)

- Delegates use **DeepSeek Flash or a free model only**. Never Claude subagents (the native `Agent` tool), never paid "pro" models (DeepSeek V4 Pro, Codex, Claude), even for research or audits.
- Run `orchestrator_capabilities` with search `free` and `deepseek` first: model ids change.
- If a model hits a usage limit, move its task to another free model and keep the others running.

## Roster (verified 2026-12-13)

| Use                        | Provider     | Model id                                        | Options                                    |
| -------------------------- | ------------ | ----------------------------------------------- | ------------------------------------------ |
| Default builder / research | Command Code | `deepseek/deepseek-v4.1-flash`                  | `effort: high`, `_t3/session-mode: bypass` |
| Research, review           | OpenCode     | `opencode/deepseek-v4.1-flash-free`             | `variant: high`                            |
| Research, review           | OpenCode     | `opencode/muse-ember-1.1-free`                  | `variant: high`                            |
| Research, small builds     | Command Code | `reflection/beam-contributor:free`              | `effort: high`, `_t3/session-mode: bypass` |
| Overflow                   | Command Code | `stealth/glyph-cluster:free`, other `:free` ids | `effort: high`                             |
| Builder (dated snapshot)   | OpenCode Go  | `opencode-go/deepseek-v4.1-flash` ("1214")      | `variant: high`; Go plan limits apply      |

- The `opencode/*-free` models share one workspace free limit; spread work across providers.
- Command Code ids **without** `:free` (except `deepseek/deepseek-v4.1-flash`) draw on a paid limit: do not use them.
- **Never a Fast variant (owner, 2026-12-14):** not `deepseek-v4.1-flash-fast`, `-ultrafast` or `deepseek-v4-flash-fast`. Plain DeepSeek V4.1 Flash only.
- Command Code labels `deepseek/deepseek-v4.1-flash` "(latest)": an alias with no dated snapshot in its catalog. OpenCode Go names the 1214 snapshot. Use OpenCode Go when the snapshot must be pinned.

## Roles

`.agents/agents/*.md` is the source of each role. A role's frontmatter says what it may do:

```yaml
tools: Read, Grep, Glob # read-only roles: no Bash, Edit or Write
access: read-only
```

Only [`tool-implementer`](tool-implementer.md) writes, and only its assigned files. Model and effort are not in role files; they are chosen per `delegate_task` call from the roster above.

| Role                                                        | Typical model                            | Scope                                     |
| ----------------------------------------------------------- | ---------------------------------------- | ----------------------------------------- |
| Coordinator (main session)                                  | the session's model                      | Requirements, briefs, integration, verify |
| [`researcher`](researcher.md)                               | any roster model, several in parallel    | One question → one cited report file      |
| [`repo-explorer`](repo-explorer.md)                         | `:free` / `-free`                        | Paths, symbols, call chains               |
| [`tool-planner`](tool-planner.md)                           | DeepSeek Flash, high                     | PRD → ordered slices with exit checks     |
| [`tool-implementer`](tool-implementer.md)                   | DeepSeek Flash, high                     | Assigned files only                       |
| [`change-reviewer`](change-reviewer.md)                     | a _different_ model than the implementer | Fresh review of the diff                  |
| [`security-privacy-reviewer`](security-privacy-reviewer.md) | DeepSeek Flash, high                     | Network, sandboxing, crypto, storage      |
| [`dependency-reviewer`](dependency-reviewer.md)             | `-free`                                  | Licence, size, 25 MiB, pinning            |
| [`frontend-reviewer`](frontend-reviewer.md)                 | `-free`                                  | Routes, static rules, UI, a11y, SEO       |

## Allocation

1. The coordinator fixes the requirement, the acceptance criteria and the rules in play. A small fix stays with one agent (or the coordinator).
2. Research questions fan out: one delegate per independent question, each writing **one file**.
3. Implementers get exact files, the expected interface, the checks, and stop conditions. **One writer per file**; parallel writers only on disjoint folders (one tool or one engine each). The coordinator owns shared registrations: `src/catalog/tools.ts`, `vite.config.ts`, `package.json`, `public/_headers`, `.agents/NOW.md`, rule files.
4. Only one delegate at a time runs `bun run dev` (Vite's dep cache in `node_modules/.vite` is shared and parallel dev servers corrupt it).
5. Review with a different model than the one that built it: `change-reviewer` plus the domain reviewer. Verify every finding (`path:line` + output) before acting; cheap reviewers report non-problems.
6. The coordinator runs the [validation gate](../rules/development.md#validation-gate) itself and reports the evidence.

## Every brief includes

The [delegate skill](../skills/delegate/SKILL.md) has the copyable template. In short: role file to read, requirement, allowed files, rules, references (read-only), checks, stop conditions, and these constraints: no git commands that change state (`checkout/restore/stash/reset/clean/commit/branch`), no installs, no deploys, no further agents, scratch output under `tmp/` deleted before finishing.

## Verification

- [ ] Every reviewer role lists no `Bash`, `Edit` or `Write` in `tools`.
- [ ] Every brief names exact files, checks and stop conditions.
- [ ] No branch, commit, install or deploy came out of a delegated run.
- [ ] The coordinator's own gate output is the evidence in the final report.
