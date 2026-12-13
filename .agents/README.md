# Agent System (`.agents/`)

The conventions and runbooks that let an AI, or a new contributor, work in this repository without re-deriving the rules. Entry point: the "Where to find things" table in [AGENTS.md](../AGENTS.md). Modelled on the owner's edtech repository, cut down for a single-package static site.

| Path                              | What it is                                                                              |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| [`rules/`](rules/README.md)       | Mandatory contracts, one file per topic. Rules win over skills.                         |
| [`skills/`](skills/README.md)     | Reusable task playbooks, one folder per skill with a `SKILL.md`.                        |
| [`agents/`](agents/README.md)     | Read-only reviewer roles, the planner, the implementer, and the free-model workflow.    |
| [`prds/`](prds/README.md)         | One spec per engine or tool group before it is built, plus the tracker.                 |
| [`issues/`](issues/README.md)     | Defects and debt in code that exists.                                                   |
| [`notes/`](notes/README.md)       | Decisions and their trade-offs.                                                         |
| [`research/`](research/README.md) | Dated, cited evidence (the tool-feasibility study lives here).                          |
| [`NOW.md`](NOW.md)                | What is in progress, what comes next, and the handoff from the last session.            |
| `scripts/`                        | `link-skills.mjs`: links `.agents/skills/*` into `.claude/skills/` (runs on `prepare`). |

## Where things go

| You have…                             | It goes in                                               |
| ------------------------------------- | -------------------------------------------------------- |
| An invariant every change must follow | `rules/<topic>.md`                                       |
| A repeatable procedure for an agent   | `skills/<name>/SKILL.md`                                 |
| A role another agent should play      | `agents/<role>.md`                                       |
| An engine or tool group to build      | `prds/<area>/<ID>-<slug>/README.md` + tracker row        |
| A decision and what it gave up        | `notes/<yyyy-mm-dd>-<topic>.md`                          |
| A bug or debt you are not fixing now  | `issues/open/<ID>-<slug>.md`                             |
| Evidence for a claim outside the repo | `research/<yyyy-mm-dd>-<topic>.md`                       |
| A new tool                            | an entry in `src/catalog/tools.ts` + `src/tools/<slug>/` |

## Precedence

An enforced check (test, lint, type, build) beats a rule file, which beats a skill, which beats this README. `AGENTS.md` carries the product decisions. When two disagree, fix the loser in the same change.

## Rules of the house

- **Only what exists.** Mark anything planned as "(planned)".
- **One name.** A rename deletes the old name and migrates its callers in the same change.
- **A defect you find and do not fix becomes an issue.**
- **Never branch, worktree or commit unless the user asked for that action in this request.**
- **Skills are linked, not copied.** `.agents/skills` is the only copy; `bun install` (or `bun run skills:link`) links it into `.claude/skills`. Vendored skills (`ui-sdk`, `shadcn`, `vercel-*`, `web-design-guidelines`) are pinned in [`skills-lock.json`](../skills-lock.json): never edit them.
