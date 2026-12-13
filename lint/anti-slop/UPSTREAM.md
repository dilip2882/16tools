# Vendored: dmmulroy/anti-slop

- Source: https://github.com/dmmulroy/anti-slop, commit `13909c9e07590f5a85d93c62712259fe14a883f7`
  (2026-10-13), MIT — see [LICENSE](LICENSE). `vendor/eslint-stylistic/` keeps its own MIT
  licence and upstream note.
- Copied: `src/index.ts`, `src/rules/*.ts` (tests excluded), `src/shared/`, `src/vendor/`.
  Not copied: the Effect rule group (`src/effect/`), since this repository does not use Effect.
- Local changes: none. Keep it that way so an upstream update is a plain re-copy; put this
  repository's own rules in `../house/` instead.
- Copied into 16tools from the owner's edtech repo (`tools/vite-plus/oxlint/anti-slop/`), unchanged.
- Runtime dependency: `@oxlint/plugins`, pinned exactly in `package.json`.
- Which rules are on and their scope: `lint/config.ts` and `.agents/rules/code-quality.md`.
