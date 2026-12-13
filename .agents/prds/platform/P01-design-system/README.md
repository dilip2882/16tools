# P01: Design system

Status: ready · Area: platform · Updated: 2026-12-13

## Why

Five hundred tools need one consistent, accessible look and one set of controls (file drop, sliders, selects, tabs, dialogs, toasts). The owner's edtech repo already runs UI SDK + shadcn in the `ui-sdk-mira` style; reuse that foundation and its skills.

## Scope

- Install `@ui-sdk/core` + `@ui-sdk/react` (pinned) and set up shadcn (`components.json`, style `ui-sdk-mira`, aliases into `src/ui/`, `iconLibrary: lucide`). Reference: `C:\Users\patel\Desktop\personal\edtech\apps\web\components.json` and `edtech/packages/ui` (read-only).
- Tokens in `src/styles.css`: semantic colours (background, foreground, muted, border, primary, accent, destructive, success), radius, spacing; light + dark via `prefers-color-scheme` and a toggle (no flash: class set before paint).
- Base components through the shadcn CLI: button, input, textarea, label, select, slider, switch, tabs, dialog, dropdown-menu, tooltip, toast/sonner, card, badge, progress, separator, scroll-area.
- App shell: header (logo, search entry point, category menu), footer (privacy note, links), category and tool page layouts replacing today's plain Tailwind.
- A `DESIGN.md` at the root describing the palette, type scale, spacing, and the tool layout (input → options → result).

## Acceptance criteria

- Every page (home, category, all tools, tool, 404) uses the shell and tokens; no raw hex in components.
- Keyboard: tab order, focus ring visible, menus and dialogs from UI SDK.
- Contrast ≥ 4.5:1 text, ≥ 3:1 controls, in both themes (checked in a browser).
- Shared JS on a tool page stays under ~110 KB gzipped (measure `dist/client/assets`).
- `vp check`, `bun run check-types`, `bun run test`, `bun run build` pass.

## Out of scope

Tool-specific widgets (they come with their engines); i18n.

## Open questions

- Brand: name styling, logo, primary colour (owner).
