# A01: Agent access (WebMCP and a Claude/ChatGPT connector)

Status: draft · Area: platform · Updated: 2026-12-13

## Why

The owner wants AI assistants (Claude desktop/web, ChatGPT, browser agents) to be able to use our tools, the way the edtech repo exposes an MCP connector, while keeping both product rules: **completely free** and **no tool processing on our server**.

## Options (research: `research/2026-12-13-I-mcp.md`, `research/2026-12-13-J-connector.md`)

1. **WebMCP in the page** (`navigator.modelContext`): each live tool page registers its engine functions as tools; an agent running in the user's browser calls them, and the work happens in that tab. No server at all. Chrome-only (origin trial / flag) today.
2. **Connector for Claude and ChatGPT** (remote MCP over HTTPS): a thin endpoint returns tool descriptors and an **MCP Apps / Apps SDK UI resource** (our tool widget); the widget runs in a sandboxed iframe on the user's device and does the processing there. The endpoint never sees file bytes. Auth: none needed (no accounts); OAuth only if a directory requires it.
3. **Local package** (`npx`/`.mcpb`): the same engines run on the user's machine in Node. Portable engines only.

## Preconditions

- Engines follow [portability](../../../rules/engines.md#portability): pure functions, browser APIs behind an adapter.
- The connector endpoint is the only runtime code the site would have: it must be stateless, hold no user data, and be reviewed against [browser-only](../../../rules/browser-only.md) as an explicit, owner-approved exception (descriptors only, no processing).

## Naming and listing (research L)

Follow [research L](../../../research/2026-12-13-L-plugin-naming.md):

- **Plugin and connector name:** `16tools`, never "16tools MCP".
- **Short description:** at most 30 characters, verbs only, no "free".
- **Tool names:** snake_case `domain_verb[_object]` (`image_compress`, `pdf_merge`), each tool listed separately, with all three annotations set explicitly.
- **Not allowed:** a generic `run_tool(slug)` dispatcher (OpenAI rule 6.2b).
- **Scope:** expose a curated set of tools, not all 551.
- **Listing:** needs a `/privacy/` page (planned), example prompts and one category (Productivity).

## Open questions

- Which option first (recommendation after research J lands).
- Whether a thin descriptor endpoint on a Worker is acceptable to the owner as "not processing".
