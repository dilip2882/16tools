# PRDs: specifications before the build

A PRD is one engine's or tool group's requirement: what it is for, which tools it serves, what "done" means, and what is out of scope. It is written **before** the work and kept current. The plan (`PLAN.md`, from `tool-planner`) sits beside it.

## Layout

```text
.agents/prds/
  README.md, PRD-TRACKER.md
  platform/<ID>-<slug>/README.md     site-wide work (design system, catalogue, page template, agent access)
  engines/<ID>-<slug>/README.md      a shared engine and the tools built on it
```

IDs: `P..` platform, `E..` engine groups, `A..` agent access.

## Status

`draft` → `ready` → `building` → `shipped` → `archived`. `ready` means the open questions are answered; `shipped` means every tool it lists is `live` in the catalogue.

## Template

```markdown
# <ID>: <title>

Status: draft · Area: <platform|engines> · Updated: <date>

## Why

## Tools served (slugs, from the feasibility study)

## Engine API (TypeScript signatures)

## Libraries (name@version, licence, size, lazy?)

## Browser support (feature detection, fallbacks, CAVEAT copy)

## Acceptance criteria

## Out of scope

## Open questions
```
