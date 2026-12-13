# Design system

**Status: planned (PRD P01).** Until P01 lands, use plain Tailwind utilities with the neutral palette, as the current pages do.

## Decisions

- **One component foundation: UI SDK** (`@ui-sdk/core`, `@ui-sdk/react`) with shadcn components in the **`ui-sdk-mira`** style, the same setup as the owner's edtech repo. Components live in `src/ui/`. Read the [ui-sdk skill](../skills/ui-sdk/SKILL.md) and the [shadcn skill](../skills/shadcn/SKILL.md) before building UI.
- **Semantic tokens** (CSS variables) for colour, radius, spacing and motion; light and dark from the start. No raw hex in components.
- **Icons:** `lucide-react`.
- **Ready-made UI first:** check ui-sdk.dev, paneloui.com and reui.io for a layout before building one; ReUI blocks are _rebuilt_ on our components, never installed (they bring a second foundation).

## Must

- Every control is named, keyboard-operable and has a visible focus ring; text contrast ≥ 4.5:1, control edges ≥ 3:1.
- `@layer ui-sdk;` at the top of `src/styles.css`, above `@import "tailwindcss"`.
- Never hand-roll a `role="listbox|menu|dialog|tablist|slider|switch"` widget when UI SDK ships it.
- Tool UIs share one layout: input area, options, result/download, and the "runs in your browser" note (the tool page template owns the last part).
