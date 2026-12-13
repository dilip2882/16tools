# M — UI component sources: which registry for which component

**Question this supports:** P01 design system (and all later tool UIs). Given our foundation is `ui-sdk-mira` (`@ui-sdk/core` + `@ui-sdk/react` 0.1.0-beta.24, shadcn CLI 4.24.1), which component sources give the best quality for the quiet, near-monochrome feel in `mockup-v2.html`, and which component should come from where?

**Pinned versions (re-verify before acting):** `@ui-sdk/core`/`@ui-sdk/react` 0.1.0-beta.24, `shadcn` 4.24.1, `cn` 0.5.2, `class-variance-authority` 0.7.1, `lucide-react` 1.91.0, `tailwindcss` 4.1.18, React 19.2. Constraint: shared JS ≤ 128,000 B gzip on a tool page; no second primitive library.

## Recommendation in one line

**Every primitive comes from the `ui-sdk-mira` registry via the shadcn CLI; ReUI / coss / Kibo are MIT reference material we copy patterns from and rebuild on `@ui-sdk/react`; Base UI / Ark UI / Radix are never added as runtime deps; cmdk and sonner stay out; editors are Shiki (display) + CodeMirror 6 (editable), never Monaco.**

## Source scorecard

| Source                                                                 | Licence (verified)                            | Installs via shadcn CLI registry?                                                     | Primitive layer                                                                                         | Maintenance                                            | Notes                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| shadcn/ui official (`ui.shadcn.com`)                                   | MIT (shadcn repo) [^shadcn]                   | Yes — bare names (`button`, `dialog`)                                                 | Whatever your `components.json` style maps to (`ui-sdk-mira` → `@ui-sdk/react`)                         | Very active                                            | Canonical; our `components.json` style is `ui-sdk-mira`, so `shadcn add button` emits ui-sdk-mira code.                                                                                                                  |
| ui-sdk-mira registry (`ui.shadcn.com/r/styles/ui-sdk-mira/index.json`) | Apache-2.0 (`@ui-sdk/*`) [^uisdk]             | Yes — style-scoped registry                                                           | `@ui-sdk/react/*` (headless behaviours)                                                                 | Active (beta.24 pinned)                                | Our foundation; verified every requested component returns 200 [^plan §0]. Toast is `@ui-sdk/react/toast`, not sonner.                                                                                                   |
| ReUI (`reui.io`)                                                       | MIT (github.com/keenthemes/reui) [^reui-gh]   | Yes — `@reui/<name>` namespace after adding registry to `components.json` [^reui-reg] | **Base UI or Radix** depending on `{base}` in style (`base`/`radix`) [^reui-reg]                        | Active (v2.9.0, 4.4k stars) [^reui-reg]                | 1,265+ free components + 669 Pro blocks; free `c-*` examples; paid blocks need a licence key. **Cannot install on `ui-sdk-mira`** — different primitive layer → second foundation. Use as MIT reference + copy patterns. |
| Origin UI / coss.com (`cosscom/ui`)                                    | MIT [^coss-lic]                               | Yes — shadcn registry (606 items) [^coss-reg]                                         | **Base UI** (coss ui) [^coss-reg]; Origin UI (legacy) was Radix-based, now "limited support" [^coss-gh] | Active (Cal.com design system)                         | Good patterns (property panels, filters, data display). Same primitive-layer conflict as ReUI.                                                                                                                           |
| Kibo UI (`kibo-ui.com`)                                                | MIT (github.com/shadcnblocks/kibo) [^kibo-gh] | Yes — shadcn registry                                                                 | **Radix** (shadcn/ui primitives) [^kibo-gh]                                                             | Active-ish (4k stars, last push 2026-05-04) [^kibo-gh] | 41 components incl. Color Picker, QR Code, Image Zoom, Code Block, Table. Good reference for advanced/stateful components.                                                                                               |
| Base UI (`@base-ui-components/react`)                                  | MIT [^baseui]                                 | No (npm package, headless primitives)                                                 | Itself                                                                                                  | Active (MUI)                                           | Competes with `@ui-sdk/react`; mixing duplicates bundle + two ARIA models. Avoid as runtime dep.                                                                                                                         |
| Ark UI (`@ark-ui/react`)                                               | MIT [^arkui]                                  | No (npm package)                                                                      | Itself                                                                                                  | Active (Chakra)                                        | Same conflict as Base UI; studied for patterns only.                                                                                                                                                                     |
| Tremor (`@tremor/react`)                                               | Apache-2.0 [^tremor]                          | No (npm package)                                                                      | Recharts/Tailwind                                                                                       | Active                                                 | Data display (charts, KPIs). Heavy (Recharts). Use only for the few data-tool dashboards that need charts; prefer native SVG for simple bars.                                                                            |
| cmdk                                                                   | MIT (cmdk)                                    | No (npm package)                                                                      | Itself                                                                                                  | Active                                                 | React-only command palette. **Not needed**: `ui-sdk-mira` ships `Command` (`@ui-sdk/react` command) [^uisdk-cmd]; plan uses ui-sdk dialog + command.                                                                     |
| Sonner                                                                 | MIT [^sonner]                                 | No                                                                                    | Itself                                                                                                  | Active                                                 | **Stays out**: `ui-sdk-mira` toast is `@ui-sdk/react/toast` [^plan §3].                                                                                                                                                  |
| react-dropzone                                                         | MIT [^rdz]                                    | No                                                                                    | Itself                                                                                                  | Active                                                 | 355 KB unpacked. Native `<input type="file">` + drag handlers are zero-dep; prefer native given the 128 KB ceiling.                                                                                                      |
| CodeMirror 6 (`codemirror` + `@codemirror/*`)                          | MIT [^cm]                                     | No                                                                                    | Itself                                                                                                  | Active                                                 | Modular editor; ~1.3 MB unpacked for `@codemirror/view`. Use only when editing is required.                                                                                                                              |
| Monaco (`monaco-editor`)                                               | MIT [^monaco]                                 | No                                                                                    | Itself                                                                                                  | Active (Microsoft)                                     | 80 MB unpacked — far too heavy for a static site. Avoid.                                                                                                                                                                 |
| Shiki (`shiki`)                                                        | MIT [^shiki]                                  | No                                                                                    | Itself                                                                                                  | Active                                                 | 602 KB unpacked; tree-shakeable langs/themes. Best for read-only syntax-highlighted code display.                                                                                                                        |

## Component → recommended source

Install base: `bunx --bun shadcn@4.24.1 add <name> -y` (pinned CLI). For ReUI items, first add the namespace to `components.json` (`"registries": { "@reui": "https://reui.io/r/{style}/{name}.json" }`) then `bunx --bun shadcn@4.24.1 add @reui/<name> -y` — but only after confirming the item's base matches (it won't, on `ui-sdk-mira`; see risks).

| Component needed now            | Recommended source                                                                  | Why                                                                                                                              | Install command                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| button                          | ui-sdk-mira                                                                         | Foundation primitive; variants via cva; already in plan Task 1a                                                                  | `bunx --bun shadcn@4.24.1 add button -y`                                              |
| input                           | ui-sdk-mira                                                                         | Foundation; `--input` token for 3:1 edge                                                                                         | `... add input -y`                                                                    |
| textarea                        | ui-sdk-mira                                                                         | Foundation                                                                                                                       | `... add textarea -y`                                                                 |
| select                          | ui-sdk-mira                                                                         | Headless select with keyboard/ARIA; never hand-roll listbox                                                                      | `... add select -y`                                                                   |
| slider                          | ui-sdk-mira                                                                         | Headless slider                                                                                                                  | `... add slider -y`                                                                   |
| switch                          | ui-sdk-mira                                                                         | Headless switch                                                                                                                  | `... add switch -y`                                                                   |
| tabs                            | ui-sdk-mira                                                                         | Headless tabs                                                                                                                    | `... add tabs -y`                                                                     |
| dialog                          | ui-sdk-mira                                                                         | Headless dialog (focus trap, Escape)                                                                                             | `... add dialog -y`                                                                   |
| dropdown menu                   | ui-sdk-mira (or native `<details>` per plan R8)                                     | Plan uses native `<details>` to save ~11.8 KB; ui-sdk dropdown-menu available if owner wants edtech behaviour                    | `... add dropdown-menu -y` (only if Q4 = UI SDK)                                      |
| tooltip                         | ui-sdk-mira                                                                         | Headless tooltip                                                                                                                 | `... add tooltip -y`                                                                  |
| toast                           | ui-sdk-mira (`@ui-sdk/react/toast`)                                                 | Plan explicitly keeps sonner out                                                                                                 | `... add toast -y`                                                                    |
| progress                        | ui-sdk-mira                                                                         | Foundation                                                                                                                       | `... add progress -y`                                                                 |
| scroll-area                     | ui-sdk-mira                                                                         | Foundation                                                                                                                       | `... add scroll-area -y`                                                              |
| badge / tag                     | ui-sdk-mira                                                                         | cva variants; outlined tag per mockup                                                                                            | `... add badge -y`                                                                    |
| empty state                     | ui-sdk-mira (`empty`)                                                               | Foundation; used by 404                                                                                                          | `... add empty -y`                                                                    |
| sidebar                         | **Hand-written** in `src/components/shell/` (plan R2.3)                             | Plan: 232 px sidebar on canvas; ui-sdk has no sidebar primitive; ReUI sidebar is Radix-based → rebuild                           | n/a (hand-written; uses button + lucide)                                              |
| breadcrumb                      | **Hand-written** (plan R2.1 top bar)                                                | ui-sdk has no breadcrumb; trivial `<nav>` + links; ReUI breadcrumb is reference only                                             | n/a                                                                                   |
| command palette (Ctrl K)        | ui-sdk-mira `command` + `dialog`, lazy-loaded                                       | Plan: ui-sdk dialog + command from registry; no cmdk dep                                                                         | `... add command dialog -y`                                                           |
| sheet / drawer (mobile nav)     | ui-sdk-mira `sheet` (or `drawer`)                                                   | Plan: lazy-loaded Sheet/Drawer on first click                                                                                    | `... add sheet -y`                                                                    |
| kbd                             | **Hand-written** `<kbd>` styled with tokens                                         | No primitive needed; mockup shows kbd hints                                                                                      | n/a (Tailwind + `--muted`)                                                            |
| file dropzone                   | **Native** `<input type="file">` + drag handlers (rebuild ReUI file-upload pattern) | react-dropzone is 355 KB unpacked; native is zero-dep; budget. ReUI file-upload is MIT reference                                 | n/a (optional `react-dropzone` only if multi-file preview needed)                     |
| data table (data tools)         | **Rebuild** ReUI data-grid pattern on ui-sdk-mira `table` + sorting logic           | ReUI data-grid is Radix-based (can't install); Kibo Table is reference; shadcn data-table is a guide not a component [^adminlte] | Copy ReUI data-grid source (MIT) → rewrite imports to `#/ui/*`                        |
| code block / editor (dev tools) | **Shiki** for read-only highlighting; **CodeMirror 6** only where editing is needed | Monaco is 80 MB unpacked; Shiki 602 KB unpacked (tree-shake langs); CodeMirror modular. All MIT.                                 | `bun add --exact shiki@4.6.1` (display) / `codemirror@6.0.2` + `@codemirror/*` (edit) |

## Patterns worth copying (with links)

Quiet productivity feel (Linear / Google Workspace): hairline lists, property panels, action bars, filter chips, grouped lists, command palette, kbd hints.

- ReUI **Filters** + **Data Grid** patterns (MIT, free `c-*` examples): property-list rows, filter chips, grouped lists — https://reui.io/docs/components/base/filters , https://reui.io/docs/components/base/data-grid
- ReUI **Code Block** (MIT): read-only code display with copy button — https://reui.io/docs/components/base/code-block
- ReUI **File Upload** (MIT): dropzone + file list — https://reui.io/docs/components/base/file-upload
- ReUI **Frame** (MIT): property panel container — https://reui.io/docs/components/base/frame
- coss ui **Particles** (MIT, Base UI): command palette, property panels, data display — https://coss.com/ui (registry: https://registry.directory/cosscom/coss/ui)
- Kibo UI **Code Block**, **Table**, **Color Picker** (MIT): https://www.kibo-ui.com/
- shadcn/ui **data-table guide** (not a component): https://ui.shadcn.com/docs/components/data-table
- cmdk **command palette** reference (MIT): https://cmdk.paco.me/ (we use ui-sdk `Command` instead)
- ui-sdk **Command** docs: https://ui-sdk.dev/docs/react/components/command
- ui-sdk **rendering / SSR / RTL** guarantees: https://ui-sdk.dev/docs (installed docs in `node_modules/@ui-sdk/react/docs`)

## Risks of mixing registries

1. **Second primitive layer (bundle + duplication).** ReUI/coss/Kibo are built on Radix or Base UI. Installing them on top of `ui-sdk-mira` (which is `@ui-sdk/react`) pulls a second headless library, doubling popup/dialog/menu code and breaking the 128 KB ceiling. Mitigation: copy source (MIT) and rewrite imports to `#/ui/*` + `@ui-sdk/react/*`; never `shadcn add @reui/...` blindly.
2. **Token mismatch.** ReUI/coss components reference Radix/Base-UI data attributes and their own CSS variables; our tokens (`--canvas`, `--panel`, `--sel`, `--input`, OKLCH) won't apply without edits. Rebuild against our tokens.
3. **A11y model divergence.** Two ARIA implementations (ui-sdk behaviours vs Radix/Base) in one app → inconsistent keyboard/focus behaviour. Pick one (we picked ui-sdk).
4. **Maintenance drift.** ReUI free `c-*` examples are MIT but ReUI Pro blocks need a licence key; coss Origin UI is "limited support". Prefer copying free MIT code only; track upstream changes manually.
5. **SSR/hydration on prerendered static HTML.** ui-sdk components are hydration-safe with `suppressHydrationWarning` + inline theme script (plan R2.3 #1). Radix/Base primitives brought in via copied code must be checked for `useId`/portal hydration; test on `/design-system/`.
6. **Licence notices.** All copied code keeps its original notice in `THIRD_PARTY_NOTICES.md` (owner decision 2026-12-13). GPL/AGPL not present here (all MIT/Apache-2.0).
7. **Bundle budget.** Recharts (Tremor) and Monaco are the biggest risks; gate every addition with `bun run measure:js`.

## Sources

[^shadcn]: shadcn/ui — https://ui.shadcn.com (MIT, repo https://github.com/shadcn-ui/ui)

[^uisdk]: ui-sdk — https://ui-sdk.dev ; `@ui-sdk/react` 0.1.0-beta.24, Apache-2.0 (npm view)

[^uisdk-cmd]: ui-sdk Command — https://ui-sdk.dev/docs/react/components/command

[^reui-reg]: ReUI registry docs — https://reui.io/docs/registry

[^reui-gh]: ReUI GitHub — https://github.com/keenthemes/reui (MIT, 4.4k stars)

[^coss-lic]: cosscom/ui LICENSE — https://raw.githubusercontent.com/cosscom/ui/main/LICENSE (MIT)

[^coss-reg]: coss registry — https://registry.directory/cosscom/coss/ui ; https://coss.com/ui

[^coss-gh]: cosscom/ui README — https://github.com/cosscom/ui (Origin UI "limited support")

[^kibo-gh]: Kibo UI — https://github.com/shadcnblocks/kibo (MIT, 4k stars, pushed 2026-05-04)

[^baseui]: @base-ui-components/react — npm view (MIT, 1.0.0-rc.0)

[^arkui]: @ark-ui/react — npm view (MIT, 5.40.3)

[^tremor]: @tremor/react — npm view (Apache 2.0, 3.18.7)

[^sonner]: sonner — npm view (MIT, 2.0.8)

[^rdz]: react-dropzone — npm view (MIT, 20.2.2, 355 KB unpacked)

[^cm]: codemirror — npm view (MIT, 6.0.2); @codemirror/view (MIT, 6.44.3, 1.28 MB unpacked)

[^monaco]: monaco-editor — npm view (MIT, 0.58.0, 80 MB unpacked)

[^shiki]: shiki — npm view (MIT, 4.6.1, 602 KB unpacked)

[^plan]: P01 plan §0/§3 — `.agents/prds/platform/P01-design-system/PLAN.md`

[^adminlte]: shadcn data-table is a guide, not a component — https://adminlte.io/blog/shadcn-ui-data-table-templates/
