# 16tools

Free online tools that run entirely in your browser — images, PDFs, data, developer utilities, text, design, files, calculators, business documents, social images, security and media. No uploads, no accounts, no limits.

## Stack

TanStack Start (React 19, prerendered to static HTML) · Tailwind 4 · Vite+ (`vp`) · Bun · Cloudflare Workers Static Assets (assets-only, Free plan).

## Develop

```sh
bun install          # also links agent skills into .claude/skills
bun run dev          # http://localhost:3000
vp check             # format + lint + type-aware lint
bun run test
bun run build        # prerenders every page to dist/client
bun run preview      # serve dist/client like Cloudflare (wrangler dev)
```

## Deploy

```sh
bun run deploy:check # build + wrangler dry run
bun run deploy       # build + wrangler deploy
```

## Contributing (humans and agents)

Start at [AGENTS.md](AGENTS.md). Tools live in `src/tools/<slug>/`, shared logic in `src/engines/`, and the list of tools in `src/catalog/`.
