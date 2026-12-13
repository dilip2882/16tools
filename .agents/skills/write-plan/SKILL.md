---
name: write-plan
description: Turn a spec into ordered, independently verifiable tasks, each a vertical slice with an exit check. Use when a spec needs breaking into implementable work or a task feels too large to start; not for clarifying a vague ask (`grilling`) or implementing a task (`add-feature`).
---

# Write a plan

It sits between a confirmed goal and [add-feature](../add-feature/SKILL.md) (one pass across the layers).

## When to use / when not

- **Use** for a multi-step feature, a migration, or any spec spanning more than one layer.
- **Skip** for a one-file change whose scope is obvious — the spec or issue already says enough.

## Where the plan lives

Put it with the requirement it implements, not in a new place:

- A feature spec → a checklist in its `.agents/prds/<group>/<ID>-<slug>/README.md`.
- An issue → a checklist on the issue, or a `PLAN.md` beside the code it changes while the run is active.
- A long local run → `PLAN.md` beside the relevant documentation, removed when finished.

Never overwrite a plan that still has unchecked tasks for other work; update it in place or ask.

## The plan is a ledger on disk, not a conversation

A long run outlives one context window. Keep the selected plan and its companions next to the requirement:

| File          | Holds                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------- |
| `PLAN.md`     | the selected plan: the tasks below, in order, with status marks — the only task list              |
| `FINDINGS.md` | facts found while building: the file that owns a shape, command output, a decision and its reason |
| `PROGRESS.md` | the ledger: one line per task or step — done, the evidence, what is next                          |

- **Write as you go.** The edit that lands a change updates `PLAN.md` and appends the `PROGRESS.md` line. A ledger written at the end is a reconstruction.
- **One selected plan.** Alternatives and rejected designs are a sentence in `FINDINGS.md`; they do not become parallel task lists.
- **Append, don't rewrite.** `FINDINGS.md` only grows; a wrong finding is corrected by the next line that supersedes it.
- **Recover in order**: `PLAN.md` → `PROGRESS.md` → `FINDINGS.md`, then re-run the exit check of the last completed task. Green means the ledger is true; red means repair the tree, not the ledger.
- **Delete the companions when the plan closes**, unless the spec wants the findings kept.

## 1. Read before writing

Read the spec, the layer rules ([rules index](../../rules/README.md)) and the feature's current files (the catalogue in `src/catalog/` and the tool or engine folders it touches). Don't write tasks from the spec alone. Turn open questions into an interview with the `grilling` skill rather than guessing.

## 2. Slice vertically

Each task is a **vertical slice**: a narrow but complete path through every layer it needs (engine → tool logic → widget → catalogue entry → prerendered page → test), demoable or verifiable on its own — not "all the schema, then all the API". The layers are `src/engines/`, `src/tools/<slug>/`, `src/catalog/` and `src/routes/`; one slice touches the ones it needs, in that order.

Order by dependency: foundations first, high-risk tasks early. A wide mechanical rename is the exception: sequence it expand → migrate callers → contract, keeping the tree green between batches ([refactor](../refactor/SKILL.md)).

## 3. Write each task

```markdown
## Task N: <short title>

**Delivers:** <the end-to-end behaviour this makes work>
**Files:** <the files it will touch>
**Depends on:** <task numbers, or none>

- [ ] Write the failing test for <behaviour>
- [ ] Run it; expect <the named failure>
- [ ] Implement the smallest code to pass
- [ ] Run the test; expect pass
- [ ] Exit check: <the one command that proves this task, and its expected result>
```

**Each step is one action with a checkable result.** "Wire it up" is not a step; "the route rejects an anonymous caller with `UNAUTHORIZED`" is. The **exit check** is the task's own gate — the named test file, `bun run build`, or `bun run check` — not the whole suite.

## 4. Checkpoint

After every two or three tasks, add a checkpoint: `bun run check`, `bun run test`, `bun run build`, and the acceptance criteria the spec named. A checkpoint is where a phase stops for a person to look before the next phase starts.

## 5. Self-review

Read the plan against the spec, with fresh eyes:

- Every requirement points at a task; list any gap.
- Every task has a named exit check, and its dependencies are already done.
- Names, paths and types match across tasks — a function renamed in Task 3 is the same in Task 7.
- Each task fits one focused session; an "and" in the title is two tasks.
- `PLAN.md`, `PROGRESS.md` and `FINDINGS.md` agree with the tree: the last task marked done has its exit check green.
- The plan is shorter than the code it describes. If it became a transcript, cut it back to the decisions a reader couldn't make alone.

Fix gaps inline; don't re-review.

## Red flags

- Starting to implement before the plan names the tasks and their order.
- Horizontal slices ("build the whole schema first").
- A task with no exit check, or an exit check of "run the whole suite".
- No checkpoint until the end.
- Progress that lives only in the conversation, or a `PLAN.md` updated only when the run is over.
- A plan that restates the code line by line instead of deciding what the tests and signatures leave open.

## Verification

- [ ] Every task is a vertical slice with files, dependencies and an exit check.
- [ ] Order satisfies dependencies; wide refactors use expand → migrate → contract.
- [ ] A checkpoint after every two or three tasks names the real commands.
- [ ] Every spec requirement maps to a task, or is listed as a gap.
- [ ] `PLAN.md`, `PROGRESS.md` and `FINDINGS.md` are current, and the last done task's exit check is green.
- [ ] The plan lives with its spec or issue, and no unfinished plan was overwritten.
