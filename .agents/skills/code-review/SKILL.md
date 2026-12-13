---
name: code-review
description: Run a review of a change along two axes — this repo's standards and the originating spec — and report findings with severity. Use when reviewing a branch, PR or work in progress; not for fixing what the review finds (`refactor`) or a security-only audit (`security-and-hardening`).
---

# Code review

The reviewer **agents** are the reviewers; this skill is the procedure that runs them. Their index is [.agents/agents/README.md](../../agents/README.md).

## When to use / when not

- **Use** before a merge, after a feature, or whenever another model or person wrote the code.
- **Not** a substitute for the gates: a review is judgement on top of `bun run check` and `bun run test`, never instead of them.

## 1. Pin the fixed point

Ask for it when it was not given: a commit, branch or tag. Confirm it resolves and the diff is non-empty before spawning anything.

```sh
git rev-parse <fixed-point>
git diff <fixed-point>...HEAD        # three-dot: against the merge-base
git log <fixed-point>..HEAD --oneline
```

## 2. Find the spec

The change should implement a stated requirement: the user request, an issue, a plan, or a spec in `.agents/prds/`. A reference in the commit message counts. With no spec, say so and review Standards only.

## 3. Run two axes in parallel

Give each axis a fresh reviewer with **constructed context** — the diff command, the spec, the rules that apply — never this session's history, so one axis cannot mask the other.

- **Standards** — does the diff follow `.agents/rules/`? Route it to the reviewers that own the layers touched: `architecture-reviewer`, `api-reviewer`, `data-layer-reviewer`, `frontend-reviewer`, `ui-design-reviewer`, `security-reviewer`, `governance-reviewer`. `test-reviewer` covers the tiers the change needs.
- **Spec** — does the diff do what the spec asked, no more and no less? Missing requirements, scope creep, and requirements that look done but are wrong.

Where no subagent is available, run the two passes yourself, in that order, and keep the findings separate. For a high-stakes change (auth, sessions, env, the AI route, a migration) also ask `change-reviewer` for an independent correctness and regression pass.

## 4. Label severity

| Label         | Meaning                                                   |
| ------------- | --------------------------------------------------------- |
| **Critical**  | Blocks: data loss, a security hole, broken functionality. |
| _(no prefix)_ | Required before merge.                                    |
| **Consider**  | Worth a look; the author decides.                         |
| **Nit**       | Optional style or preference.                             |
| **FYI**       | Context only.                                             |

Lead with what matters: correctness and security first, then structure and missed simplifications, then nits. One structural problem is the review; ten nits are not.

## 5. Converge at a fixed point

A review is a loop, not a one-shot. Re-review after each round and **stop when a round finds nothing new above Nit**. If a round only repeats known items, say the change is ready. Don't invent lower-severity comments to look thorough, and don't rubber-stamp.

## 6. Report

```markdown
## Review: <change>, since <fixed point>

### Standards

- <finding> — <file:line>, the rule broken, the fix

### Spec

- <finding> — <spec line>, what is missing or wrong

### Verdict

<n> required, <n> consider — ready / changes needed
```

## Handling disagreement

1. **Facts and evidence** beat preference and seniority.
2. **`rules/` are the authority** on this repository's conventions; the reviewer cites the rule.
3. **The author with the context wins a genuine tie** — comment on the code, not the person.
4. **"I'll clean it up later" is not a resolution.** Fix it now, or file an issue; a deferral with no tracker entry is a no.

## Red flags

- "LGTM" with no evidence the diff was read.
- Findings with no severity, so the author can't tell required from optional.
- Reviewing only whether tests pass, ignoring structure, security and scope.
- A diff that weakens a guard — a new suppression, a skipped test, a loosened threshold — read as green. That is the finding.
- Two axes merged and reranked, so one masks the other.
- A catalogue entry added or renamed without its tool folder, prerender path or page copy (`bun run build` would show it).

## Common rationalizations

| Excuse                                | Rebuttal                                                                    |
| ------------------------------------- | --------------------------------------------------------------------------- |
| "It works, that's enough."            | Working code that breaks a rule or the owner filter is debt that compounds. |
| "I wrote it, so I know it's correct." | Authors are blind to their own assumptions.                                 |
| "The tests pass."                     | Necessary, not sufficient; they don't catch scope or design.                |
| "A model wrote it, it looks fine."    | Model code is confident and plausible even when wrong — review it harder.   |

## Verification

- [ ] The fixed point was named and the diff non-empty before reviewing.
- [ ] Both axes ran, with the spec identified or its absence stated.
- [ ] Every finding has a severity and a `file:line`.
- [ ] The last round found nothing new above Nit before a ready verdict.
- [ ] `bun run check` and the change's tests were confirmed, not assumed.
