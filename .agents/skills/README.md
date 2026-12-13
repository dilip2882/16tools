# Skills index

Every skill in `.agents/skills/`, and how to pick one. `bun install` links each folder into `.claude/skills/` (`.agents/scripts/link-skills.mjs`).

## How to use skills

1. **Pick by task.** The `AGENTS.md` task table maps a task to the skill. When two apply, load the narrower one first (`add-engine` before `add-tool`; `diagnose-bug` before `write-plan`).
2. **Precedence:** `.agents/rules/` beat skills. Fix the stale one in the same change.
3. **Always on for code changes:** `typescript` and the [validation gate](../rules/development.md#validation-gate).

## Repo-owned skills

| Skill                                             | What it does                                                            |
| ------------------------------------------------- | ----------------------------------------------------------------------- |
| [add-tool](add-tool/SKILL.md)                     | One tool end to end: catalogue → logic + tests → widget → live          |
| [add-engine](add-engine/SKILL.md)                 | A shared engine: libraries, API, worker, tests, first tool              |
| [delegate](delegate/SKILL.md)                     | Brief free models through `delegate_task`, run them in parallel, verify |
| [write-plan](write-plan/SKILL.md)                 | Ordered vertical slices, each with an exit check                        |
| [research](research/SKILL.md)                     | Primary sources and one dated, cited note                               |
| [diagnose-bug](diagnose-bug/SKILL.md)             | A red loop, minimisation, origin, regression test                       |
| [code-review](code-review/SKILL.md)               | Two-axis review with severities                                         |
| [typescript](typescript/SKILL.md)                 | Parse at boundaries, derive types, unions, no assertions                |
| [writing-agent-docs](writing-agent-docs/SKILL.md) | How to write a skill, rule, agent role or AGENTS entry                  |

## Vendored skills

Pinned in [`skills-lock.json`](../../skills-lock.json). **Never edit one**; adapt it in a repo-owned rule or skill instead.

| Skill                                                               | What it covers                                                     |
| ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [ui-sdk](ui-sdk/SKILL.md)                                           | UI SDK components, building missing ones, agent-ready UIs, testing |
| [shadcn](shadcn/SKILL.md)                                           | The shadcn CLI, composition, forms, styling                        |
| [vercel-react-best-practices](vercel-react-best-practices/SKILL.md) | React 19 render, hydration and bundle guidance                     |
| [vercel-composition-patterns](vercel-composition-patterns/SKILL.md) | Compound components, explicit variants                             |
| [web-design-guidelines](web-design-guidelines/SKILL.md)             | A11y, focus, forms review                                          |
