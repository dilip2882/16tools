---
name: research
description: Investigate a question against primary sources and capture one dated, cited note under .agents/research/. Use when a library fact, version, limit or claim needs checking outside this repo, or when comparing how another project solved something; not for reading this codebase (`repo-explorer`).
---

# Research

Keep only evidence that supports current work; summarize durable decisions in the owning rule, skill or PRD.

## When to use / when not

- **Use** when a decision needs evidence you don't have: a library's current behaviour, two options compared, what a spec or standard actually says.
- **Not** for a question the codebase already answers — read the code, or the rule that owns it. A research note is evidence; it is not a spec, a plan or a decision.

## 1. Frame the question

Write the question down, and what a useful answer would let someone decide. A note that changes or supports no decision is trivia.

## 2. Go to primary sources

Official docs, the library's own source at the pinned version, the spec, first-party APIs. Follow every claim back to the source that owns it — not a blog post or a model's summary of one. Read the pinned version here (the catalog in the root `package.json`, `bun.lock`), not "latest".

Useful entry points: `https://hono.dev/llms.txt`, `https://tanstack.com/llms.txt`, `https://orm.drizzle.team`, `https://www.better-auth.com`, `https://zod.dev`, `https://inlang.com`.

## 2a. Study similar projects

When the question is "how have others built this?", keep a short list with stars, last commit and **licence**. Read the architecture, then confirm what matters in the repository's own files. Copy ideas, not code, from a licence this project cannot take. Say what you would not copy and why.

## 3. Delegate the reading when it is large

When the reading is big and independent, hand it to a read-only background agent (see [MODEL-WORKFLOW](../../agents/MODEL-WORKFLOW.md)) so work continues. The agent returns cited findings; you own the note and the judgement.

## 4. Write one dated note

One topic, one dated file under `.agents/research/`, following [its README](../../research/README.md). A topic spanning several documents gets a folder with a short `README.md` index.

- Cite each claim's source; a claim with no citation is not evidence.
- A note is a **snapshot** — re-verify before acting, and add a new dated note rather than rewriting an old one.
- Things that drift (versions, prices, plugin lists, line numbers) belong in prose the reader is told to re-check.
- When evidence changes a decision, update the owning rule, skill or plan.
- Never paste secrets, tokens or credentials into a note.

## 5. Record what you rejected

Name the options you looked at and why you set them aside, so the next reader does not re-open them. Carry any lasting constraint into the owning rule or plan.

## Red flags

- A conclusion with no source, or a "source" that is itself a summary of the source.
- A version or price stated as fact with no "re-verify" instruction.
- Editing an old dated note instead of adding a new one.
- A research note that quietly became a plan or a spec.
- Secrets or real customer data in the note.

## Common rationalizations

| Excuse                                               | Rebuttal                                                                               |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------- |
| "I know how this library works."                     | Training data goes stale; the pinned version is the truth.                             |
| "A blog post covered it."                            | That is a secondary source; find the primary one it cites.                             |
| "The note is old, I'll just fix it."                 | Notes are snapshots; re-verify and add a dated note to keep the record honest.         |
| "The decision is obvious, no need to write it down." | Then the note is short — but the next agent can't see what only lives in your session. |
| "I'll skip the citation, everyone knows this."       | An uncited claim is an opinion; the convention requires the source.                    |

## Verification

- [ ] The question and the decision it supports are stated.
- [ ] Every claim cites its primary source; the pinned version is named.
- [ ] One dated note exists under `.agents/research/`, following its README.
- [ ] Drifting facts are marked re-verify, and rejected options are recorded.
- [ ] No secrets or private data are in the note.
