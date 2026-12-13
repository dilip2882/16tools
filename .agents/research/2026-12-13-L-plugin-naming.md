# L: How plugins, tools and skills are named (ChatGPT, MCP, Agent Skills)

Researched by the coordinator on 2026-12-13 from primary sources. Feeds [A01 agent access](../prds/platform/A01-agent-access/README.md).

## Sources

- OpenAI plugin guidelines: <https://developers.openai.com/plugins/plugin-guidelines.md>. ChatGPT renamed "apps" to "plugins". The directory has **Plugins** and **Skills** tabs.
- MCP SEP-986 (Final, in spec 2025-11-25), tool name format: <https://modelcontextprotocol.io/seps/986-specify-format-for-tool-names>
- Agent Skills specification: <https://agentskills.io/specification>

## Plugin listing (ChatGPT directory)

- The name must be clear and tied to the brand. Single dictionary words are rejected. **Never append "MCP", "MCP Server" or "Plugin"**. Ours: `16tools`.
- The subtitle says what the plugin does. In the directory these are short verb phrases such as "Create docs, tasks, databases" and "Read and manage Gmail".
- Descriptions **must not advertise pricing, free trials or promotions**, compare with other products, or make unverifiable claims. So the listing does not say "free".
- The listing needs a category, example prompts, and a published privacy policy that covers the data collected, its purposes, recipients and retention.
- Unverified (third-party guide only): display name and short description are limited to 30 characters. Check this against the submission form before submitting.

## Tool names and descriptions

- **SEP-986**: 1–64 characters, case-sensitive, characters `A-Z a-z 0-9 _ - . /` only, no spaces or commas, unique within the server.
- **OpenAI**: use plain language, ideally a verb (their example is `get_order_status`). Avoid promotional words (`best`, `official`), jargon and unexplained acronyms.
- **Description**: states the tool's purpose, when to use it, its limits and its side effects. It must match the schema and must not trigger more broadly than the user asked.
- **Rule 6.2b: one tool per operation.** A generic executor such as `run_tool(slug, input)` that reaches unlisted operations is not allowed. So we cannot expose all 551 tools through one dispatcher. We expose a curated set, each tool listed separately.
- **Annotations are required as explicit booleans.** Our tools compute on the user's device and change nothing outside it, so every tool is `readOnlyHint: true`, `destructiveHint: false` and `openWorldHint: false`.

## Skills (Agent Skills spec, also used by ChatGPT's Skills tab and Claude)

- `name`: 1–64 characters of `a-z 0-9 -`. It cannot start or end with a hyphen, has no `--`, and **must match the folder name**.
- `description`: up to 1024 characters, saying what the skill does and when to use it. Agents read only the name and description until the skill applies.
- Optional fields: `license`, `compatibility` (≤ 500), `metadata`, and `allowed-tools` (experimental).
- A plugin can ship skills only, and they are scanned automatically.
- **Check on 2026-12-13:** all 14 skills in `.agents/skills/` pass. Each name matches its folder and uses lowercase hyphens. The longest description is 530 characters.

## What the big directories actually do

Read from the public source repos on 2026-12-13:

- `openai/plugins`: 40 plugins and 268 skills. This is the source of ChatGPT's Plugins and Skills tabs.
- `anthropics/claude-plugins-official`: 316 marketplace entries.
- `anthropics/skills`: 20 skills.

Data only; we copy no text.

### ChatGPT plugin manifest

The manifest is `.codex-plugin/plugin.json`. Its fields:

- `name`: kebab-case
- `interface.displayName`
- `shortDescription`
- `longDescription`
- `category`
- `defaultPrompt[]`: example prompts
- `logo`, `composerIcon`
- `privacyPolicyURL`, `termsOfServiceURL`, `supportURL`, `websiteURL`
- `skills`: `./skills`
- the MCP link, in `.mcp.json` and `.app.json`

The screenshot's cards are exactly `displayName` + `shortDescription`.

**Short descriptions**: popular brands keep them at 21–41 characters, as plain verb lists with no brand words and no claims:

| Plugin  | Short description                         | Length |
| ------- | ----------------------------------------- | -----: |
| Gmail   | Read and manage Gmail                     |     21 |
| Adobe   | Design, combine, and edit                 |     25 |
| Canva   | Create, review, edit designs              |     28 |
| Dropbox | Access, save and share files              |     28 |
| GitHub  | Triage PRs, issues, CI, and publish flows |     41 |

Long ones (69–104 characters) come from niche plugins.

**Categories in use**: Creativity, Productivity, Developer Tools, Data & Analytics, Communication, Security, Education & Research.

**Long description**: Canva's is the clearest model. It has four parts, in this order:

1. one sentence on what the plugin does;
2. an "Available skills" list;
3. "Try prompts like" with 6 examples;
4. "Requirements".

### MCP tool names

All snake_case. Two styles:

- **`verb_object`**:
  - Figma: `get_design_context`, `get_screenshot`, `search_design_system`, `create_new_file`
  - Dropbox: `list_folder`, `create_shared_link`, `get_file_metadata`
- **`domain_verb_object`**: Adobe, the closest product to ours, has many media tools. It groups them by domain:
  - `image_crop_and_resize`
  - `image_apply_adjustments`
  - `image_apply_gaussian_blur`
  - `video_resize`
  - `asset_add_file`

Canva is inconsistent: it mixes kebab-case (`get-design`, `resize-design`) with snake_case (`replace_text`). That is the pattern to avoid.

### Skills

Brand plugins prefix every skill with the brand, then a verb phrase:

- Canva: `canva-edit-design`, `canva-resize-for-social-media`
- Adobe: `adobe-batch-edit-photos`, `adobe-create-mockups`
- Notion: `notion-meeting-intelligence`

Anthropic's own skills are bare nouns (`pdf`, `docx`, `xlsx`, `pptx`). That style suits a first party, not a brand.

### Claude directory

A Claude marketplace entry has a kebab-case `name`, a category, and a one-sentence description that ends by naming the connector. Categories are lowercase: `design`, `productivity`, `development`, `database`, `security`, `automation`.

## What this means for us

| Surface             | Convention                                                       | Example                                                                |
| ------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Page URL slug       | kebab-case noun phrase, for search intent                        | `/tools/word-counter/`                                                 |
| Display name        | Title Case noun phrase                                           | Word Counter                                                           |
| MCP / WebMCP tool   | snake_case `domain_verb[_object]`, ≤ 64 chars (Adobe style)      | `image_compress`, `image_convert`, `pdf_merge`, `text_count_words`     |
| Tool description    | "Use this when …", then "runs on the user's device", then limits | see A01                                                                |
| Tool annotations    | all three set explicitly                                         | `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false` |
| Plugin `name`       | brand only, kebab-case                                           | `16tools`                                                              |
| Plugin display name | brand only                                                       | 16tools                                                                |
| Plugin short desc.  | 3–4 verbs, ≤ 30 chars, no "free", no claims                      | "Convert, edit and check files" (29)                                   |
| Plugin category     | one                                                              | Productivity                                                           |
| Long description    | Canva structure: what it does, skills, 6 prompts, requirements   | Requirement: "Files stay on your device."                              |
| Agent skill         | `16tools-` + verb phrase, folder = `name`                        | `16tools-compress-images`, `16tools-merge-pdfs`                        |
| Repo skill (ours)   | kebab-case verb phrase, no prefix (internal)                     | `add-tool`                                                             |

**Why a domain prefix for tools**: we will expose many tools across 12 categories. A domain prefix keeps them grouped when a client sorts them. It also avoids collisions such as `image_resize`, `video_resize` and `pdf_resize`, and it matches the most comparable shipped product (Adobe). The name still contains the verb, as OpenAI asks.

The agent tool name is a separate catalogue field (planned: `agentName` on `Tool`). URL slugs are chosen for search; agent names are chosen as verbs for the model.
