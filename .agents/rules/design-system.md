# Design system

**Status: ready (P01).** [`DESIGN.md`](../../DESIGN.md) is the reference: tokens, measured contrast, type, motion, the tool layout and the budget. Tool UI is the ported OpenJellyKit kit in `src/ui/` and `src/shells/`; the site shell is `src/components/`.

## Decisions

- **One component foundation: UI SDK** (`@ui-sdk/core`, `@ui-sdk/react`) with shadcn components in the **`ui-sdk-mira`** style, the same setup as the owner's edtech repo. Components live in `src/ui/`. Read the [ui-sdk skill](../skills/ui-sdk/SKILL.md) and the [shadcn skill](../skills/shadcn/SKILL.md) before building UI.
- **Semantic tokens** (CSS variables) for colour, radius, spacing and motion; light and dark from the start. No raw hex in components.
- **Icons:** `lucide-react` inside tools; plain SVG or CSS-mask icons in the site shell (the lucide runtime does not fit the shared-JS budget).
- **Ready-made UI first:** check ui-sdk.dev, paneloui.com and reui.io for a layout before building one; ReUI blocks are _rebuilt_ on our components, never installed (they bring a second foundation).

## Must

- Every control is named, keyboard-operable and has a visible focus ring; text contrast ≥ 4.5:1, control edges ≥ 3:1 (`bun run contrast` after any token change).
- `@layer ui-sdk;` at the top of `src/styles.css`, above `@import "tailwindcss"`.
- Never hand-roll a `role="listbox|menu|dialog|tablist|slider|switch"` widget when UI SDK ships it.
- Tool UIs share one layout: input area, options, result/download, and the "runs in your browser" note (the tool page template owns the last part).
