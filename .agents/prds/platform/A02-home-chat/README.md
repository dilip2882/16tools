# A02: Home chat (bring your own key, our tools, MCP connectors)

Status: draft, mockup waiting for owner approval · Area: platform · Updated: 2026-12-16

## Why

The owner wants a chat box at the top of the home page: the visitor asks in plain words ("compress this PDF under 2 MB, then give me page 1 as a PNG"), attaches files, and a model of their choice calls our tools to do it. Popular MCP connectors (Canva and others) come pre-configured, and the visitor can add their own. It must stay **free for us**: the visitor brings their own key, the browser talks straight to the provider, and nothing runs on our server.

Research: [browser AI chat, BYOK and MCP](../../../research/2026-12-16-browser-ai-chat-byok-mcp.md) (providers, CORS, MCP servers, the edtech and listyoursaas patterns) and [browser ML models](../../../research/2026-12-16-browser-ml-models.md) (models that run on the device).

## What the visitor sees

Mockup: three frames (composer above the existing hero, a run with tool cards and an approval card, the settings sheet). The existing hero and "drop any file" box move below the composer.

- One composer: text, attach files, a chip for our tools, a chip for connectors, the model picker, send.
- Suggestions under it; one line on privacy: the key and files stay in this browser, messages go to the provider the visitor picks.
- Each tool call is a card: tool name, settings, status, progress, cancel, Download. A call that sends anything off the device (an MCP connector) asks first: Allow once, Always allow, Deny.

## Decisions taken from the research

- **Providers that work from a browser today** (CORS checked 2026-12-16): Anthropic (with the direct-browser header), OpenAI, OpenRouter (free `:free` models), Gemini, Groq, DeepSeek, Mistral, any OpenAI-compatible URL. Ollama and LM Studio work after the visitor allows our origin.
- **OpenCode Go/Zen fails CORS** today, so it is listed as unavailable until OpenCode allows browser origins.
- **Connectors that work without a proxy:** Linear, GitHub (personal access token, read-only first), Canva (experimental until tested with a real account), Notion (experimental). **Figma and Google Drive need a server**, so they are not offered.
- **Files never go to the model.** The model sees file names, types and sizes and passes handle ids; our tools run on the device.
- **Keys:** memory by default; "this tab" in sessionStorage; "remember" only encrypted with a passphrase in IndexedDB. Never plain localStorage.
- **Bundle:** the chat adds 0 bytes to the shared JS (gate 128,000 B gzip). Everything loads on first focus of the composer; each provider and the MCP client are their own chunks.
- **Tool registry:** derived from each tool's `meta.ts` and `options.ts` (fields become a flat JSON Schema), 644 host tools without presets, a `search_tools` tool so the prompt carries only relevant schemas. Pattern from edtech: one declaration exposed to both the in-app agent and MCP, destructive calls need approval, results capped, aborts propagate.
- **Headless runners:** a tool the chat can run needs a `run(values, files, signal)` that its `Tool.tsx` also uses, so the page and the chat cannot drift. Tools without one open their page with the files handed over.

## Phases

| Phase | Scope                                                                                                                                                                            | Exit check                                                                                                                 |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| P1    | Composer and lazy chat, provider settings, key storage, registry and schemas, file handles, `search_tools`, runners for about 20 high-value tools, `open_tool` for the rest, CSP | "Compress this PDF and give me page 1 as a PNG" works end to end with an OpenRouter free model; 0 bytes added to shared JS |
| P2    | Remote MCP connectors (lazy client, OAuth with PKCE, approval policy)                                                                                                            | Linear and GitHub read-only calls work from the browser                                                                    |
| P3    | WebMCP: register `search_tools` and the runners for the visitor's own browser agent                                                                                              | Feature-detected; no cost when absent                                                                                      |
| P4    | A model on the device (WebLLM, Chrome's built-in Prompt API) for visitors without a key                                                                                          | Picks and runs a tool offline after the model download                                                                     |

## Owner decisions needed

1. Approve the layout (composer on top, current hero below).
2. Privacy copy: keep "0 uploads" for files and add "chat messages go to the AI provider you choose".
3. CSP: the chat needs `connect-src https:` (custom provider URLs) and loopback for Ollama. Today it is `'self'`.
