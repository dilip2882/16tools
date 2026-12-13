# Agents

Shared role definitions. Reviewer roles are read-only (their frontmatter lists no `Edit`/`Write`/`Bash`); [`tool-implementer`](tool-implementer.md) is the one role that edits, inside its assigned files. Models, the free-model roster and briefs: [MODEL-WORKFLOW.md](MODEL-WORKFLOW.md).

| Agent                                                     | Use it for                                                          |
| --------------------------------------------------------- | ------------------------------------------------------------------- |
| [researcher](researcher.md)                               | One question → one dated, cited report file                         |
| [repo-explorer](repo-explorer.md)                         | Read-only file discovery and call chains                            |
| [tool-planner](tool-planner.md)                           | A PRD for an engine or tool group → ordered slices with exit checks |
| [tool-implementer](tool-implementer.md)                   | The assigned files and the checks its brief names                   |
| [change-reviewer](change-reviewer.md)                     | An independent correctness and regression pass over a settled diff  |
| [security-privacy-reviewer](security-privacy-reviewer.md) | Network calls, sandboxes, crypto, storage, untrusted files          |
| [dependency-reviewer](dependency-reviewer.md)             | Licences, sizes, the 25 MiB rule, pinning, CDN payloads             |
| [frontend-reviewer](frontend-reviewer.md)                 | Static-route rules, widget structure, UI, accessibility, SEO, copy  |

## A typical tool group

`tool-planner` (slices) → `tool-implementer` per engine, then per tool (parallel on disjoint folders) → `change-reviewer` + `frontend-reviewer` (+ `security-privacy-reviewer` for crypto, sandboxes or any network call; + `dependency-reviewer` when a dependency or WASM payload was added) → coordinator gate.

## Review order

1. **Spec first:** does the diff do what the brief asked, no more and no less?
2. **Layers:** engine → tool logic → widget → route/catalogue → privacy → dependencies.
3. **Docs:** NOW.md, PRD status, rule updates.
