# Rules

Short, enforceable contracts. Each file owns one topic. Read the ones that match what you are about to touch **before** you write it.

| File                                       | Owns                                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| [browser-only.md](browser-only.md)         | The core invariant: no server, no uploads, no user data on the network, privacy            |
| [folder-structure.md](folder-structure.md) | The single-package tree and where each new thing goes                                      |
| [catalog.md](catalog.md)                   | The tool registry: slugs, categories, status, original copy                                |
| [tools.md](tools.md)                       | Anatomy of one tool: logic vs widget, engines, workers, input/output, accessibility        |
| [engines.md](engines.md)                   | Shared engines, lazy loading, WASM hosting, the 25 MiB limit, isolation, portability (MCP) |
| [dependencies.md](dependencies.md)         | Licences, pinning, size budgets, what may be added                                         |
| [frontend.md](frontend.md)                 | TanStack Start as a static site: routes, loaders, trailing slashes, ClientOnly widgets     |
| [design-system.md](design-system.md)       | UI SDK + shadcn (`ui-sdk-mira`), tokens, a11y, ready-made UI sources                       |
| [i18n.md](i18n.md)                         | Paraglide, locale URLs, `m.*()` text, localized Link, hreflang, adding a locale            |
| [seo.md](seo.md)                           | Per-page head, canonical, copy, FAQ, JSON-LD, sitemap                                      |
| [code-quality.md](code-quality.md)         | The lint/type gate: rule sets, anti-slop, house rules (no-network, no `as`), allow-list    |
| [coding-standards.md](coding-standards.md) | TypeScript, naming, comments, errors                                                       |
| [testing.md](testing.md)                   | What gets a unit test, fixtures, evidence words, no E2E suite                              |
| [development.md](development.md)           | Commands, the validation gate, deploys, git policy                                         |

## How these rules work

- **Precedence:** an enforced check (test, lint, type, build) wins over a rule file, which wins over a skill.
- **Rules change before code does.** A new pattern updates the owning rule in the same change.
- **Known violations are tracked, not hidden:** an entry in [`.agents/issues/`](../issues/README.md).
