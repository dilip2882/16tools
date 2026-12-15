# P03: Page structure for home, tool and category pages

Status: draft (2026-12-15). Owner asked for it after comparing our pages with OpenJellyKit's.

## Problem

The owner's verdict on the live site: the home page is basic and the tool pages look bad. The complaint is **structure and layout, not theme**: our quiet monochrome look ([DESIGN.md](../../../../DESIGN.md), [mockup-v2](../P01-design-system/mockup-v2.html)) stays. What is missing is what OpenJellyKit's pages do with the same content:

| Today (16tools)                                               | What the better structure does                                                            |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Home is a single list of 12 categories                        | A hero that says what the site is, one "drop anything" entry, category grid, popular tools |
| No way in from a file: you must know which tool to open       | Drop or paste any file on the home page and get the tools that open it                    |
| Top bar is empty apart from search at the far right           | Search in the middle, and "Open a file", Favorites, Recent next to it                    |
| Tool title is 20 px, body 14 px; the page reads as cramped    | A clear H1, 16–17 px body copy, room between sections                                     |
| FAQ is a flat list; related tools have a blank indent         | FAQ as an accordion (`<details>`, no JS); related tools as a sticky rail with descriptions |
| No favorites, no recent tools, no footer                      | Star a tool; recent tools on home; a footer with about, licences and privacy             |

## Decisions

- **Keep the sidebar** on desktop (owner: "maybe we can keep sidebar"). Below 1024 px it stays a drawer.
- **Keep the theme.** Colour stays a category dot and one primary button. No tinted icon tiles (owner rejected them as "AI slop", 2026-12-13). Category cells use the monochrome line icon we already have.
- **Port, don't copy copy.** Structure and logic come from OpenJellyKit (MIT, `.internal/reference/openjellykit/src/site/`: `HomeHero`, `FileLauncher`, `FileLayer`, `file-inbox`, `file-delivery`, `PinnedTools`, `SavedPages`, `ToolPage`, `Faq`, `SiteFooter`, `user-data`). Every visible sentence is our own ([catalog rule](../../../rules/catalog.md)).
- **Budget.** Shared JS on a tool page stays under the 128,000 B gate (114,061 B on 2026-12-15). The file launcher, palette and anything after a click load lazily; the home grid, popular tools, FAQ and footer are prerendered HTML.

## Scroll and feel

Owner (2026-12-15): the whole page should scroll "the best way", with the feel of Canva and the Play Store. That is about how the page moves, not colour. Direction until the research note lands ([2026-12-15 scroll and layout patterns](../../../research/2026-12-15-scroll-and-layout-patterns.md); its "Recommendation for 16tools" section is the build reference: solid top bar (no blur), `overscroll-behavior-x` only on shelves, shelf arrows only for fine pointers, no page-level snap, `content-visibility` only on long category lists):

- The window scrolls (one scrollbar, native momentum, Back restores position). No inner scroll panes except carousels and the sidebar.
- Desktop sidebar stays put; the top bar with search is sticky and gains a hairline once the page has scrolled.
- Home rows that list tools (popular, recent, favourites, "for this file") become horizontal shelves with scroll-snap, a peek of the next card, arrow buttons on desktop and swipe on touch; categories stay a grid.
- A sticky chip row of categories under the top bar on home and category pages, scrolling sideways with faded edges.
- Headings get `scroll-margin-top` for the sticky bar; `scrollbar-gutter: stable` so pages don't shift; motion respects `prefers-reduced-motion`.
- CSS first: sticky, scroll-snap and fades cost no JS.

## Page structure

### Shell (every page)

- Sidebar: brand, Home, All tools, Favorites, Recent, the 12 categories with counts, the privacy line.
- Top bar: search field centred (opens the palette, Ctrl K), then "Open a file", theme toggle. The empty band goes away.
- Footer: one hairline row: about, how it works, licences, source, privacy statement.

### Home `/`

1. **Hero**: one-line fact strip (tools, categories, 0 uploads, 0 accounts), an H1 in our words, one sentence under it.
2. **Drop anything**: a drop zone with "Choose a file" and "Paste", the kinds it understands as small mono chips, the privacy line. Dropping or pasting shows the matching tools (from `file-routes.json`); choosing one opens it with the file already loaded.
3. **Search**: a large field under the drop zone that filters all tools in place.
4. **Your tools**: Favorites and Recent, client-only, hidden when empty.
5. **Browse by category**: a 4-column grid (2 on tablet, 1 on phone): line icon, name, count, one-line description.
6. **Popular tools**: 6–9 cards, name and one-line description, chosen in `src/catalog/`.
7. **Footer.**

### Tool page `/tools/<slug>/`

1. Breadcrumb, H1, one-line description, then actions: favourite star, copy link. Privacy line.
2. The tool, full width of the content column.
3. Below it, two columns on desktop:
   - main: intro, **How it works** (numbered circles), **Questions** (accordion), limits;
   - rail (sticky): related tools with a dot, name and two-line description; "All <category> tools".
4. Footer.

### Category page `/<category>/`

Same frame: H1, description, the tool list as cards (name + description), related categories.

## Acceptance

- Home and a tool page match the approved mockup ([mockup.html](mockup.html)) at 1440, 1024 and 390 px wide, light and dark.
- A PNG dropped on home lists image tools first; picking "Image Compressor" opens it with the PNG loaded, no second pick.
- Shared JS on `/tools/word-counter/` ≤ 128,000 B; home ≤ 128,000 B.
- Prerendered HTML of every page still has the H1, description, how-it-works and FAQ text (SEO).
- `vp check`, `bun run check-types`, full `vp test`, and the headless smoke (hydration, typing, client navigation) pass.

## Plan

[PLAN.md](PLAN.md)
