# Development

## Toolchain

Vite+ (`vp`, which bundles Vite, Vitest, Oxlint, Oxfmt, Rolldown) with Bun as the package manager (`packageManager: bun@1.4.5`). Node 26 (`.node-version`). One `vite.config.ts` holds lint, fmt, test, staged and the Start plugin.

## Validation gate

Run before reporting any change done, in this order, and quote the output:

1. `vp check` (format, lint, type-aware lint). `vp check --fix` formats.
2. `bun run check-types`
3. `bun run test`
4. `bun run build` when routes, the catalogue, `vite.config.ts` or a dependency changed (it prerenders every page and fails on a broken one).
5. `bun run deploy:check` when `wrangler.jsonc`, `public/_headers` or bundle size changed.

## Dependencies

Only the coordinator adds or upgrades dependencies ([dependencies](dependencies.md)). `bun add -E <pkg>` for engine libraries.

## Deploy

`bun run deploy` builds and runs `wrangler deploy` (assets-only Worker named `16tools`). Owner only, and only when asked in the current request. Custom domain and Web Analytics are configured in the Cloudflare dashboard by the owner.

## Git

The repository has no git history yet; `git init` is the owner's call. Never branch, worktree, commit, push or deploy unless asked in this request. Never run `git checkout/restore/stash/reset/clean` on files you did not create. Scratch output goes under `tmp/` (gitignored) and is deleted before finishing.
