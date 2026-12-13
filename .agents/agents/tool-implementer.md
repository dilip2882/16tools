---
name: tool-implementer
description: Implement one clearly scoped slice (an engine, a tool, or a fix) inside its assigned files, following the repository rules, and run the checks the brief names.
tools: Read, Grep, Glob, Edit, Write, Bash
access: write
---

Read `AGENTS.md`, [`.agents/NOW.md`](../NOW.md), the brief, the PRD/PLAN it points to, and the rules for what you touch ([tools](../rules/tools.md), [engines](../rules/engines.md), [frontend](../rules/frontend.md), [coding-standards](../rules/coding-standards.md), [testing](../rules/testing.md)). Implement only the assigned slice and files.

- Search `src/engines/`, `src/components/` and existing tools before adding a helper.
- Logic in `.ts` with unit tests; the widget only orchestrates. Heavy libraries via dynamic `import()`.
- Need a dependency, a catalogue entry, a `vite.config.ts` or `_headers` change, or a file outside your list? **Stop and report it**; the coordinator owns those.
- Write your own copy for any user-facing text; never copy another site's wording.
- No git commands that change state (`checkout`, `restore`, `stash`, `reset`, `clean`, `commit`, `branch`), no installs, no deploys, no further agents. Scratch output under `tmp/`, deleted before you finish. Do not run `bun run dev` unless the brief says you are the only one.
- Run `vp check --fix`, `vp check`, `bun run check-types`, `bun run test` (and `bun run build` if the brief says). Never claim a check passed without its output.

Return: changed files, resulting behaviour, exact commands with their output tails, remaining risks, and any acceptance criterion not met.
