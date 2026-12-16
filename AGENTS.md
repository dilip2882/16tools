# AGENTS.md

16tools.site is a free website of hundreds of small tools (image, PDF, data, developer, text, design, files, utilities, business, social, security, media) that **run entirely in the visitor's browser**: no uploads, no accounts, no backend. It is one package (no monorepo): TanStack Start + React 19 + Tailwind 4, driven by Vite+ (`vp`) and Bun, **prerendered to static HTML** and served by Cloudflare as an assets-only Worker (Free plan; no request runs Worker code).

## Where to find things (start here)

| I need to…                                    | Go to                                                                                                    |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Know what is in progress and what comes next  | [`.agents/NOW.md`](.agents/NOW.md): read first, rewrite at the end of every slice                        |
| Understand the agent system                   | [.agents/README.md](.agents/README.md)                                                                   |
| Follow the rules for what I touch             | [.agents/rules/README.md](.agents/rules/README.md)                                                       |
| Run a task playbook                           | [.agents/skills/README.md](.agents/skills/README.md)                                                     |
| Delegate, review, pick a model                | [.agents/agents/README.md](.agents/agents/README.md), [MODEL-WORKFLOW](.agents/agents/MODEL-WORKFLOW.md) |
| Know whether a tool can be built browser-only | [research: tool feasibility](.agents/research/2026-12-13-tool-feasibility.md)                            |
| Find the plan for a category or engine        | [.agents/prds/PRD-TRACKER.md](.agents/prds/PRD-TRACKER.md)                                               |
| Record a decision and its trade-offs          | [.agents/notes/README.md](.agents/notes/README.md)                                                       |
| Track a defect I am not fixing now            | [.agents/issues/README.md](.agents/issues/README.md)                                                     |

### Task entry points

| Task                                          | Read                                                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Add or finish one tool                        | [add-tool skill](.agents/skills/add-tool/SKILL.md), [tools rule](.agents/rules/tools.md)             |
| Build a shared engine (raster, PDF, media, …) | [add-engine skill](.agents/skills/add-engine/SKILL.md), [engines rule](.agents/rules/engines.md)     |
| Add a dependency or WASM payload              | [dependencies rule](.agents/rules/dependencies.md)                                                   |
| A route, page head, SEO copy                  | [frontend rule](.agents/rules/frontend.md), [seo rule](.agents/rules/seo.md)                         |
| UI text, a new language                       | [i18n rule](.agents/rules/i18n.md)                                                                   |
| Code quality, lint rules, an `as` exception   | [code-quality rule](.agents/rules/code-quality.md)                                                   |
| A UI component                                | [design-system rule](.agents/rules/design-system.md), [ui-sdk skill](.agents/skills/ui-sdk/SKILL.md) |
| Delegate work to a free model                 | [delegate skill](.agents/skills/delegate/SKILL.md)                                                   |
| Plan a multi-step change                      | [write-plan skill](.agents/skills/write-plan/SKILL.md)                                               |
| A bug                                         | [diagnose-bug skill](.agents/skills/diagnose-bug/SKILL.md)                                           |
| Research a library or browser API             | [research skill](.agents/skills/research/SKILL.md)                                                   |

## Product decisions (owner-approved)

- **Completely free.** No paid tiers, payments, licence keys, sign-ups or usage limits. Do not propose monetisation features.
- **Browser-only, always.** A tool that would need a server is redesigned or dropped, never given a backend. See [browser-only](.agents/rules/browser-only.md).
- **Static hosting only.** Cloudflare Workers Static Assets, Free plan: ≤ 20,000 files per deploy, ≤ 25 MiB per file. Larger engine payloads load from a pinned CDN (see [engines](.agents/rules/engines.md)).
- **One package.** No workspaces, no `packages/*`. Shared code is a folder under `src/`.
- **Port OpenJellyKit, write our own page copy.** OpenJellyKit (MIT, `.internal/reference/openjellykit`) is the source we port engines, tool logic and tests from, keeping its notice in `THIRD_PARTY_NOTICES.md` (owner decision 2026-12-13). jellykit.site is the benchmark for _which_ tools to offer; its page text and assets are not pasted onto our public site. See [catalog](.agents/rules/catalog.md).
- **Licences are not a blocker (owner, 2026-12-13).** Prefer permissive (MIT, Apache-2.0, BSD, ISC, MPL-2.0, Zlib, OFL for fonts). LGPL is fine as a separate, unmodified file loaded at runtime (OpenJellyKit's pattern); GPL/AGPL code needs a one-line note in the PRD. Keep every notice in `THIRD_PARTY_NOTICES.md`. See [dependencies](.agents/rules/dependencies.md).
- **Delegation runs on free models.** Subagents for research, planning, review and implementation use DeepSeek Flash or `*-free` / `:free` models through T3 `delegate_task`, never Claude subagents or paid "pro" models. See [MODEL-WORKFLOW](.agents/agents/MODEL-WORKFLOW.md).

## Commands

| Command                 | What it does                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| `bun install`           | Install; `prepare` links `.agents/skills/*` into `.claude/skills/`                                    |
| `bun run dev`           | Dev server on http://localhost:3000                                                                   |
| `bun run build`         | Build and prerender every catalogue page to `dist/client/`                                            |
| `bun run preview`       | Serve `dist/client` with Wrangler exactly as Cloudflare will                                          |
| `vp check`              | Format + lint + type-aware lint (the gate; `--fix` to format)                                         |
| `bun run check-types`   | `tsc --noEmit`                                                                                        |
| `bun run lint:ratchet`  | Fail when a file listed in `lint/ratchet-list.ts` now passes its rule                                 |
| `bun run test`          | Vitest via `vp test`                                                                                  |
| `bun run i18n:check`    | Every locale has every message key, none empty                                                        |
| `bun run i18n:compile`  | Recompile Paraglide messages (Vite and `check-types` do it if missing)                                |
| `bun run check:browser` | After a build: every page at 390 px in Chrome (overflow, page errors), axe, saved-tool and file flows |
| `bun run deploy:check`  | Build + `wrangler deploy --dry-run`                                                                   |
| `bun run deploy`        | Build + deploy (owner only, when asked)                                                               |

## House rules

- **Only what exists.** A path, script or command you write must exist, or be marked "(planned)".
- **Never branch, worktree, commit or deploy unless the user asked for that action in this request.** Never run `git checkout/restore/stash/reset/clean` on files you did not create.
- **A defect you find and do not fix becomes an issue** in `.agents/issues/`.
- **Comments are rare**: only a browser quirk, a constraint or a trade-off, in one or two lines.
