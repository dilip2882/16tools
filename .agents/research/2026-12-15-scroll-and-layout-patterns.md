# Scroll and layout patterns for catalogue sites: what to copy for home, category and tool pages

Date: 2026-12-15
Question: which layout and scroll behaviours make big tool catalogues feel like Canva / Google Play while staying a static, CSS-first site with a small JS budget? Informs [P03-pages](../prds/platform/P03-pages/README.md).
Method: live public pages fetched 2026-12-15 (snapshot; JS-only pages that did not render are marked unverified), official design docs (Material 3 via developer.android.com / material-web.dev, Apple HIG) and primary web platform docs (MDN, web.dev, Chrome for Developers). Browser versions are from MDN browser-compat-data fetched 2026-12-15: **re-verify before relying on a version number**.

## 1. What the catalogue sites do

### Canva (home, templates)

- Home is a centred hero: an H1 question ("What will you Canva today?"), one supporting sentence, then **titled horizontal shelves** ("Tools to power your best work", "Templates for absolutely anything") where each shelf has a heading and an "Explore …" link. [canva.com](https://www.canva.com/)
- The templates page and Canva's `robots`/client check returned no useful text to the fetcher, so template-grid details are **unverified**; the home page is the evidence used here.

### Google Play Store web + Material 3

- Play Store web is a stack of **titled horizontal shelves** of app cards ("XR", "Make new connections", "Popular apps", "Social networking"), each card a compact tile with icon, name, rating; detail pages are a separate vertical flow. [play.google.com/store/apps](https://play.google.com/store/apps)
- Material 3 defines four carousel layouts: **multi-browse** (several differently sized items), **uncontained** (fixed-size items that flow past the screen edge), **hero** (one large item plus a peek of the next), **full-screen**. Multi-browse is recommended "for browsing many items at once"; hero "provides a peek of what's next". [Compose carousel](https://developer.android.com/develop/ui/compose/components/carousel)
- Material's own carousel example uses `preferredItemWidth = 186dp`, `itemSpacing = 8dp`, `contentPadding = 16dp`, and the screenshot shows the last item clipped at the edge — a built-in peek. [Compose carousel](https://developer.android.com/develop/ui/compose/components/carousel)
- **Chips**: filter chips refine a set of options and carry a selected state; chips always live in a set (`<md-chip-set>`), and M3 Expressive filter chips add a leading check icon when selected plus corner morphing (12dp → fully rounded). Selection is therefore not signalled by colour alone. [Compose chip](https://developer.android.com/develop/ui/compose/components/chip), [Material Web chips](https://material-web.dev/components/chip/)
- **Top app bar scroll behaviour**: three models — `pinned` (stays put), `enterAlways` (collapses when scrolling down, expands as soon as you scroll up), `exitUntilCollapsed` (stays collapsed until you scroll back to the top). [Compose app bars](https://developer.android.com/develop/ui/compose/components/app-bars)
- **Lists**: continuous vertical indexes of text and images; a list item carries a headline, optional supporting text, and optional leading image (56px in the Material Web tokens) or avatar (40px). [Material Web lists](https://material-web.dev/components/list/)

### Apple App Store web + Apple HIG

- App Store web charts is a **ranked vertical list** (number, icon, name, one-line subtitle) rather than a wall of cards. [apps.apple.com/us/charts/iphone](https://apps.apple.com/us/charts/iphone)
- HIG scroll views: "displaying partial content at the edge of a view indicates that there's more content in that direction"; "Avoid putting a scroll view inside another scroll view with the same orientation… it's alright to place a horizontal scroll view inside a vertical scroll view"; support default gestures and keyboard shortcuts; auto-scroll only as much as needed to keep context. [HIG scroll views](https://developer.apple.com/design/human-interface-guidelines/scroll-views)
- HIG lists: keep item text succinct so rows scan and do not wrap heavily; if each item has a lot of text, show titles only and reveal detail on selection. [HIG lists and tables](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables)
- HIG sidebars: require vertical and horizontal space; when space is limited use a compact control; keep to at most two levels of hierarchy and let people hide the sidebar. [HIG sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars)
- HIG search: if search matters, give it a primary position and one clearly identified location. [HIG searching](https://developer.apple.com/design/human-interface-guidelines/searching)

### Figma Community, Notion templates, Vercel templates, Raycast Store, Linear

- **Figma Community** is a client-rendered page; the fetched HTML only exposed the page title ("Discover community-made templates, plugins, and widgets"), so its layout is **unverified** here. [figma.com/community](https://www.figma.com/community)
- **Notion templates** opens with a horizontal filter-chip row (Templates / Agents / AI skills / "3 more"), then curated horizontal shelves with counts ("Student Life — 8,172 templates", "Top creator"), category tiles ("Top categories" with counts), creator cards and a large footer sitemap. Curated shelves sit above the exhaustive category list. [notion.com/templates](https://www.notion.com/templates)
- **Vercel templates** is a dense, filterable directory: title + one line, then hundreds of uniform template cards (name + one-sentence description), no shelf carousels. Text fetch returned 496 lines of templates. [vercel.com/templates](https://vercel.com/templates)
- **Raycast Store** leads with a centred search ("Search… ⌘K") inside a top nav, a **Featured** 3-up card row, then filter tabs (All / Extensions / Recent / Popular) above a vertical store list with name, description and install counts. [raycast.com/store](https://www.raycast.com/store)
- **Linear** marketing pages are slow vertical narrative: short hero, numbered/feature sections, quotes, closing CTA. Useful for spacing and section rhythm, not for catalogue navigation. [linear.app](https://linear.app/)

### Tool sites: OpenJellyKit, TinyWow, Smallpdf, iLovePDF

- **OpenJellyKit home** (live 2026-12-15): top bar with search, "Open a file", Favorites, Recent; hero fact strip ("845 free tools · 12 categories · 0 uploads · 0 ads"), H1 "Every small tool, on your device.", one sentence; **drop zone** ("Drop anything / Drop it here / Choose a file / Paste") with file-type chips and a privacy line; **Browse by category** grid (line icon, name, count, one-line description); **Popular tools** cards with name + multi-line description; privacy/offline/open-source sections; category table; home FAQ; large footer; global "drop anywhere" overlay. [openjellykit.com](https://openjellykit.com/)
- **OpenJellyKit tool page** (`/pdf/merge-pdf/`): breadcrumb, H1, summary, small status chips ("Runs on your device", "Loads an engine on first use"), Share/Favorite actions, tool area, About, **How it works** numbered steps, **Questions** (FAQ), privacy note, **Related tools** (dot + name + two-line description each) and "All pdf & documents tools", footer. [openjellykit.com/pdf/merge-pdf](https://www.openjellykit.com/pdf/merge-pdf/)
- **TinyWow** home is the opposite extreme: mega-directory sections per category (AI tools row, "Featured tools" 4-card row, dense "Other … tools" link grid, "All X Tools"). Dense, but hard to scan; the useful idea is featured vs. rest separation. [tinywow.com](https://tinywow.com/)
- **Smallpdf home**: nav, hero ("We make PDF easy."), dominant CTA, "Most Popular PDF Tools" 6 cards, "See All PDF Tools", then feature sections and a mega-footer; tool page puts breadcrumb → H1 → drop zone above the fold, with How-to, FAQ, articles and related tool lists far below. [smallpdf.com](https://smallpdf.com/), [smallpdf.com/merge-pdf](https://smallpdf.com/merge-pdf)
- **iLovePDF home**: H1, one sentence, **category filter chips** (All / Workflows / Organize PDF / Optimize PDF / Convert PDF / Edit PDF / PDF Security / PDF Intelligence) directly above a uniform grid of tool cards (title + one-sentence description). Tool page is title → subtitle → upload drop zone, nothing else above the fold. [ilovepdf.com](https://www.ilovepdf.com/), [ilovepdf.com/merge_pdf](https://www.ilovepdf.com/merge_pdf)

### Pattern summary

| Pattern                   | Where it wins                                   | Scroll behaviour                                                                                | Notes                                                  |
| ------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Titled horizontal shelves | Canva, Play Store, Notion, OpenJellyKit popular | Horizontal native scroll, snap to card start, next-card peek; arrows on desktop, swipe on touch | Keeps home short while exposing breadth                |
| Sticky chip row           | iLovePDF, Notion, Play Store category tabs      | Sticks under the top bar; scrolls sideways when it overflows                                    | Active state needs non-colour cue                      |
| Category grid             | OpenJellyKit, Notion categories, iLovePDF cards | Normal vertical flow, no snapping                                                               | Grid for the 12 fixed categories; cards for tool lists |
| Drop-a-file hero          | OpenJellyKit, iLovePDF, Smallpdf                | Above the fold, static                                                                          | The one action the site exists for                     |
| Long-form tool page       | OpenJellyKit, Smallpdf                          | Normal vertical scroll; optional sticky related rail on desktop                                 | Tool first, explanation after                          |

## 2. CSS mechanics, gotchas and support

| Mechanism                                                                | Behaviour / gotcha                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Support (MDN BCD, 2026-12-15)                                                                                                                                                                                                                                                                                                                   | Verdict for 16tools                                                                                                  |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `scroll-snap-type: x mandatory` + `scroll-snap-align: start` on children | Native, compositor-driven snapping, no JS; snap also applies after programmatic scroll. Avoid mandatory where snap points are far apart; web.dev recommends `proximity` there. `scroll-snap-stop: always` makes each gesture stop at one card.                                                                                                                                                                                                                                          | Snap type/align Baseline widely available since April 2022; `scroll-snap-stop` Chrome 75 / Firefox 103 / Safari 15. ([MDN scroll-snap-type](https://developer.mozilla.org/en-US/docs/Web/CSS/scroll-snap-type), [web.dev](https://web.dev/articles/css-scroll-snap))                                                                            | Yes on horizontal shelves only (`x mandatory` with evenly sized cards). Never `y` snap on the page.                  |
| `scroll-padding` (container) vs `scroll-margin-top` (target)             | Both affect **all** scroll operations, including `scrollIntoView()` and anchor jumps, not just snap. Put `scroll-padding-top` on `html` for the sticky bar + chip row; put `scroll-margin-top` on headings/sections targeted by `#hash`. For shelves, `scroll-padding-inline` keeps the first/last card aligned to the content edge.                                                                                                                                                    | Baseline widely available since April 2021 (Chrome 69, Firefox 68, Safari 14.1). ([MDN scroll-padding](https://developer.mozilla.org/en-US/docs/Web/CSS/scroll-padding), [MDN scroll-margin-top](https://developer.mozilla.org/en-US/docs/Web/CSS/scroll-margin-top))                                                                           | Yes: `html { scroll-padding-top: … }` and `[id] { scroll-margin-top: … }`.                                           |
| `scrollbar-gutter: stable`                                               | Reserves the gutter when classic scrollbars are used so short and long pages do not shift width; overlay scrollbars (macOS/iOS default) ignore it. Put it on `html`.                                                                                                                                                                                                                                                                                                                    | Baseline newly available Dec 2024 (Chrome 94, Firefox 97, Safari 18.2). ([MDN scrollbar-gutter](https://developer.mozilla.org/en-US/docs/Web/CSS/scrollbar-gutter))                                                                                                                                                                             | Yes on `html`.                                                                                                       |
| `overscroll-behavior-x: contain` on a shelf                              | Stops a horizontal swipe at the shelf end from navigating back / chaining, while leaving vertical page scroll alone. **Do not use the shorthand** — it also contains the vertical axis and stops the page scrolling when the pointer is over the shelf.                                                                                                                                                                                                                                 | Chrome 63, Firefox 59, Safari 16; MDN still marks it "Limited availability" (not Baseline in some widely used browsers). ([MDN overscroll-behavior](https://developer.mozilla.org/en-US/docs/Web/CSS/overscroll-behavior), [Modern Web Guidance carousel](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/carousel)) | Yes, progressive enhancement, one axis only.                                                                         |
| `content-visibility: auto` + `contain-intrinsic-size: auto <h>`          | Skips style/layout/paint for off-screen blocks; content stays in the DOM and accessibility tree (so `display:none` children inside still need `aria-hidden`). Without an intrinsic-size estimate the scrollbar jumps as blocks enter. Don't call layout-forcing DOM APIs on skipped subtrees.                                                                                                                                                                                           | Baseline newly available (Chrome 85, Firefox 125, Safari 18; web.dev now dates Baseline to Sept 2025). ([web.dev content-visibility](https://web.dev/articles/content-visibility), [MDN BCD](https://github.com/mdn/browser-compat-data))                                                                                                       | Only on long below-fold blocks (long category lists); not on hero, shelves or the tool panel.                        |
| Scroll-driven hairline (`animation-timeline: scroll(root block)`)        | Animates a pseudo-element (e.g. `transform: scaleX()` or opacity) in step with page scroll, off the main thread. `animation-timeline` must be declared **after** the `animation` shorthand (the shorthand resets it) and duration is `auto`. Wrap in `@supports`; default state is the un-scrolled one.                                                                                                                                                                                 | Chrome/Edge 115, Firefox 159, Safari 26 — recent in Firefox/Safari, so feature-detect. ([Chrome scroll-driven animations](https://developer.chrome.com/docs/css-ui/scroll-driven-animations), [MDN BCD](https://github.com/mdn/browser-compat-data))                                                                                            | Yes for the top-bar hairline, with no-hairline fallback. No JS listener.                                             |
| `position: sticky`                                                       | Needs an inset (`top`). Sticks to the nearest ancestor with a "scrolling mechanism" — `overflow` `hidden`/`auto`/`scroll`/`overlay` — **even if it does not actually scroll**, and is constrained to its containing block. So no `overflow: hidden` on `body`/wrapper ancestors of the top bar, chip row or tool rail; use `overflow-x: clip` (not a scroll container) if page overflow must be clipped, and give grid/flex children `min-width: 0`. Sticky creates a stacking context. | Baseline widely available since 2013. ([MDN position](https://developer.mozilla.org/en-US/docs/Web/CSS/position))                                                                                                                                                                                                                               | Yes: sidebar, top bar, chip row, tool rail. Each sticky element's parent must be tall enough / not overflow-clipped. |
| `::scroll-button()` / `::scroll-marker()`                                | CSS-generated carousel arrows and markers; Chrome/Edge 135 only (no Firefox/Safari). Chrome's own Modern Web Guidance says to use HTML `<button>` controls in every browser, not these, for now.                                                                                                                                                                                                                                                                                        | Chrome/Edge 135; Firefox and Safari not supported (BCD, [Chrome blog](https://developer.chrome.com/blog/carousels-with-css)).                                                                                                                                                                                                                   | Not as the sole arrow mechanism.                                                                                     |
| `prefers-reduced-motion`                                                 | Cuts decorative motion and smooth scroll; keep `scroll-behavior: smooth` only inside `no-preference`, and only on programmatic shelf scroll.                                                                                                                                                                                                                                                                                                                                            | Widely supported. ([MDN prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion))                                                                                                                                                                                             | Wrap smooth scrolling and scroll-driven motion.                                                                      |

### Accessibility notes

- A horizontal shelf of links is keyboard accessible because its cards are focusable: arrow keys scroll once a card has focus, and focus should follow DOM order. Only add `tabindex="0"` to a track that contains no focusable children. Chrome 132+ makes scroller containers keyboard focusable by default. ([Chrome keyboard-focusable scrollers](https://developer.chrome.com/blog/keyboard-focusable-scrollers))
- Provide real `<button>` prev/next controls with accessible names, a visible `:focus-visible` ring, target size ≥ 24×24 px, and move focus to the opposite button if one becomes disabled. ([Modern Web Guidance carousel](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/carousel))
- Make scrollability visible: a peek of the next card and a faded edge satisfy HIG's "partial content at the edge" cue ([HIG scroll views](https://developer.apple.com/design/human-interface-guidelines/scroll-views)). Don't rely on a hidden scrollbar alone.
- Chips: selected state needs text/underline/weight or check icon plus `aria-current`, not colour alone ([Compose chip](https://developer.android.com/develop/ui/compose/components/chip)).
- FAQ: `<details>/<summary>` is keyboard and screen-reader native, and the answers stay in the prerendered HTML for SEO.

## 3. Rejected options

- **Window-level vertical scroll snap** (`scroll-snap-type: y mandatory/proximity`): fights normal reading of long tool pages and forms; web.dev only recommends proximity for section-based stories, not app/tool pages.
- **Hide-on-scroll top bar (`enterAlways`) or collapsing large app bar**: the search field is the site's primary entry; hiding it on scroll-down costs more than the height it saves. Pinned is Material's model for persistent actions ([Compose app bars](https://developer.android.com/develop/ui/compose/components/app-bars)).
- **CSS-only `::scroll-button()` / `::scroll-marker()`**: Chrome-only today and explicitly discouraged as the only control by Chrome's own guidance.
- **JS scroll-jacking** (wheel listeners, custom smooth scroll, per-frame scroll handlers for the hairline): main-thread jank, breaks native momentum and Back restoration; CSS scroll snap and scroll timelines already do this ([web.dev scroll snap](https://web.dev/articles/css-scroll-snap), [Chrome scroll-driven animations](https://developer.chrome.com/docs/css-ui/scroll-driven-animations)).
- **Inner scroll panes for page content**: duplicate scrollbars, nested same-orientation scrolling per HIG; only the sidebar, the tool rail (desktop, only if taller than viewport) and horizontal shelves scroll internally.
- **`overscroll-behavior` shorthand on shelves**: freezes vertical page scroll over the shelf; use `overscroll-behavior-x` only.
- **Global `scroll-behavior: smooth`**: ignores reduced-motion unless wrapped and makes Back/anchor jumps feel laggy; apply only to programmatic shelf scrolling.
- **`content-visibility` on the hero or tool panel**: defers paint of the content the visitor came for and can cause layout jumps; keep it for long off-screen lists.

## 4. Recommendation for 16tools

Constraints applied: static prerendered HTML, window is the only page scroller, left sidebar on desktop / drawer below 1024 px, ~14 KB shared-JS headroom, quiet monochrome theme unchanged. Tokens already exist in `DESIGN.md` (34 px top bar control height, 12 px radius panes, hairlines, `prefers-reduced-motion` cut in `src/styles.css`).

### Shell (every page)

- **Window scrolls.** `html { scrollbar-gutter: stable; scroll-padding-top: calc(var(--topbar-h) + 12px); }` (`--topbar-h: 56px`). One scrollbar, Back restores position.
- **Sidebar (≥1024 px)**: `position: sticky; top: 0; height: 100dvh; overflow-y: auto; overscroll-behavior: contain;` — it is its own scroll pane, as P03 allows. Below 1024 px it stays the existing `html[data-nav-open]` drawer. Main column gets `min-width: 0` so grids/shelves never blow the layout wider than the viewport.
- **Top bar**: `position: sticky; top: 0; z-index: 30; height: var(--topbar-h); background: var(--background);` solid (no glass, per `DESIGN.md`). Centred search button opening the palette (Ctrl K), then Open a file, favourites/recent shortcuts, theme toggle. Hairline on scroll, CSS-only:

```css
.topbar::after {
  content: "";
  position: absolute;
  inset: auto 0 0;
  height: 1px;
  background: var(--border);
  transform: scaleX(0);
  transform-origin: 0 50%;
}
@supports (animation-timeline: scroll()) {
  @media (prefers-reduced-motion: no-preference) {
    .topbar::after {
      animation: topbar-hairline linear both;
      animation-timeline: scroll(root block);
      animation-range: 0 24px;
    }
  }
}
@keyframes topbar-hairline {
  to {
    transform: scaleX(1);
  }
}
```

Where `animation-timeline` is unsupported the hairline simply stays hidden — no fallback script. If a fallback is wanted later, a single `IntersectionObserver`/sentinel is the only acceptable JS.

- **Footer**: one hairline row (about, how it works, licences, source, privacy), normal flow. No JS.

### Home `/`

1. **Hero + drop anything + large search** — plain vertical flow (no snap, no `content-visibility`). Fact strip in mono, H1 `clamp(28px, 4vw, 44px)`, one sentence, drop zone (dashed hairline, `min-height: 180px`), file-kind chips, privacy line, then the search field. Drop/paste results render into a shelf below the drop zone. JS: drop/paste + file routing (lazy), search filter (lazy or tiny inline).
2. **Your tools** (Favorites, Recent) — client-only shelf, hidden when empty.
3. **Browse by category** — 4-column grid on desktop, 2 on tablet, 1 on phone:
   `grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 12px;`
   Cell: line icon, name, count, one-line description; `min-height: 112px`. No snapping.
4. **Sticky category chip row** — sits directly under the top bar on home and category pages:
   `position: sticky; top: var(--topbar-h); z-index: 20; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding-block: 8px; background: var(--background); mask-image: linear-gradient(to right, transparent 0, #000 16px, #000 calc(100% - 16px), transparent);`
   Chips: nowrap, 32–36 px tall, `flex: 0 0 auto`. Current chip gets `aria-current` plus underline/weight (not colour alone). Pure links — **no JS**. Since this bar is sticky, every heading/section with an `id` gets `scroll-margin-top: calc(var(--topbar-h) + 56px)`.
5. **Horizontal shelves** (Popular, New, For this file):
   - Track: `display: grid; grid-auto-flow: column; grid-auto-columns: clamp(220px, 24vw, 260px); gap: 12px; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding-inline: 24px; overscroll-behavior-x: contain; scrollbar-width: none; padding-inline: 24px;` On `<640px`, `grid-auto-columns: 78vw` (clear peek of the next card). Card: `scroll-snap-align: start; min-height: 96px;` name + one-line description.
   - Fade at the overflowing edge: `mask-image: linear-gradient(to right, #000 calc(100% - 32px), transparent)` on the track; the 32 px fade + peek makes scrollability visible without text.
   - **Arrows on desktop only**: two 32 px hairline icon `<button>`s overlaid at the start/end, shown only in `@media (hover: hover) and (pointer: fine) and (min-width: 1024px)`. One delegated script (~0.6–1 KB gzip) per shelf: `scrollBy({ left: ±(cardWidth + gap), behavior: reduced ? "auto" : "smooth" })`; toggle `disabled`/`hidden` at the ends; `aria-label="Scroll popular tools"`. `::scroll-button()` is not used (Chrome-only). Touch and keyboard users get native scroll; no drag emulation.
   - Do **not** wrap shelves in `overflow: hidden`; the track is the scroll container.

JS on home: existing palette/file launcher plus the shelf-arrow delegate. Sticky bar, hairline, chips, snap, fades, grid, footer are CSS/HTML only.

### Category page `/<category>/`

- Same shell. H1, description, tool count, then the same sticky chip row (current category active).
- Tool cards as a plain responsive grid, not a shelf: `grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: 12px;` each with name + one-line description. If a category has more than ~30 cards, apply `content-visibility: auto; contain-intrinsic-size: auto 420px` to rows of cards (or section chunks) — never to the H1/header.
- Related categories at the bottom as a 4/2/1 grid or chip links. No snapping, no shelf, no extra JS.

### Tool page `/tools/<slug>/`

- **Header**: breadcrumb, H1 `clamp(28px, 3.2vw, 36px)`, summary at 16–17 px, actions (favourite star, copy link), privacy line. Header scrolls away normally — no sticky tool title.
- **Tool area**: full width of the content column (`max-width: 1120px`), directly under the header, above the fold. No `content-visibility` here.
- **Below, two columns ≥1024 px**:

```css
.tool-below {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 48px;
  align-items: start;
}
.tool-rail {
  position: sticky;
  top: calc(var(--topbar-h) + 24px);
  align-self: start;
}
@media (max-width: 1023px) {
  .tool-below {
    grid-template-columns: 1fr;
  }
  .tool-rail {
    position: static;
  }
}
```

- Main: intro (16–17 px, section spacing 40–48 px), **How it works** with CSS-counter numbered circles, **Questions** as `<details>/<summary>` accordion (chevron rotates via `[open]`, no JS; add `name="faq"` only if exclusive-open is desired — native and optional), limits note.
- Rail: heading "Related tools", list of dot + name + two-line description, then "All <category> tools". It sticks only inside its grid column (its containing block is the section) and stops before the footer. No ancestor may have `overflow: hidden/auto`; use `overflow-x: clip` on the page wrapper if clipping is needed. If the rail is taller than the viewport, give it `max-height: calc(100dvh - var(--topbar-h) - 48px); overflow-y: auto; overscroll-behavior: contain;` (still no nested scroll when content fits).
- **Mobile (<1024 px)**: rail becomes a static **horizontal shelf** using the home shelf classes ("Related tools") after the FAQ, same snap/peek/edge fade; arrows hidden, swipe only.

### What needs JS (budget check)

| Feature                                                       | JS?                                    | Rough cost     |
| ------------------------------------------------------------- | -------------------------------------- | -------------- |
| Sticky top bar, sidebar, chip row, tool rail                  | No                                     | 0              |
| Top-bar hairline on scroll                                    | No (CSS scroll timeline, `@supports`)  | 0              |
| Shelf snap, peek, edge fade, overscroll containment           | No                                     | 0              |
| FAQ accordion                                                 | No (`<details>`)                       | 0              |
| Shelf arrow buttons                                           | Yes, delegated click handler           | ~0.6–1 KB gzip |
| Palette, file launcher/drop, search filter, favourites/recent | Already planned lazy/after-click (P03) | unchanged      |
| Category list `content-visibility`                            | No                                     | 0              |

Everything CSS-only above is well inside the ~14 KB headroom; the only new shared script is the shelf arrows, and it can load with the shell only if the measured size on `/tools/word-counter/` stays ≤ 128,000 B, otherwise lazy-load it on `pointer: fine` desktops.

## Sources

Live pages (fetched 2026-12-15):
[canva.com](https://www.canva.com/) · [play.google.com/store/apps](https://play.google.com/store/apps) · [apps.apple.com/us/charts/iphone](https://apps.apple.com/us/charts/iphone) · [figma.com/community](https://www.figma.com/community) · [notion.com/templates](https://www.notion.com/templates) · [vercel.com/templates](https://vercel.com/templates) · [raycast.com/store](https://www.raycast.com/store) · [linear.app](https://linear.app/) · [openjellykit.com](https://openjellykit.com/) · [openjellykit.com/pdf/merge-pdf](https://www.openjellykit.com/pdf/merge-pdf/) · [tinywow.com](https://tinywow.com/) · [smallpdf.com](https://smallpdf.com/) · [smallpdf.com/merge-pdf](https://smallpdf.com/merge-pdf) · [ilovepdf.com](https://www.ilovepdf.com/) · [ilovepdf.com/merge_pdf](https://www.ilovepdf.com/merge_pdf)

Design docs:
[Compose carousel](https://developer.android.com/develop/ui/compose/components/carousel) · [Compose chip](https://developer.android.com/develop/ui/compose/components/chip) · [Compose app bars](https://developer.android.com/develop/ui/compose/components/app-bars) · [Material Web chips](https://material-web.dev/components/chip/) · [Material Web lists](https://material-web.dev/components/list/) · [HIG scroll views](https://developer.apple.com/design/human-interface-guidelines/scroll-views) · [HIG lists and tables](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables) · [HIG sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars) · [HIG searching](https://developer.apple.com/design/human-interface-guidelines/searching)

Web platform:
[MDN scroll-snap-type](https://developer.mozilla.org/en-US/docs/Web/CSS/scroll-snap-type) · [MDN scroll-padding](https://developer.mozilla.org/en-US/docs/Web/CSS/scroll-padding) · [MDN scroll-margin-top](https://developer.mozilla.org/en-US/docs/Web/CSS/scroll-margin-top) · [MDN scrollbar-gutter](https://developer.mozilla.org/en-US/docs/Web/CSS/scrollbar-gutter) · [MDN overscroll-behavior](https://developer.mozilla.org/en-US/docs/Web/CSS/overscroll-behavior) · [MDN position](https://developer.mozilla.org/en-US/docs/Web/CSS/position) · [MDN prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion) · [MDN browser-compat-data](https://github.com/mdn/browser-compat-data) · [web.dev CSS scroll snap](https://web.dev/articles/css-scroll-snap) · [web.dev content-visibility](https://web.dev/articles/content-visibility) · [Chrome scroll-driven animations](https://developer.chrome.com/docs/css-ui/scroll-driven-animations) · [Chrome carousels with CSS](https://developer.chrome.com/blog/carousels-with-css) · [Chrome keyboard-focusable scrollers](https://developer.chrome.com/blog/keyboard-focusable-scrollers) · [Modern Web Guidance: carousel](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/carousel)
