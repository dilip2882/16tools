---
name: writing-agent-docs
description: How to write the documents agents read here — skills, rules, agent roles and AGENTS.md entries — including triggers, progressive disclosure and link checks. Use when creating or editing one; not for the public page copy of a tool.
---

# Writing agent docs

Adapted from writing-for-agents and skill-creator practice, for this repository's doc system.

## Where each kind of content lives

| Content                               | Home                                | Shape                                     |
| ------------------------------------- | ----------------------------------- | ----------------------------------------- |
| An invariant that must always hold    | `.agents/rules/<layer>.md`          | Rule + why + Bad/Good example             |
| How to do a task, step by step        | `.agents/skills/<task>/SKILL.md`    | Ordered steps + copy-paste templates      |
| When to reach for a task + must-knows | `.agents/skills/<name>/SKILL.md`    | A short router: description, order, links |
| Where to start for a kind of task     | `AGENTS.md` task table              | One row                                   |
| A role another agent should play      | `.agents/agents/<role>.md`          | Read-only checklist + output contract     |
| Why a decision was made               | `.agents/notes/` or the owning rule | Problem, decision, alternatives           |

Precedence: rules beat skills. Edit the canonical doc, not its router. A skill that duplicates a rule will drift.

## The description is a trigger

A skill's `description` sits in every session, so it costs tokens on every turn.

- Put the leading word first ("Diagnosis loop for…", "TypeScript rules for…").
- List each **distinct** situation that should trigger it, once. Synonyms for the same case are one case.
- Name the near-miss another skill owns, so the boundary is explicit.
- Leave out what the body already says; never summarise the workflow in the description.
- Use `disable-model-invocation: true` for a skill that should run only when named.

Check it against real phrasing: the five prompts that should pick it, and the five that should not. If a prompt lands on the wrong skill, fix the description, not the prompt.

## Guard the context budget

Everything always-on is paid for every turn. `AGENTS.md` is a map, target ≤160 lines; skill descriptions load every turn; bodies, rules and `references/` load only when pointed at.

- Put a fact where it loads only when needed.
- Protect the decisions until the end: the goal, the binding constraint, the failing check. Cut restated code, duplicated tables and anything the linked original already says.
- Compress before dropping, and order for recency.
- Route bulk reading (research, a wide audit) to a subagent and keep its summary.

## Encode the lesson in structure

When the same correction recurs, move it down this ladder and stop at the first rung that holds: **a type** (the compiler rejects the shape) → **a lint rule** (its error names the fix) → **a test** (a boundary scan) → **a doc** (a rule or skill, only when no check can carry it).

A new check is only real once you have **reproduced a past mistake and watched it fail**, then pass.

## Write the procedure, not the workaround

A skill teaches the durable procedure, not a patch for one model's quirk. The test: a step that cannot be justified without naming a model, a version or one runtime's private tool is a workaround — it belongs in an issue or a rule, never in a skill. State the outcome and the constraint, then let the model choose the moves.

## Match the form to the failure

| Failure                     | Form                                     | Example                                                                |
| --------------------------- | ---------------------------------------- | ---------------------------------------------------------------------- |
| Skips a discipline step     | Prohibition + a rationalization table    | "Never claim done without the output"; name the excuse that tempts you |
| Produces the wrong shape    | A positive recipe with a named output    | "End the report with a claim / command / result table"                 |
| Omits a required element    | A structural slot, not a sentence        | A required frontmatter key, a named section heading                    |
| Behaves differently by case | A conditional on an observable predicate | "When the change adds a tool, also add its catalogue entry"            |

An exemption clause ("unless it is trivial") does not scope — the model decides it is trivial. Give it an observable predicate instead.

## Steps end on a checkable criterion

Every step ends on something the agent can verify and that demands real work: "every registration line from §1 is present" beats "wire it up". Vague endings invite stopping early.

## Keep one source of truth

- Each fact lives in one place; other docs link to it.
- `package.json` scripts, config files and `--help` are sources of truth too. Don't restate them unless the restatement adds the _why_.
- Prefer a positive instruction: "use the generated options" works better than "don't use fetch, don't use axios, don't…".
- Cut no-ops: instructions the model follows by default anyway.

## Size and disclosure

- Keep `SKILL.md` to what most runs need — under ~150 lines.
- Move a long catalogue or edge-case list to a sibling file, linked with a "when to read" pointer. One level deep, never a chain.
- Frontmatter uses `name` (equal to the folder), `description`, and optionally `disable-model-invocation`. Nothing else is portable here.
- `AGENTS.md` is a map: a task table and links, not a manual.

## Before you finish

- Every link and path you wrote exists — check it; no test does.
- A new skill appears in `.agents/skills/README.md` and, if it is a task entry point, in the `AGENTS.md` task table.
- A new rule appears in `.agents/rules/README.md`.
- A new agent appears in `.agents/agents/README.md`.
- `vp fmt` the files you touched; a Markdown-only change runs no code check.

## Red flags

- A description that restates the body, or names no situation that should trigger it.
- Two skills claiming the same prompt.
- The same fact in `AGENTS.md`, a rule and a skill.
- A new lint rule or test never seen to fail on a real mistake.
- "Be careful about X" as the remedy for something a type or a test could catch.
