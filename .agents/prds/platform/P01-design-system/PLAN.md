# P01 Design system — implementation plan

Status: ready for implementation · Updated: 2026-12-13
PRD: [README.md](./README.md) · Plan owner: design sub-agent (`deepseek/deepseek-v4.1-flash`)
Scope guard: one package. No workspaces. No `packages/*`. Implementers never add dependencies; the coordinator installs Task 0 exactly.

## Revision 2 — owner direction and review fixes (2026-12-13) — READ FIRST, it overrides everything below

Inputs: owner feedback on two mockups (v1 rejected as "AI slop"; v2 accepted), [PLAN-REVIEW.md](./PLAN-REVIEW.md) (all findings verified by the coordinator), and the owner's ask for an industry-standard folder layout. Where §0–§7 disagree with this section, this section wins.

### R2.1 Visual direction (owner-approved)

Reference: [mockup-v2.html](./mockup-v2.html) (open it in a browser; it is the target _feel_, not pixel spec). The feel is a quiet, near-monochrome productivity app (think Linear / Google Workspace), **not** a marketing site:

- **Canvas + panel.** Page background is a light neutral grey (`--canvas`); the content sits in one white panel (`--panel`) with a 1 px hairline border and 12 px radius, inset 8 px from the viewport edge on desktop. No shadows except popovers/dialogs.
- **Monochrome first.** Text and lucide line icons in `--foreground` / `--muted-foreground`. Colour appears only as: the 7 px category dots (`--cat-<id>`), the one primary button per view (`--primary`), success/destructive figures. **Banned:** gradients, glass/blur, tinted icon tiles, coloured pill backgrounds, emoji, sparkles, oversized centred hero, drop shadows on cards.
- **Typography carries hierarchy.** Inter Variable; 14.5 px base; weights 400/550/600 only; names in 550, secondary text in muted on the same line; headings `-0.015em` tracking; `tabular-nums` for every number.
- **Lists, not card grids.** Tool directory = rows separated by hairlines, grouped under category header rows (`● Images 100 … See all`). Row: 20 px icon · **name** · muted summary · optional outlined tag · right-aligned muted meta.
- **Keyboard-visible.** Buttons that have shortcuts show a `kbd` hint (`Search tools  Ctrl K`, primary action `Ctrl ↵`).
- **Shell.**
  - ≥ 1024 px: a 232 px left **sidebar** on the canvas (wordmark, Home, All tools + count, "Categories" label, 12 categories with dot + count, footer line "Everything runs on this device" with a lock icon) + the panel. Selected item: `--sel` background, 7 px radius, weight 550.
  - < 1024 px: sidebar hidden; a menu button in the panel's top bar opens the same nav in a ui-sdk **Sheet/Drawer**, lazy-loaded (`React.lazy`) on first click so it costs no shared JS.
  - Panel top bar (52 px, hairline bottom): breadcrumb (`Tools › Images › Compress image`), spacer, **Search tools `Ctrl K`** button, theme toggle. The search button is an `<a href="/tools/">` until hydrated; Ctrl K / click opens a **command palette** (ui-sdk dialog + combobox/command from the registry) that is lazy-loaded on first use. Results come from the catalogue (name, summary, keywords).
- **Tool page.** Header (h1 21 px/600, muted summary + "Your files stay on this device" with lock icon); workspace two columns at ≥ 1024 px: main (input → results) | 340 px **options panel** with a hairline left border and a property list (`label | control`, 44 px rows); a sticky **action bar** at the bottom of the panel: left a live summary, right secondary buttons and the one primary button. Below 1024 px the options stack under the main column.
- **Out of P01 (later PRDs):** Recent / Saved (need storage), filter chips (P03 directory), per-tool icons (an SVG sprite built from lucide at build time; P02/P03 — no per-tool React icon components ever).

### R2.2 Tokens (replace §2 decision 2 and the token table)

Neutral hue 270, near-zero chroma. Starting values (from the mockup); the implementer **computes and records** every contrast ratio in `DESIGN.md` and adjusts lightness until each passes (text ≥ 4.5:1 on both `--panel` and `--canvas`; control edges and focus ring ≥ 3:1):

| token                                                 | light                                            | dark                     |
| ----------------------------------------------------- | ------------------------------------------------ | ------------------------ |
| `--canvas`                                            | `oklch(0.968 0.002 270)`                         | `oklch(0.15 0.004 270)`  |
| `--background` / `--panel` / `--card` / `--popover`   | `oklch(1 0 0)`                                   | `oklch(0.195 0.004 270)` |
| `--foreground` (+ card/popover fg)                    | `oklch(0.21 0.006 270)`                          | `oklch(0.95 0.003 270)`  |
| `--muted-foreground`                                  | `oklch(0.50 0.008 270)`                          | `oklch(0.72 0.008 270)`  |
| `--muted` / `--accent` / `--secondary` (hover, chips) | `oklch(0.965 0.003 270)`                         | `oklch(0.24 0.004 270)`  |
| `--sel` (selected nav)                                | `oklch(0.94 0.004 270)`                          | `oklch(0.27 0.005 270)`  |
| `--border` (decorative hairline)                      | `oklch(0.925 0.003 270)`                         | `oklch(0.28 0.004 270)`  |
| `--input` (control edge, ≥ 3:1)                       | `oklch(0.62 0.006 270)`                          | `oklch(0.52 0.006 270)`  |
| `--primary`                                           | `oklch(0.53 0.2 262)`                            | `oklch(0.66 0.17 262)`   |
| `--primary-foreground`                                | `oklch(0.99 0 0)`                                | `oklch(0.16 0.01 262)`   |
| `--ring`                                              | = `--primary`, **opaque**, 2 px + 2 px offset    | same                     |
| `--success`, `--destructive`                          | text-safe greens/reds, both themes               |                          |
| `--cat-<id>` × 12                                     | dots: L 0.62–0.70, C 0.10–0.20, hue per category | same values              |

Every `--color-*` the installed registry files reference (`card(-foreground)`, `popover(-foreground)`, `muted(-foreground)`, `accent(-foreground)`, `secondary(-foreground)`, `primary(-foreground)`, `destructive`, `border`, `input`, `ring`, `background`, `foreground`) must be mapped in `@theme inline`; Task 1a adds a Vitest that reads `src/styles.css` and fails if one is missing. Generated `ring-ring/30`-style translucent rings are overridden by a global `:focus-visible` outline using the opaque `--ring` (review finding 6). Radius: `--radius-sm 6px`, `--radius-md 8px`, `--radius-lg 12px`. Motion: 120/160 ms ease-out; honour `prefers-reduced-motion`.

### R2.3 Fixes from PLAN-REVIEW.md (all adopted)

1. Proof page is **`/design-system/`** (noindex, excluded from the sitemap, registered through `src/catalog/paths.ts` like every other non-tool page — never `/design/`, which is the Design category). It is created in **Task 1b** and grows every slice (review 12).
2. **Generated `src/ui/**` is excluded from lint and fmt** (`lint/config.ts` `ignorePatterns`, `vite.config.ts` fmt ignore), exactly as edtech excludes `packages/ui/src/components/ui/`. `src/ui/` holds **only CLI output**; nothing hand-written goes there. Documented in `.agents/rules/code-quality.md`.
3. Hand-written UI: `src/components/shell/` (sidebar, top bar, theme-toggle, command palette, mobile nav), `src/components/catalog/` (tool row, group header, category list), `src/components/tool/` (tool layout, options panel, action bar). Pure logic: `src/lib/` (`theme.ts`, `search-params.ts`, `utils.ts` only if a hand-written file uses `cn`).
4. Budget: baseline is **119,793 B** gzip on `/tools/word-counter/`. Hard ceiling **128,000 B** (bytes, gzip, the `measure:js` method), checked as `--max-bytes=128000`. Task 7 writes it into `.agents/rules/dependencies.md:19` and the PRD acceptance line.
5. `/tools/?q=` is parsed by a tested pure helper `src/lib/search-params.ts` (`URLSearchParams` over the location search string); no `validateSearch` casting, no logic in the route.
6. Dark-mode `--primary` / `--primary-foreground` override (table above).
7. Task 6 exit check greps the built chunk name of the proof page, not the word "design".
8. No `PROGRESS.md`: each implementer puts the measurement in its return report; the coordinator records it in `.agents/NOW.md`.
9. `<Toaster />` is mounted on the proof page only (never in `__root.tsx`).
10. Pinned CLI everywhere: `bunx --bun shadcn@4.24.1 …` (never `@latest`).
11. Per-slice gate adds `bun run i18n:check`.
12. Task 7 also fixes stale `.agents/rules/i18n.md` lines (`src/i18n/seo.ts`, `localeLinks`).
13. Nits in the review are adopted as written there.

### R2.4 Dependencies (replaces §3; coordinator installs in Task 0)

As §3, plus `@fontsource-variable/inter@5.3.2` (OFL-1.1; owner allowed OFL for fonts on 2026-12-13). `next-themes`, `sonner` stay out. Component sources beyond `ui-sdk-mira` (ReUI and others) are being researched in parallel; a later slice may swap a component in, never in Task 1a/1b.

### R2.5 Slices (replace §4's task list; §4 details still apply where not contradicted)

| Task  | Delivers                                                                                                                                                                            | Key files                                                                  |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 0     | deps (coordinator)                                                                                                                                                                  | `package.json`, `bun.lock`                                                 |
| 1a    | `components.json`, lint/fmt ignore for `src/ui`, `src/styles.css` tokens (R2.2) + Inter, token-coverage test, `button` via CLI, `scripts/measure-page-js.mjs` + `measure:js` script | config, `src/styles.css`, `src/ui/button.tsx`, `src/lib/`, `scripts/`      |
| 1b    | no-flash theme script + `src/lib/theme.ts` (+ tests) + `src/components/shell/theme-toggle.tsx`; `/design-system/` proof page (noindex)                                              | `__root.tsx`, `src/routes/{-$locale}/(site)/design-system.tsx`, `paths.ts` |
| 2a    | app shell: canvas + panel, sidebar, top bar with breadcrumb slot, footer line; every existing page inside it                                                                        | `src/components/shell/*`, `__root.tsx`                                     |
| 2b    | lazy command palette (Ctrl K) + lazy mobile nav sheet                                                                                                                               | `src/components/shell/*`                                                   |
| 3     | home, category and `/tools/` as grouped hairline lists; `?q` via `search-params.ts`                                                                                                 | `src/components/catalog/*`, routes                                         |
| 4     | tool layout (main / options panel / action bar) + word counter on it                                                                                                                | `src/components/tool/*`, `$slug.tsx`, `word-counter/`                      |
| 5     | 404 on the shell                                                                                                                                                                    | `(site)/404.tsx`                                                           |
| 6a/6b | remaining registry components onto `/design-system/` (6a: form controls; 6b: overlays + toast)                                                                                      | `src/ui/*`, proof page                                                     |
| 7     | `DESIGN.md`, rule/PRD budget lines, import-direction lint, final acceptance                                                                                                         | docs, `lint/config.ts`                                                     |

Resolved open questions: Q1 brand = the `--primary` blue above; Q2 = 128,000 B; Q3 = Inter allowed; Q4 = sidebar (+ lazy sheet on mobile), no `<details>`; Q5 = keep `/design-system/` noindex.

## 0. Evidence read before planning

Owner reference (read-only, same TanStack Start + React 19 stack):

- `C:\Users\patel\Desktop\personal\edtech\apps\web\components.json`
- `C:\Users\patel\Desktop\personal\edtech\packages\ui\package.json`, `components.json`
- `C:\Users\patel\Desktop\personal\edtech\packages\ui\src\styles\globals.css`, `tokens.css`, `effects.css`, `typography.css`, `appearance.css`, `brand.css`, `fonts.css`
- `C:\Users\patel\Desktop\personal\edtech\packages\ui\src\components\ui\button.tsx`, `card.tsx`, `dialog.tsx`, `tabs.tsx`, `dropdown-menu.tsx`
- `C:\Users\patel\Desktop\personal\edtech\packages\ui\src\components\theme.tsx`, `container.tsx`, `icons.tsx`, `lib\utils.ts`
- `C:\Users\patel\Desktop\personal\edtech\apps\web\src\index.css`, `src\routes\__root.tsx`, `src\shared\lib\appearance.ts`, `src\shared\ui\theme-toggle.tsx`
- `C:\Users\patel\Desktop\personal\edtech\DESIGN.md`

Registry checks (live, 2026-12-13): `https://ui.shadcn.com/r/styles/ui-sdk-mira/index.json`; every requested component returns 200; `toast` is `@ui-sdk/react/toast` (not sonner); `button` and all components depend on `cn`; `dialog`/`toast` depend on `button`; `field` depends on `label` + `separator`.

Current repo read: `AGENTS.md`, `.agents/rules/{design-system,frontend,i18n,dependencies,folder-structure,coding-standards,testing}.md`, `.agents/skills/{write-plan,ui-sdk,shadcn}/SKILL.md`, `package.json`, `vite.config.ts`, `tsconfig.json`, `src/styles.css`, `src/routes/__root.tsx`, all `src/routes/**` pages, `src/components/{home,tool-list}.tsx`, `src/tools/word-counter/index.tsx`, `src/catalog/**`, `src/i18n/{link,locales,messages/en.json}`, `public/_headers`, `wrangler.jsonc`, `.agents/NOW.md`.

## 1. Measured baseline and the 110 KB question

Measured exactly as requested: sum of gzip sizes of every `/assets/*.js` referenced by `dist/client/tools/word-counter/index.html`.

| File                      |                                         gzip |
| ------------------------- | -------------------------------------------: |
| `_slug-CaiS6qLl.js`       |                                        730 B |
| `catalog-B2_-v8uZ.js`     |                                      3,295 B |
| `index-KYzc8FIx.js`       |                                     87,381 B |
| `jsx-runtime-DyZJNswf.js` |                                      3,346 B |
| `route-CCdO4e-a.js`       |                                         85 B |
| `runtime-07Rry4L0.js`     |                                      1,362 B |
| `site-Beufrkut.js`        |                                         92 B |
| `useRouter-BhDhO4XQ.js`   |                                     20,880 B |
| **Total**                 | **117,171 B = 117.2 KB decimal / 114.4 KiB** |

Delta to the PRD target: `110 KB = 112,640 B`, so P01 starts **4,531 B over** the target before adding one byte.

Cost of the obvious UI SDK pieces, measured from the edtech production build (`apps/web/dist/client/assets`):

| Chunk                       |    gzip |
| --------------------------- | ------: |
| `dropdown-menu-DD0k3-R9.js` | 11.8 KB |
| `popup-Dtf89Yq0.js`         | 17.0 KB |
| `dialog-parts-Bfp9B3r9.js`  |  3.5 KB |
| `popover-BA3AOwLW.js`       |  2.4 KB |

**Verdict: 110 KB gzipped is not realistic.** React 19 + TanStack Router + Start + Paraglide already exceed it, and a single UI SDK menu is 11.8 KB more. A static shell that uses a UI SDK `DropdownMenu` for categories and a 3-mode `DropdownMenu` for the theme lands around 132–140 KB.

**Recommended restatement (owner decision):** shared JS on a tool page **≤ 125 KB decimal gzipped** (128,000 B), measured exactly as above; tool-specific chunk stays ≤ 50 KB gzipped per the dependencies rule. This allows about 10.8 KB over today. Keep 110 KB as a stretch only if a separate slice first removes ~7 KB from the baseline; P01 cannot do both.

How this plan keeps growth small:

- The shell imports **no** UI SDK menu/dialog statically. Categories use a native `<details>` disclosure; the theme uses one cycling `Button`; search is a native GET form. Saved ≈ 15 KB versus edtech-identical menus.
- Icons are imported one by one from `lucide-react`; no central `Icons` object (an object defeats tree-shaking).
- No `next-themes`: a ~500 B inline script plus a small React context replaces 33.8 KB unpacked / its runtime.
- The `/design/` proof page is its own route chunk and is never referenced by a tool page.
- Heavy components added for future tools (`select`, `slider`, `switch`, `tabs`, `dialog`, `dropdown-menu`, `tooltip`, `toast`, `progress`, `scroll-area`) are installed but not imported by the shell or the word-counter page.

## 2. Locked decisions

1. **Foundation:** `@ui-sdk/core` + `@ui-sdk/react` with shadcn style `ui-sdk-mira`, `components.json` aliases into `src/ui/`, `icons: lucide`, neutral base. Single package; imports use `#/`.
2. **Tokens:** one file, `src/styles.css`. Semantic CSS variables + `@theme inline` utilities. **One accent token**: `--brand: oklch(0.52 0.19 264)` in `:root` only, with no dark override (it measures 5.74:1 on light, 3.34:1 on dark, and 5.57:1 for white text on it). Changing the brand later is a one-line edit. No hex, `rgb()`, `hsl()` in components; tokens are OKLCH.
3. **Theme:** `prefers-color-scheme` default, a three-state cycle (System → Light → Dark → System), class written by an inline `<head>` script **before** the stylesheet, so there is no flash in the prerendered static HTML. No `next-themes`, no server.
4. **App shell:** header (wordmark, search form, categories disclosure, theme), footer (privacy note + links). The `design-system.md` rule forbids hand-rolling ARIA `menu`/`dialog`; a native `<details>` disclosure is not an ARIA menu, so this is compliant. See risk R8 if the owner wants an edtech-identical menu instead.
5. **Search entry point:** a native `GET` form in the header to the locale-aware `/tools/`, with `q` handled by the tools route. No dialog component in the shared shell.
6. **Every string** through `m.*` (`src/i18n/messages/en.json`), **every internal link** through `#/i18n/link`. Locale-prefixed form actions use `localizePath`.
7. **No central icon registry.** Direct `lucide-react` imports keep the bundle tree-shaken.

### Token candidates (computed, not yet browser-verified)

Computed with an OKLCH → linear sRGB → WCAG contrast script; delete-and-recompute is Task 7's job.

| Pair                                        |   Ratio | Values                                             |
| ------------------------------------------- | ------: | -------------------------------------------------- |
| light `foreground` / `background`           | 17.73:1 | `oklch(0.21 0.006 286)` on `oklch(1 0 0)`          |
| light `muted-foreground` / `background`     |  6.56:1 | `oklch(0.48 0.012 286)` on white                   |
| light `input` (control edge) / `background` |  4.66:1 | `oklch(0.56 0.01 286)` on white                    |
| light `brand` / `background`                |  5.74:1 | `oklch(0.52 0.19 264)` on white                    |
| light `primary-foreground` / `brand`        |  5.57:1 | `oklch(0.99 0 0)` on brand                         |
| dark `foreground` / `background`            | 16.52:1 | `oklch(0.95 0.003 286)` on `oklch(0.17 0.005 286)` |
| dark `muted-foreground` / `background`      |  7.14:1 | `oklch(0.70 0.012 286)` on dark                    |
| dark `input` / `background`                 |  4.46:1 | `oklch(0.58 0.01 286)` on dark                     |
| dark `brand` / `background`                 |  3.34:1 | `oklch(0.52 0.19 264)` on dark                     |
| dark `primary-foreground` / `brand`         |  5.57:1 | `oklch(0.99 0 0)` on brand                         |

Decorative `--border` (`oklch(0.87 0.004 286)` light, `oklch(0.35 0.005 286)` dark) is **not** used for control edges; controls use `--input` because decorative borders fail 3:1. Focus ring uses `--brand`, which is 5.74:1 light and 3.34:1 dark against `background`.

## 3. Dependencies (coordinator only — Task 0)

Versions are exact and resolved on 2026-12-13. `@ui-sdk/*` is pinned to the edtech build (`0.1.0-beta.24`); `0.1.0-beta.25` is current — do not bump without re-checking the registry files.

| Package                    | Version         | Licence    | Where   | Why                                                      |
| -------------------------- | --------------- | ---------- | ------- | -------------------------------------------------------- |
| `@ui-sdk/core`             | `0.1.0-beta.24` | Apache-2.0 | runtime | headless behaviours under `@ui-sdk/react`                |
| `@ui-sdk/react`            | `0.1.0-beta.24` | Apache-2.0 | runtime | every ui-sdk-mira component imports `@ui-sdk/react/*`    |
| `cn`                       | `0.5.2`         | MIT        | runtime | `cn()` used by every generated shadcn file               |
| `class-variance-authority` | `0.7.1`         | Apache-2.0 | runtime | component variants (button, badge, tabs, field, empty)   |
| `lucide-react`             | `1.91.0`        | ISC        | runtime | icons, tree-shaken per icon                              |
| `shadcn`                   | `4.24.1`        | MIT        | dev     | CLI + `shadcn/tailwind.css` imported by `src/styles.css` |
| `tw-animate-css`           | `1.4.0`         | MIT        | dev     | animation classes used by dialog/menu/toast              |

**Do not add (unless the owner decides otherwise):**

| Package                               | Version | Licence     | Reason                                                                     |
| ------------------------------------- | ------- | ----------- | -------------------------------------------------------------------------- |
| `@fontsource-variable/inter`          | `5.3.2` | **OFL-1.1** | not in the allowed licence list; default to the system sans stack          |
| `@fontsource-variable/jetbrains-mono` | `5.3.1` | **OFL-1.1** | same; system mono until approved                                           |
| `next-themes`                         | `0.4.6` | MIT         | replaced by the inline script; smaller and avoids an SSR-specific provider |
| `sonner`                              | `2.0.8` | MIT         | `ui-sdk-mira` toast is `@ui-sdk/react/toast`                               |
| `@shadcn/react`                       | `0.3.1` | MIT         | not required by `ui-sdk-mira`; edtech has it for unrelated reasons         |

OFL-1.1 is permissive but **not on the allowed list** in `.agents/rules/dependencies.md`. This is open question Q3. The plan works without it; adding the fonts later is one `@import` plus one token.

## 4. Ordered slices

All slices are sequential. No two slices can run in parallel: Tasks 1, 2, 4 touch `src/routes/__root.tsx`; Tasks 1–7 append to `src/i18n/messages/en.json`; Task 1 owns `src/styles.css`. The coordinator must not let two agents own `en.json` at once.

Gate commands for every slice (run from the repo root):

```bash
vp check
bun run check-types
bun run test
bun run build
```

---

### Task 0: Coordinator adds the dependencies

**Delivers:** exact packages and lockfile, nothing else.
**Files:** `package.json`, `bun.lock`.
**Depends on:** none.

```bash
bun add --exact @ui-sdk/core@0.1.0-beta.24 @ui-sdk/react@0.1.0-beta.24 cn@0.5.2 class-variance-authority@0.7.1 lucide-react@1.91.0
bun add --dev --exact shadcn@4.24.1 tw-animate-css@1.4.0
```

**Exit check:** `git diff --stat` shows only `package.json` and `bun.lock`; `bun pm ls | rg "@ui-sdk|class-variance|shadcn"` lists the pinned versions.
**Visible check:** none; this is the coordinator handoff.

---

### Task 1: Foundation, tokens and no-flash theme

**Delivers:** shadcn is configured for a single package; `src/styles.css` carries the whole palette; the existing pages have a working, persisted System/Light/Dark control with no flash on reload; `src/ui/button.tsx` proves the registry.
**Files:** `components.json` (new), `src/lib/utils.ts` (new), `src/styles.css`, `src/lib/theme.ts` (new), `src/lib/theme.test.ts` (new), `src/ui/theme-toggle.tsx` (new), `src/ui/button.tsx` (CLI), `src/routes/__root.tsx`, `src/i18n/messages/en.json`, `scripts/measure-page-js.mjs` (new), `package.json` (script only).
**Depends on:** Task 0.
**Parallel:** no.

- [ ] Write `components.json`:

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "ui-sdk-mira",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/styles.css",
    "baseColor": "neutral",
    "cssVariables": true,
    "prefix": ""
  },
  "iconLibrary": "lucide",
  "aliases": {
    "components": "#/components",
    "utils": "#/lib/utils",
    "ui": "#/ui",
    "lib": "#/lib",
    "hooks": "#/hooks"
  },
  "menuColor": "default",
  "menuAccent": "subtle",
  "registries": {}
}
```

- [ ] `bunx --bun shadcn@latest add utils button -y`
- [ ] Inspect the two generated files. Replace any `@/app/(create)/components/icon-placeholder`, `@/registry/…` or `@/ui/…` import with `#/ui/…` / `lucide-react`. Expect `src/lib/utils.ts` to be exactly `export { cn } from "cn";`.
- [ ] Rewrite `src/styles.css` in this order: `@layer ui-sdk;` → `@import "tailwindcss";` → `@import "tw-animate-css";` → `@import "shadcn/tailwind.css";` → `@custom-variant dark (&:is(.dark *));` → tokens → `@theme inline` → `@layer base`.
- [ ] Add the single accent token at the top of `:root` (no dark override):

```css
:root {
  --brand: oklch(0.52 0.19 264);
  --primary-foreground: oklch(0.99 0 0);
}
```

- [ ] Map the semantic aliases (`--background`, `--foreground`, `--card`, `--popover`, `--muted`, `--accent`, `--secondary`, `--primary`, `--border`, `--input`, `--ring`, `--destructive`, `--success`, radius `xs/sm/md/lg/xl`, `--motion-fast`, `--motion-base`, `--ease-out`) into `@theme inline` as `--color-*`, `--radius-*`, `--ease-*`.
- [ ] `src/lib/theme.ts`: export `THEME_MODES = ["system","light","dark"]`, `ThemeMode`, `THEME_STORAGE_KEY = "16tools:theme"`, `THEME_SCRIPT`, `resolveTheme(mode, systemPrefersDark): "light" | "dark"`, `nextTheme(mode): ThemeMode`, `applyTheme(mode)`.
- [ ] `THEME_SCRIPT` must set `class="dark"`/`class="light"`, `data-theme`, and `colorScheme` on `<html>`; it must default to system when storage is empty or throws.

```js
(function () {
  try {
    var k = "16tools:theme",
      m = localStorage.getItem(k) || "system";
    var d =
      m === "dark" || (m === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    var e = document.documentElement;
    e.classList.toggle("dark", d);
    e.classList.toggle("light", !d);
    e.dataset.theme = m;
    e.style.colorScheme = d ? "dark" : "light";
  } catch (e) {}
})();
```

- [ ] `src/ui/theme-toggle.tsx`: a React context (`ThemeProvider`, `useThemeMode`) whose state starts from `document.documentElement.dataset.theme` in an effect, listens to `matchMedia` while in system mode, and exposes `setMode`. The control is one `Button variant="ghost" size="icon"` cycling System → Light → Dark, with `aria-label={m.theme__switch()}` and `m.theme__system/light/dark` in a `title`. Icons from `lucide-react`.
- [ ] `src/routes/__root.tsx`: add `suppressHydrationWarning` to `<html>`; put `<script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />` **first** in `<head>`, before `<HeadContent />`; wrap the shell in `ThemeProvider`; change the body to `bg-background text-foreground antialiased`; place the toggle next to "All tools" for now.
- [ ] Add message keys: `theme__switch`, `theme__system`, `theme__light`, `theme__dark`.
- [ ] Test the pure part: `theme.test.ts` covers `nextTheme` for all three modes, `resolveTheme` for system/light/dark with both `prefersDark` values, and storage fallback. Do not test `document`.
- [ ] Add `scripts/measure-page-js.mjs`: read `dist/client/<page>/index.html`, collect every `"/assets/*.js"`, gzip each with `node:zlib`, print per-file bytes and the total in bytes/KB/KiB, and `exit 1` when `--max=<KB>` is exceeded. Add `"measure:js": "node scripts/measure-page-js.mjs"` to `package.json` scripts. Every later slice measures with this one command.

```bash
bunx --bun shadcn@latest add utils button -y
bunx --bun shadcn@latest info --json
vp check
bun run check-types
bun run test
bun run build
bun run measure:js -- tools/word-counter
```

**Exit check:** all four gates pass; `bunx --bun shadcn@latest info --json` reports `style: "ui-sdk-mira"`, `iconLibrary: "lucide"`, `resolvedPaths.ui` under `src/ui`; `bun run measure:js -- tools/word-counter` reports the 117,171 B baseline the script was written against; this exact one-liner proves the script is before the stylesheet:

```bash
node -e "const h=require('node:fs').readFileSync('dist/client/index.html','utf8');const s=h.indexOf('16tools:theme');const c=h.indexOf('rel=\"stylesheet\"');if(s<0||s>c)throw new Error('theme script missing or after CSS: '+s+'/'+c);console.log('theme script before CSS')"
```

**Visible check:** open `/` from `bun run preview`; click the toggle through System/Light/Dark; hard-reload on Dark — the first paint is dark (record a DevTools performance screenshot); Tab reaches the toggle with a visible ring; `getComputedStyle(document.documentElement).getPropertyValue("--brand")` is the token, not a literal in markup.

---

### Task 2: App shell — header, categories, search entry, footer

**Delivers:** every page renders inside the shared shell; the header has a wordmark, a working search entry, a category disclosure and the theme control; the footer carries the privacy note.
**Files:** `src/components/site-header.tsx`, `src/components/site-footer.tsx`, `src/components/search-form.tsx`, `src/components/category-nav.tsx`, `src/components/page-container.tsx` (all new), `src/routes/__root.tsx`, `src/routes/{-$locale}/(catalog)/tools/index.tsx`, `src/i18n/messages/en.json`.
**Depends on:** Task 1.
**Parallel:** no.

- [ ] `PageContainer`: `mx-auto w-full max-w-5xl px-4 py-8 sm:px-6`.
- [ ] `SiteHeader`: `<header class="border-b border-border">` + `PageContainer` with `flex flex-wrap items-center gap-x-6 gap-y-3`. Wordmark `Link to="/"`; `Link to="/tools/"`; `<CategoryNav />`; `<SearchForm />`; `<ThemeToggle />`.
- [ ] `CategoryNav`: native `<details>` with a `<summary>` button (`m.nav__categories()`), marker hidden, and a `<nav aria-label={m.nav__categories()}>` of `categories.map` links through `#/i18n/link`, `to="/$category/"`, `params={{ category: category.id }}`. Desktop and mobile use the same component. No `@ui-sdk/react/menu` import.
- [ ] `SearchForm`: `<form role="search" method="get" action={localizePath("/tools/", locale)}>`; `Input type="search" name="q"`, `aria-label={m.nav__search_label()}`, placeholder `m.nav__search_placeholder()`, and an icon submit `Button` with `aria-label`. Locale comes from `localeFromPathname(useLocation(...))`, so prerender and hydration agree.
- [ ] Tools index route: add `validateSearch` returning `{ q: string }`, read `Route.useSearch()`, filter by case-insensitive `name`, `summary` and `keywords`, render a result count and `m.catalog__empty()` when nothing matches. Keep the existing `head`.
- [ ] `SiteFooter`: `border-t border-border`, `PageContainer`, `m.footer__privacy()` (move/reuse `tool__privacy_note` copy), `Link to="/tools/"`, and a `m.footer__runs_locally()` line. No social links yet.
- [ ] Replace the ad-hoc header/footer markup in `__root.tsx` with these components. Keep one `<h1>` per page (the header wordmark is a link, not a heading).
- [ ] Add keys: `nav__categories`, `nav__search_label`, `nav__search_placeholder`, `footer__privacy`, `footer__runs_locally`.
- [ ] Add `aria-current` behavior to nav links via the router's `activeOptions`/`data-status` already emitted by the localized `Link`.

```bash
bunx --bun shadcn@latest add input -y
rg -n "icon-placeholder|@/registry|@/app|@/ui" src/ui src/components
vp check
bun run check-types
bun run test
bun run build
bun run measure:js -- tools/word-counter
```

**Exit check:** gates green; the `rg` step returns no matches; the build prerenders 16 pages; the measured total is recorded in `PROGRESS.md` (no ceiling yet, baseline comparison).
**Visible check:** on `/`, type `word` in the header search and submit — the browser lands on `/tools/?q=word`, one result (Word Counter); submit empty — all tools return. Click Categories, Tab through all 12 links, Escape/outside click behavior documented; mobile width (375 px) shows no horizontal overflow.

---

### Task 3: Home, category and all-tools pages on the shell

**Delivers:** the three catalogue pages use cards, badges and tokens instead of plain Tailwind.
**Files:** `src/components/home.tsx`, `src/components/tool-list.tsx`, `src/components/category-card.tsx` (new), `src/components/tool-card.tsx` (new), `src/routes/{-$locale}/(catalog)/$category.tsx`, `src/i18n/messages/en.json`.
**Depends on:** Task 2.
**Parallel:** no (shares `en.json`).

- [ ] `CategoryCard`: `Link` wrapper around `Card` (full `CardHeader`/`CardTitle`/`CardDescription`/`CardContent` composition), category name, summary, `Badge variant="secondary"` with `toolsIn(id).length`.
- [ ] `ToolCard`: `Link` wrapper around `Card`; `CardTitle` tool name; `Badge` for `status === "planned"`; `CardDescription` summary; `hover:bg-muted/40` and `focus-visible:ring-2 focus-visible:ring-ring`.
- [ ] `HomePage`: hero `h1` (`text-3xl sm:text-4xl`), lead `text-muted-foreground`, then the category grid. Keep one `h1`.
- [ ] `ToolList`: use `ToolCard`; empty state uses `m.catalog__empty()` in `text-muted-foreground`; no `mt-6` magic at the call sites.
- [ ] Category route: `PageContainer`, category `h1`, summary, count, `ToolList`.
- [ ] All-tools route: result count when `q` is present, `m.catalog__search_count({count})`.
- [ ] Replace `text-neutral-*`/`border-neutral-*` with semantic utilities (`text-muted-foreground`, `border-border`, `bg-card`, `text-card-foreground`).

```bash
bunx --bun shadcn@latest add card badge -y
vp check
bun run check-types
bun run test
bun run build
bun run measure:js -- tools/word-counter
```

**Exit check:** gates green; no raw colour utilities in the three files (`rg -n "neutral-|gray-|zinc-|slate-" src/components` returns none); build still 16 pages.
**Visible check:** `/`, `/text/`, `/tools/`, `/tools/?q=word` in both themes: cards align, hover and `focus-visible` ring are visible, no horizontal overflow at 375 px.

**Checkpoint A (after Task 3):** run all four gates, then `bun run measure:js -- tools/word-counter` (the script exists from Task 1); record totals. Stop for a review of the shell in a browser before the tool page.

---

### Task 4: Tool page layout and the word counter

**Delivers:** one reusable tool page layout — input → options → result, with the privacy note owned by the page — and the first tool moved onto it.
**Files:** `src/components/tool-layout.tsx` (new), `src/routes/{-$locale}/(catalog)/tools/$slug.tsx`, `src/tools/word-counter/index.tsx`, `src/i18n/messages/en.json`.
**Depends on:** Task 3.
**Parallel:** no.

- [ ] `ToolPageHeader({ category, title, summary })`: breadcrumb `Link` to `/$category/`, `h1`, summary in `text-muted-foreground`.
- [ ] `ToolWorkspace`: `flex flex-col gap-6`.
- [ ] `ToolSection({ title, description?, children })`: `section` + `h2` (`text-sm font-medium`) + optional `CardDescription`; used for Input, Options and Result so every future tool shares the rhythm.
- [ ] `ToolResult`: `aria-live="polite"` region around the result section.
- [ ] `$slug.tsx`: `PageContainer` → `ToolPageHeader` → `ToolWorkspace` → `<ClientOnly><Suspense><Widget /></Suspense></ClientOnly>` → privacy note. Keep the loader and `head` untouched.
- [ ] Word counter: replace the raw `<label>/<textarea>` with `Field` + `FieldLabel` + `Textarea` (`id` from `useId`); wrap stats in `ToolSection` + `ToolResult`; stats use `Card`/`CardTitle`/`CardContent` and `tabular-nums`; keep `countText` pure and its test untouched.
- [ ] Add keys: `tool__input_section`, `tool__result_section`.
- [ ] No `useEffect`, no browser API during render; the widget still mounts client-only.

```bash
bunx --bun shadcn@latest add textarea label field separator -y
vp check
bun run check-types
bun run test
bun run build
bun run measure:js -- tools/word-counter
```

**Exit check:** gates green; `word-counter/count.test.ts` still passes; the measured tool page is recorded; no `neutral-`/hex in the two touched UI files.
**Visible check:** `/tools/word-counter/` in both themes: type text, stats update live and are announced (`aria-live`); Tab order is textarea → stats (non-interactive) → footer links; the focus ring is visible on the textarea; 375 px has no overflow.

**Checkpoint B (after Task 4):** all four gates + the measurement; compare against the 125 KB ceiling and record the delta in `PROGRESS.md`. Stop before the remaining components if the shell exceeded the ceiling.

---

### Task 5: 404 page on the shell

**Delivers:** the static 404 uses the same shell, tokens and controls.
**Files:** `src/routes/(site)/404.tsx`, `src/i18n/messages/en.json`.
**Depends on:** Task 4.
**Parallel:** no (shares `en.json`).

- [ ] Use `PageContainer`, `Empty` (or `Card` if `Empty` does not fit the generated API) with `EmptyHeader`/`EmptyTitle`/`EmptyDescription`/`EmptyContent` as the registry defines.
- [ ] Primary action: `Button` rendered through the localized `Link` (`render={<Link to="/tools/" />}` or `asChild` per the generated base; check the `render` prop — ui-sdk base uses `render`).
- [ ] Keep `robots: noindex` and the single `h1` from `m.not_found__title()`.
- [ ] Do not add the 404 path to the sitemap.

```bash
bunx --bun shadcn@latest add empty -y
vp check
bun run check-types
bun run test
bun run build
```

**Exit check:** gates green; `dist/client/404.html` exists and contains the header wordmark plus the browse button.
**Visible check:** open `/404.html` over `bun run preview`; the button navigates to `/tools/`; both themes; keyboard focus ring on the button.

---

### Task 6: Remaining base components and the internal `/design/` proof page

**Delivers:** every base component in the PRD is installed on the UI SDK base, and one noindex page renders them for a browser check without touching the tool-page bundle.
**Files:** `src/ui/{select,slider,switch,tabs,dialog,dropdown-menu,tooltip,toast,progress,scroll-area}.tsx` (CLI), `src/routes/(site)/design.tsx` (new), `vite.config.ts`, `src/i18n/messages/en.json`.
**Depends on:** Task 5.
**Parallel:** no (adds a route and `vite.config.ts`).

- [ ] `bunx --bun shadcn@latest add select slider switch tabs dialog dropdown-menu tooltip toast progress scroll-area -y`
- [ ] Review every added file: replace `icon-placeholder`, `@/registry/…`, `@/app/…` with the correct `#/ui/…` or `lucide-react` import; check `DialogTitle` exists wherever a dialog is used.
- [ ] `src/routes/(site)/design.tsx`: `noindex` head, `PageContainer`, one example of Button, Input, Textarea, Label/Field, Select, Slider, Switch, Tabs, Dialog, DropdownMenu, Tooltip, toast trigger, Card, Badge, Progress, Separator, ScrollArea, Empty. Copy goes through `m.design__*`; it is internal, so short English labels are fine but still `m.*`.
- [ ] Do **not** link `/design/` from the shell; add it explicitly to the `pages` array in `vite.config.ts` as `{ path: "/design/", sitemap: { exclude: true } }`, the same pattern as `/404`. This keeps the frontend rule's sitemap exception explicit and noindex.
- [ ] Confirm the tool page does not reference the design chunk: `rg -n "design" dist/client/tools/word-counter/index.html` returns nothing.

```bash
bunx --bun shadcn@latest add select slider switch tabs dialog dropdown-menu tooltip toast progress scroll-area -y
rg -n "icon-placeholder|@/registry|@/app|@/ui" src/ui src/routes
vp check
bun run check-types
bun run test
bun run build
bun run measure:js -- tools/word-counter
```

**Exit check:** gates green; build prerenders 17 pages (16 + `/design/`); `dist/client/design/index.html` exists; the tool-page measurement is unchanged from Checkpoint B.
**Visible check:** open `/design/` in both themes; keyboard-operate Tabs, Dialog (Escape closes, focus is trapped), DropdownMenu (arrows/Home/End/Escape), Slider (arrows), Switch (Space), Tooltip (focus/hover) and the toast trigger. This is the one page where all base components are seen together.

---

### Task 7: `DESIGN.md`, repeatable budget check and final acceptance

**Delivers:** the root design document the PRD asks for; the final measured acceptance pass with the Task 1 measurement command.
**Files:** `DESIGN.md` (new), `.agents/rules/design-system.md` (status only), `.agents/NOW.md` (status only).
**Depends on:** Task 6.
**Parallel:** no.

- [ ] `DESIGN.md`: source of truth and file map (`src/styles.css`, `src/ui`, `src/lib/theme.ts`); the single accent token and how to change it; palette table with token names + OKLCH values + measured ratios; type scale (`text-xs/sm/base/lg/xl/3xl/4xl` and when each is used); spacing scale; radius; motion (fast 120 ms, base 160 ms, ease-out only, reduced motion honored); light/dark and the no-flash script; tool layout — input → options → result → privacy note, with the `ToolSection` API; do/don't pairs (semantic utilities, no raw colours, no `space-*`, `size-*` for equal dimensions, `render` for triggers); accessibility checklist; budget method and the restated ceiling.
- [ ] Update `.agents/rules/design-system.md` status from "planned" to "ready (P01)" and remove the "until P01 lands, use plain Tailwind" sentence.
- [ ] Update `.agents/NOW.md`: P01 shipped, the new gate, the measured budget, next PRD.
- [ ] Run the acceptance checks below and put the evidence in the final report.

```bash
vp check
bun run check-types
bun run test
bun run build
bun run measure:js -- tools/word-counter --max=125
bun run i18n:check
rg -n --glob 'src/{ui,components,tools,routes}/**/*.tsx' -e '#[0-9a-fA-F]{3,8}\b' -e '\brgba?\(' -e '\bhsla?\('
```

**Exit check:** all commands exit 0 except the colour grep, which must print **no matches**; `bun run measure:js` prints the total and passes the ceiling; `bun run build` reports every page.
**Visible check:** final browser pass on `/`, `/text/`, `/tools/`, `/tools/?q=word`, `/tools/word-counter/`, `/404.html`, `/design/` in System/Light/Dark at 375 px and 1440 px; record the contrast pairs from DevTools (the computed table above is not browser-verified until this step).

## 5. Acceptance criteria → task map

| PRD acceptance                                        | Task       | Evidence                                      |
| ----------------------------------------------------- | ---------- | --------------------------------------------- |
| Every page uses shell + tokens; no raw hex            | 1–5, 7     | route pages touched; colour grep; screenshots |
| Keyboard: tab order, focus ring, UI SDK menus/dialogs | 2, 4, 5, 6 | browser checks; native disclosure documented  |
| Contrast ≥ 4.5:1 text, ≥ 3:1 controls, both themes    | 1, 7       | computed table + DevTools in Task 7           |
| Shared JS under the agreed ceiling                    | 2, 4, 6, 7 | `bun run measure:js`                          |
| `vp check`, `check-types`, `test`, `build`            | every task | gate block                                    |
| `DESIGN.md` at root                                   | 7          | file                                          |

## 6. Risks

- **R1 — 110 KB is already exceeded (confirmed).** The baseline is 117,171 B; 110 KB is 112,640 B. Recommendation: restate to 125 KB decimal. If the owner refuses, P01 ships over budget or a separate baseline-reduction slice is required first.
- **R2 — shadcn CLI and the `#/` alias (unverified).** `#/` exists in both `package.json#imports` and `tsconfig.json#paths`, and Vite resolves it today, but the shadcn CLI may validate alias prefixes. If it rejects `#/ui`, use `@/ui` (already in `tsconfig.json`), run the CLI, then rewrite the generated imports to `#/ui` in one mechanical pass; the folder stays `src/ui`.
- **R3 — registry placeholders.** `dialog`, `dropdown-menu`, `select` and `toast` JSON contain `@/app/(create)/components/icon-placeholder` and `@/registry/…` imports that the CLI must rewrite. The plan checks for them after every `add`; a missed one fails `check-types`.
- **R4 — UI SDK pin.** `0.1.0-beta.24` matches edtech; `0.1.0-beta.25` is current. Do not bump one package without the other and without re-running the `/design/` page.
- **R5 — fonts are OFL-1.1, not on the allowed list.** Default is the system sans/mono stack. Edtech's Inter/JetBrains look is one `@import` + token change after owner approval.
- **R6 — contrast values are computed, not browser-verified.** The OKLCH→sRGB script gives the table above, but anti-aliasing, translucent overlays and `color-mix` can change rendered values. Task 7 closes this in DevTools.
- **R7 — theme hydration.** `suppressHydrationWarning` is required because the inline script writes `class`, `data-theme` and `style.colorScheme` before React. The icon is chosen by CSS (`dark:hidden`), not by state, so server and first client render agree.
- **R8 — native `<details>` is not an ARIA menu.** It is keyboard-operable and compliant with the "never hand-roll an ARIA menu" rule, but it does not close on Escape or outside click. If the owner wants edtech-identical behaviour, importing `dropdown-menu` costs ≈ 11.8 KB gzipped and the restated ceiling becomes ≈ 140 KB.
- **R9 — `/design/` is a new prerendered page.** It is noindex and excluded from the sitemap, but it adds one HTML page and one route chunk. It is never referenced by a tool page; Task 6 verifies that.
- **R10 — search is client-filtered.** `/tools/?q=…` is the same prerendered page for every query; canonical stays `/tools/`. The filter runs after hydration. No SEO duplicate pages.
- **R11 — 20,000-file Cloudflare limit.** 17 pages today; no new assets beyond a few CSS/JS chunks. Re-check `bun run deploy:check` after Task 7 if the coordinator wants it.

## 7. Open questions (owner / coordinator)

- **Q1 — Brand.** The primary colour, wordmark and logo are still owner decisions. This plan defines one neutral system with a single `--brand: oklch(0.52 0.19 264)` token, contrast-checked in both themes. Replace that one line to rebrand.
- **Q2 — Budget restatement.** Approve 125 KB decimal gzipped (measured as in §1) or fund a separate baseline-reduction slice? 110 KB cannot be met by P01.
- **Q3 — OFL-1.1 fonts.** Allowlist `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono`, or keep the system stack? They do not affect the JS ceiling, only page weight and the edtech look.
- **Q4 — Category menu.** Native `<details>` (zero JS, no Escape/outside-click close) or UI SDK `DropdownMenu` (edtech-identical, +≈ 11.8 KB gzip, budget ≈ 140 KB)?
- **Q5 — `/design/` page.** Keep as a permanent noindex proof/documentation page, or remove it after the acceptance pass? The plan assumes keep.
