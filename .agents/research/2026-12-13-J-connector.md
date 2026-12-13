# Hosts as the UI: MCP Apps connectors for 16tools (research, 2026-12-13)

Can 16tools' browser-only tools be exposed as remote MCP connectors in Claude and ChatGPT **without any processing on our
server**? Short answer: **yes, with one architectural change** — a thin, stateless, authless Cloudflare Worker that serves
nothing but tool descriptors and `ui://` HTML, while every byte of real work runs in the host's sandboxed iframe on the
user's device. Four things must be spiked before committing: file input into the widget, no Web Workers in the sandbox,
~33 % base64 overhead on outputs, and a 10 ms CPU / 100 k requests-per-day budget that is account-wide.

Constraints this report is judged against: completely free (no payments, no accounts), static Cloudflare hosting, no tool
processing on our server, small Worker only as a thin MCP endpoint.

---

## 1. MCP Apps / OpenAI Apps SDK: does the processing really happen inside the host?

### 1.1 The mechanism

MCP Apps (`io.modelcontextprotocol/ui` extension, stable spec `2026-01-26`, SEP-1865) is an MCP **extension**, not a new
transport. A server publishes:

- a tool whose `_meta.ui.resourceUri` points at a `ui://…` resource, and
- that resource, whose content item has `mimeType: "text/html;profile=mcp-app"` and either `text` (HTML string) or
  `blob` (base64);

and the host, on `tools/call`, fetches the resource with `resources/read` and renders that HTML in a sandboxed iframe
next to the conversation. The iframe talks to the host over JSON-RPC `postMessage` (`ui/initialize`,
`ui/notifications/tool-input`, `ui/notifications/tool-result`, `tools/call`, `ui/message`,
`ui/update-model-context`, `ui/open-link`, `ui/download-file`). There is no script execution on the server side of this
contract: the "view" is just a web page the host loads.

Two details matter for us and are easy to miss:

- `_meta.ui.visibility` (`["model","app"]`, default both) lets a tool be **app-only** — callable from the widget, invisible
  to the model. That is how a widget can ask the server for metadata without polluting the model's tool list.
- The deprecated flat `_meta["ui/resourceUri"]` still works; new code should use `_meta.ui.resourceUri`.

### 1.2 Host support (as of 2026-12-13)

| Host                                                          | MCP Apps UI | Notes                                                                                                                                                      |
| ------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude web / desktop / mobile / Cowork                        | Yes         | Interactive connectors available to all plans; custom connectors on Free allow **one** per account                                                         |
| ChatGPT (and Codex)                                           | Yes         | "ChatGPT implements the open MCP Apps standard"; `window.openai` is now documented as a **legacy compatibility layer** for capabilities the standard lacks |
| VS Code, Goose, Postman, MCPJam, mcp-use, Alpic, MCP-UI hosts | Yes         |                                                                                                                                                            |
| Kiro, Cherry Studio                                           | Partial     |                                                                                                                                                            |

ChatGPT's own docs state the standards-first rule explicitly: use `_meta.ui.resourceUri` and the `ui/*` bridge, and only
fall back to `window.openai` for ChatGPT-only extras (checkout, modals, widget state, file helpers). Building against
MCP Apps therefore covers both target hosts with one codebase.

### 1.3 What the sandbox actually permits (the part that decides the architecture)

The host constructs a CSP from the resource's `_meta.ui.csp`. If the server declares nothing, the host **must** apply:

```
default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';
img-src 'self' data:; media-src 'self' data:; connect-src 'none';
```

so out of the box the frame cannot make network requests at all. We add `resourceDomains: ["https://16tools.site"]` (our
own static bundles) and `connectDomains` only if an engine truly fetches something. Hosts are allowed to restrict further
but never to loosen undeclared domains.

Consequences for a tool site whose engines are worker-based and WASM-heavy:

| Capability                                      | Inside an MCP Apps view                                                                                                                             | Impact on 16tools                                                                                     |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| WebAssembly (single-thread)                     | Works                                                                                                                                               | pdf-lib, jSquash, hash-wasm, qpdf etc. port unchanged                                                 |
| `SharedArrayBuffer` / wasm threads              | Unavailable (no COOP/COEP; the host owns the document headers)                                                                                      | Multithreaded engines need a single-thread build or are excluded                                      |
| `new Worker()`                                  | **Likely blocked**: `worker-src` falls back to `script-src`, which is `'self' 'unsafe-inline'`; `blob:` is not declarable through `resourceDomains` | **Assume no Web Workers.** Engines must have a main-thread/async-chunked path (unverified — spike it) |
| Canvas 2D, OffscreenCanvas, `createImageBitmap` | Works                                                                                                                                               | Raster pipeline fine                                                                                  |
| WebCodecs (`VideoEncoder`)                      | Software codecs generally work without cross-origin isolation; hardware paths vary                                                                  | Media tools: test per codec, expect slower than the site                                              |
| `<a download>`, `blob:`/`data:` download        | **Blocked** (`allow-downloads` not set; Claude docs confirm no download starts)                                                                     | All exports must go through `ui/download-file`                                                        |
| `window.open`, popups, top navigation           | Blocked                                                                                                                                             | Use `ui/open-link` to send people to the full 16tools page                                            |
| `localStorage` / IndexedDB                      | Present but per-widget-origin, and the origin changes with host/URL policies; ChatGPT warns storage is lost when the origin changes                 | Treat all storage as scratch; no user settings, no engine caching beyond the HTTP cache               |
| Drag-and-drop onto the iframe                   | Usually works (host page may intercept)                                                                                                             | Secondary input path                                                                                  |
| Clipboard read (`navigator.clipboard.read`)     | Needs a `clipboard-read` permission policy the host probably does not grant                                                                         | Paste-as-input: unverified                                                                            |
| Mic/camera (`getUserMedia`)                     | Needs host-granted `permissions` in `_meta.ui`; not on by default                                                                                   | Recording tools: not viable in-widget                                                                 |

Net: the iframe is a real browser page running on the **user's** machine — that satisfies "no processing on our server" —
but it is a _reduced_ browser: no workers, no threads, no direct downloads, no durable storage, no popups.

### 1.4 Getting a file into the widget (critical unknown)

There is **no file-input capability in the MCP Apps host capability set**. The full list is `openLinks`, `downloadFile`,
`serverTools`, `serverResources`, `logging`, `sandbox`, `updateModelContext`, `message`, `sampling`, `experimental` —
nothing that hands the view a user's file.

The two file paths that exist are both unusable for us:

- **Claude's `io.modelcontextprotocol/files` extension (beta).** Bytes go _to the server_, not to the widget: the tool
  declares `x-mcp-file` arguments, returns `upload_required` with a signed upload target, Anthropic PUTs the file there,
  then calls the tool again with `requestState`. It requires a directory listing, a URL everyone shares, storage that
  accepts a whole `PUT`, a `requestState` store shared across instances, **Anthropic-approved storage hosts**, MCP
  revision `2026-07-28`, and an SDK that supports `upload_required` (Claude's own docs: `@modelcontextprotocol/sdk`
  `1.32.2` supports neither uploads nor downloads). Custom connectors / by-URL servers do not get file transfers at all.
  This is a server-storage design, i.e. the opposite of 16tools' model.
- **ChatGPT's `window.openai` helpers** (`selectFiles`, `uploadFile`, `getFileDownloadUrl`, `_meta["openai/fileParams"]`).
  ChatGPT-only, legacy-labelled, and `uploadFile` puts bytes in OpenAI's file store.

So the only portable path is the widget asking for a file itself: **`<input type="file">` inside the sandboxed frame**,
read with the File API, processed in-page, and exported with `ui/download-file`. Nothing leaves the device, and the
sandbox needs no `allow-forms` for it (we never submit a form, and no fetch is involved — the file is read as a Blob).
This is not guaranteed by the spec and must be verified on day one in Claude web, Claude Desktop, ChatGPT web and the
ChatGPT desktop/Codex surface, including on iOS/Android where the file picker differs. If it fails anywhere, the fallback
is graceful: the widget shows "open 16tools.site" via `ui/open-link`, which costs the user a tab switch but keeps the
connector honest.

### 1.5 Returning results to the model

A widget's output is **not** visible to the model by itself. Only three channels carry it:

- the tool result's own `content` / `structuredContent` (server-authored, so it can only describe the _intent_);
- `ui/update-model-context` — context for **future** turns, last call wins, no immediate response (Claude advertised
  `{text: true, image: true}` in a June 2026 Desktop probe);
- `ui/message` — injects a **user** message and triggers a turn; hosts may ask for consent (Claude advertised
  `{text: true}`).

Design rule: the widget sends a compact `updateModelContext` summary after each run ("compressed 3 photos to 480 KB
total, saved as photos.zip") so a follow-up "now make them 800 px" works without re-asking. Do not push file bytes into
model context — text only.

---

## 2. Which tools belong where

Three classes, decided by where the bytes are, not by the tool's category:

| Class                       | Where it runs                                                  | Examples                                                                                                                                                 | Shapes                                                                                                          |
| --------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **A. Model-direct**         | In the model's own reasoning; our Worker only answers a lookup | "which 16tools tool does X", capabilities, links, "how do I export HEIC"                                                                                 | descriptor + `structuredContent` catalogue slice; no compute                                                    |
| **B. Worker micro-compute** | Our Worker, text-only, ≤ 64 KB input, pure function            | base64 encode/decode, SHA-256 of a string, JSON prettify/validate, cron describe, regex test, UUID/ULID, slugify, unit conversion, date math, JWT decode | 10 ms CPU is enough **if** we cap input and validate with a hand-written parser rather than a heavy schema pass |
| **C. Widget-only**          | Host iframe, user's device                                     | every raster/PDF/media/archive/ZIP tool, OCR, watermarking, video trim, image→PDF                                                                        | render tool returns `ui://` + options; no processing on our side ever                                           |
| **D. Hybrid**               | Widget + app-only tools                                        | widget asks `list_presets`, `get_engine_version`                                                                                                         | `visibility: ["app"]`, metadata only — but still a Worker request                                               |

What must **never** be a Worker tool: anything that takes a file argument (class C's inputs are chosen in the view), any
WASM job, any request that streams more than a few KB, and any tool whose "success" depends on files we would have to
store.

The 10 ms CPU ceiling is a real design constraint, not a formality. `zod` validation of a deep schema, JSON
pretty-printing a 500 KB document, or gzip of a 2 MB string will blow it. Mitigations: hard input caps (reject > 64 KB
with a message pointing at the widget), no regex with catastrophic backtracking, no crypto over long inputs, and — because
CPU overruns surface as a platform error, not a friendly one — a size check _before_ any parsing.

Also note the API shape the model likes best, which ChatGPT documents as the MCP Apps norm: **separate data tools from
render tools**, and attach `_meta.ui.resourceUri` only to the render tool. For us that becomes
`plan_image_edit(...)` (class A/B, returns a plan + ids) then `open_image_editor({preset})` (class C, renders). It keeps
the iframe from re-rendering on every intermediate step.

---

## 3. Auth: can we be authless?

**Claude.** Auth type `none` is "supported by default" for both custom and directory connectors, and the matrix accepts
`none` with universal URLs, multiple URLs and URL patterns. Alternatives, for completeness: `static_headers` (an API key
the user pastes; available on Free through Enterprise) and OAuth (`oauth_dcr` / `oauth_cimd`, both default-supported).
Custom connectors are addable by any user — with the caveat that a **Free account may add only one custom connector**.

**ChatGPT.** Public submissions accept `auth.type` `none`, `oauth` or `mixed` only — "American Express" is not on the
list: API keys, fixed bearer tokens and non-empty server `headers` are **rejected**, so an "API key in a header" design
would block directory listing. A by-URL **custom MCP connection** exists for private/workspace use and needs no review,
which is exactly what phase 1 wants.

**Minimal Cloudflare OAuth, if we ever need identity.** `@cloudflare/workers-oauth-provider` (v1.4.2, MIT) plus a KV
binding (`OAUTH_KV`) gives DCR/CIMD-capable OAuth with GitHub or Google upstream sign-in and no user database. Free KV is
1 000 writes/day, which is fine for token issuance at our scale, but it reintroduces a datastore, a consent screen and a
state-consistency problem for zero user benefit — every 16tools tool is anonymous by nature. Recommendation: **stay
authless**; add OAuth only if a future "save my presets" feature ever needs identity, and even then only behind an
optional connector.

**Authless risk model.** A public `/mcp` on the Free plan is abusable: anyone can burn the account-wide 100 000
requests/day, and there is no per-IP limiter available without a binding or a paid product. Mitigations that fit the
constraints: keep responses tiny and static, cache `tools/list` aggressively in the Worker's module scope, reject any
request with an unexpected `Content-Type`, cap request bodies at a few KB before parsing, return `405` for `GET`/`DELETE`
(the stateless handler's legacy lane already does), and never let a tool perform outbound `fetch` (no SSRF, no
amplification). Accept the residual DoS risk: a burnt daily budget stops the connector, not the website, because the site
stays on static assets.

---

## 4. The Cloudflare shape

### 4.1 Limits that bind (Free plan, verified 2026-12-13)

| Limit                           | Free                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------- |
| Worker requests                 | 100 000/day, **account-wide across all Workers**                                       |
| Worker CPU                      | 10 ms per invocation; 128 MB memory; 50 subrequests                                    |
| Static asset requests           | Free and unlimited                                                                     |
| Static files per Worker version | 20 000; 25 MiB per file                                                                |
| Durable Objects                 | SQLite only; 100 000 req/day, 13 000 GB-s/day, 5 M row reads, 100 000 row writes, 5 GB |
| KV                              | ~100 000 reads/day, 1 000 writes/day, 1 GB                                             |

Every MCP session costs a handful of requests: `initialize`, `tools/list`, `resources/read` per rendered view,
`tools/call`, plus one `ui/update-model-context` that does _not_ hit our Worker (it goes to the host). Budget ~4–6
requests per interaction, i.e. **roughly 15–25 k tool uses per day** before the account cap — fine for launch, and the
reason a cache-friendly `tools/list` and one shared widget bundle matter.

### 4.2 Stateless handler, not `McpAgent`

`createMcpHandler` from `agents/mcp/server` (Agents SDK ≥ 0.20, with `@modelcontextprotocol/server` v2 as the optional
peer) builds a fresh `McpServer` per request from a factory: no Durable Object, no session, no WebSocket, no storage. It
serves draft MCP `2026-07-28` plus a `legacy: "stateless"` lane for 2025-era Streamable HTTP clients (tools/resources/
prompts only; `GET`/`DELETE` → 405, no sampling/elicitation, no resumability). It requires `nodejs_compat`
(`AsyncLocalStorage`), validates `Origin`/`Host` (set `allowedHostnames`/`allowedOriginHostnames` for a custom domain),
defaults to `route: "/mcp"`, and must be exported from `fetch()` — _not_ as the default export of a callable, which
Wrangler would read as a `WorkerEntrypoint`.

`McpAgent` is deprecated and feature-frozen; Durable Objects are only needed for sessionful features we do not have.
A plain `@modelcontextprotocol/server` handler without the `agents` wrapper is possible but loses the Origin/Host guards.

### 4.3 Deployment topology

Current site: one assets-only Worker, no request runs Worker code. Adding `/mcp` breaks that property, so keep it
explicit and separate:

- **Keep** `16tools.site` as assets-only (static requests free and unlimited, unaffected by MCP traffic or outages).
- **Add** a second Worker on `mcp.16tools.site` (Free plan) whose only route is `/mcp`, with `assets` disabled. It
  imports nothing from `src/engines/` — only the tool catalogue metadata and the widget HTML entry points.
- Widget bundles live on the static origin: `https://16tools.site/widgets/<tool>/<version>.js`, declared in
  `resourceDomains`, served with `Access-Control-Allow-Origin: *` (module scripts need CORS) and
  `Cache-Control: public, max-age=31536000, immutable`. The `_headers` file already exists for COOP/COEP; add the widget
  paths there.
- The `resources/read` response returns a small HTML shell (inline CSS + a `<script type="module" src="…">`), not a
  multi-megabyte inline blob, so the Worker's response stays in the low kilobytes.

The alternative — a single Worker that serves both — saves one DNS name but couples the site's uptime and CPU budget to
MCP traffic, and puts a 10 ms-CPU code path in front of every page request. Not worth it.

---

## 5. Directory listing requirements

### 5.1 Claude

- Anyone on a **paid** Claude plan can submit (users of the connector may be free; Free allows one custom connector).
- Remote server over HTTPS; Streamable HTTP (SSE deprecated).
- Auth `none` is acceptable; no separate authentication approval step.
- Every tool needs a `title` and a `readOnlyHint` or `destructiveHint` annotation — the portal flags tools without them.
- Listing materials: documentation URL, **privacy policy URL**, support contact, icon, and for an MCP App **3–5 PNG
  carousel screenshots** cropped to the app response, each with its paired prompt text.
- Test each tool from a real conversation as a custom connector before submitting; the portal asks you to confirm.
- Two listing tiers: **Community** (default) and **Verified**. Entry points (Artifacts page, sidebar pinning) and
  embedded websites are **Verified-only**, and a Community installer loses them even if they worked pre-submission.
  Custom connectors do not have org-gated features in every organisation.

### 5.2 ChatGPT

- Verified **individual or business** identity in the OpenAI Platform Dashboard; `api.apps.write` permission
  (owners have it).
- ZIP package with `mcp.json` / `.mcp.json` declaring the remote server and `extensions["com.openai"].auth.type`
  (`none` for us). One MCP server per plugin; one version in review at a time.
- Domain verification: exact token as **plain text** at `https://<mcp-host>/.well-known/openai-apps-challenge` (no JSON;
  MCP hostname or eligible parent).
- Automated tool scan must pass and be current; every tool needs explicit `readOnlyHint`, `openWorldHint`,
  `destructiveHint` **and a justification for each value**.
- Review package: 5 positive + 3 negative test cases, a demo recording URL, release notes, website/support/privacy/terms
  URLs, and an explanation for every external frame domain the scan reports.
- If UI is returned, the CSP must declare the exact domains the component fetches — reviewers check the declared policy
  against observed behaviour, and nested frames are blocked by default.
- Projects with **EU data residency cannot submit** MCP plugins; use a global-residency project.

### 5.3 Timing note (real, dated)

ChatGPT is migrating remote MCP apps to widget origins derived from the exact configured server URL
(`https://mcp-endpoint-<sha256(url)[:32]>.web-sandbox.oaiusercontent.com`) with a stated deadline of **15 December 2026**
— two days after this report. Claude does the same class of thing via a required `_meta.ui.domain` of
`<sha256(serverUrl)[:32]>.claudemcpcontent.com`. Practical implication for us: the widget runs on an origin we do not
own and that is a pure function of the endpoint URL, so **never pin our own origin in code**, never rely on cookies,
never rely on `localStorage` surviving an endpoint change, and keep all engine assets loadable from
`https://16tools.site` by absolute URL.

---

## Recommendation

### Architecture

1. **One thin, authless, stateless Worker** at `mcp.16tools.site/mcp`. No KV, no DO, no bindings, no outbound `fetch`,
   no user data, no files — ever. It serves `tools/list` (catalogue + descriptors), `resources/read` (HTML shells for
   `ui://16tools/<slug>`), and `tools/call` returning only metadata and instructions. Target: every handler under 5 ms
   CPU, response bodies under ~16 KB.
2. **Widgets are the product.** One shared widget runtime (our existing engines, single-thread, no Web Workers), loaded
   as versioned ES modules from the static origin and declared in `_meta.ui.csp.resourceDomains`. Input via in-frame
   `<input type="file">` + File API; output via `app.downloadFile` (capability-checked, base64 `blob`, real filename with
   extension, one request at a time); a one-paragraph `app.updateModelContext` summary after each run so the model can
   follow up.
3. **Three tool classes, one naming rule.** `find_*`/`explain_*` (model-direct, catalogue lookups), `*_text` micro-tools
   (Worker, ≤64 KB text in, pure functions), `open_*` render tools (widget-only, the only ones carrying
   `_meta.ui.resourceUri`). Follow the data-tool → render-tool split so the iframe renders once with final context.
4. **Honest fallbacks.** Every widget checks `getHostCapabilities()` and degrades: no `downloadFile` → show text to copy;
   no file picker → `ui/open-link` to the matching 16tools page; oversized file → explain the limit before doing work.
5. **Privacy story is the differentiator, and it is verifiable:** "the connector never receives your files; the Worker
   only knows the tool name." Say it on the privacy page, in the listing, and in each tool's description.

### Phases

| Phase                                       | Scope                                                                                                                                                                                                                                                 | Exit check                                                                                                                                                                        |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0. Feasibility spike (1–2 days)**         | One widget: image compress → resize → download. Authless Worker, one render tool, one `<input type=file>`.                                                                                                                                            | Works in Claude web + Claude Desktop + ChatGPT web; note which of file-picker, workers, wasm, downloadFile actually function. Abandon/adjust if the picker is blocked in ≥2 hosts |
| **1. Private connectors (free, no review)** | 15–25 tools: 10 text micro-tools + ~12 widget tools (image compress/resize/convert, PDF merge/rotate/compress, ZIP create, HEIC→JPG, OCR-lite). Custom connector URL in Claude; custom MCP connection in ChatGPT; install link on 16tools `/mcp` page | A stranger can add both connectors from one page and complete each tool without leaving the chat                                                                                  |
| **2. Claude directory (Community)**         | All phase-1 tools plus annotations, privacy/support/docs pages, 3–5 PNG screenshots                                                                                                                                                                   | Listed; watch the 100 k/day budget and CPU errors for two weeks                                                                                                                   |
| **3. ChatGPT directory**                    | Business/individual verification, `/.well-known/openai-apps-challenge`, scan clean, 5+3 test cases, demo video, terms page                                                                                                                            | Listed on ChatGPT                                                                                                                                                                 |
| **4. Verified (Claude) / scale**            | Only if entry points or embedded-site behaviour is wanted; expand to 60–100 widget tools                                                                                                                                                              | Verified listing, or explicitly rejected with a reason we accept                                                                                                                  |

### What would make us stop

- File picker unusable in either host (the connector becomes a deep-link launcher, which is what WebMCP/plain links
  already do better).
- No-worker constraint makes engine output too slow or OOMs on 20 MP photos (then limit to ≤ 12 MP and say so).
- The 100 k/day account-wide budget being consumed by MCP traffic enough to threaten anything else — it cannot, if the
  MCP Worker is separate, but the cap still means a hard ceiling on users.
- Directory rejection on policy grounds (e.g. "tool does not require a server") — plausible for the text micro-tools,
  which is why the widget tools must carry the listing.

---

## Sources

MCP Apps / spec and SDK

- MCP Apps specification, `2026-01-26` (stable): https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx
- MCP Apps draft spec (download restriction, host capabilities, `ui/download-file`): https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/draft/apps.mdx
- ext-apps repository / supported clients / quickstart: https://github.com/modelcontextprotocol/ext-apps
- `McpUiHostCapabilities` API reference: https://apps.extensions.modelcontextprotocol.io/api/interfaces/app.McpUiHostCapabilities.html
- ext-apps npm package: https://www.npmjs.com/package/@modelcontextprotocol/ext-apps

Claude

- Get started with MCP Apps (`ui.domain`, capabilities, Verified-only features): https://claude.com/docs/connectors/building/mcp-apps/getting-started
- MCP App quickstart (`registerAppTool` / `registerAppResource`, CSP example): https://claude.com/docs/connectors/building/mcp-apps/quickstart
- Download files from an MCP App (`app.downloadFile`, blocked extensions): https://claude.com/docs/connectors/building/mcp-apps/download-files
- Display modes (`preferredDisplayMode`, `requestDisplayMode`): https://claude.com/docs/connectors/building/mcp-apps/display-modes
- Embedded websites (`frame-ancestors`, sandbox limits): https://claude.com/docs/connectors/building/mcp-apps/embedded-sites
- Troubleshoot MCP Apps: https://claude.com/docs/connectors/building/mcp-apps/troubleshooting
- Support file uploads and downloads (`io.modelcontextprotocol/files`, `x-mcp-file`, approved hosts): https://claude.com/docs/connectors/building/files
- Authentication for connectors (auth types, `none`, `static_headers`): https://claude.com/docs/connectors/building/authentication
- Lazy authentication: https://claude.com/docs/connectors/building/lazy-authentication
- Build an MCP server for Claude (transport, limits): https://claude.com/docs/connectors/building
- Submit a connector to the directory (annotations, screenshots, paid plan): https://claude.com/docs/connectors/building/submission
- Directory vs custom connectors: https://claude.com/docs/connectors/building/directory-vs-custom
- Add a custom connector by URL (Free = one): https://claude.com/docs/connectors/custom/add-unlisted
- Claude help: send files to connected apps (directory-only, plan rollout): https://support.claude.com/en/articles/18534325-send-files-to-connected-apps-and-save-files-from-them

ChatGPT / OpenAI

- Add UI to your MCP server (MCP Apps first, `window.openai` legacy, decoupled data/render tools, widget origin + CSP): https://developers.openai.com/plugins/build/chatgpt-ui
- MCP server and UI quickstart: https://developers.openai.com/plugins/build/app-quickstart
- Legacy `window.openai` reference: https://developers.openai.com/plugins/reference
- Plugin submission (auth types, ZIP, one MCP server per plugin): https://developers.openai.com/plugins/deploy/submission
- Remote MCP review requirements (verification, scan, CSP): https://developers.openai.com/plugins/deploy/app-review
- Submission errors (annotations + justifications, domain verification, frame domains): https://developers.openai.com/plugins/deploy/submission-errors
- Plugin guidelines: https://developers.openai.com/plugins/plugin-guidelines
- Plugin UI changelog (widget-origin migration, 15 Dec 2026): https://developers.openai.com/plugins/changelog
- Authentication concepts (`noauth`/`oauth2`): https://developers.openai.com/plugins/build/auth

Cloudflare

- Workers limits (100 k req/day, 10 ms CPU, 20 k files, 25 MiB): https://developers.cloudflare.com/workers/platform/limits/
- Workers pricing (static assets free and unlimited; DO/KV free allocations): https://developers.cloudflare.com/workers/platform/pricing/
- Durable Objects pricing/limits: https://developers.cloudflare.com/durable-objects/platform/pricing/
- `createMcpHandler` stateless API (route, Origin/Host, `legacy`, `nodejs_compat`): https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/
- Agents SDK MCP server docs: https://github.com/cloudflare/agents/blob/main/docs/agents/mcp-servers.md
- Migrate to MCP SDK v2 (`McpAgent` deprecated): https://developers.cloudflare.com/agents/model-context-protocol/guides/migrate-to-mcp-sdk-v2/
- Agents SDK 0.20 changelog (stateless MCP, `2026-07-28`): https://developers.cloudflare.com/changelog/post/2026-07-27-agents-sdk-v0.20.0-mcp-sdk-v2/
- OAuth provider library: https://www.npmjs.com/package/@cloudflare/workers-oauth-provider

Related research in this folder

- `I-mcp.md` — WebMCP, local npm MCP server, catalogue-only remote MCP, offline licensing.
