# P01 design system — PLAN.md review

Reviewed: `.agents/prds/platform/P01-design-system/PLAN.md` against its PRD (`README.md`), the current
code at `7f189ca`, and the current rules (code-quality, design-system, frontend, i18n, dependencies,
folder-structure, seo, testing). Reviewer: change-reviewer (read-only except this report).

Method: read the plan and every rule it names; re-measured the JS baseline from `dist/client`;
recomputed every contrast pair and the `ring-ring/30` blend; ran the gate (`bun run check`); ran
`vp fmt --check` and `vp lint` on copies of generated code under `tmp/` (deleted); fetched the live
`ui-sdk-mira` registry JSON for every component the plan installs; `npm view` for every package in
§3; inspected the edtech reference configs. Findings below are only the ones verified.

---

## 1. `/design/` collides with the existing Design category page — blocker

**Section:** Task 6 (and R9, Q5, §5 acceptance map).
**What is wrong:** The plan creates `src/routes/(site)/design.tsx` → `/design/` and adds
`{ path: "/design/" }` to the prerender `pages`. `/design/` is already a page: it is the **Design
category** (`categories.ts:13`), produced by `$category.tsx` and emitted by `pagePaths()`
(`src/catalog/paths.ts:17`). A static route outranks `$category`, so the new page would shadow the
Design category listing, make its own category-nav link point at the proof page, and prerender the
same output path twice.
**Evidence:** `src/catalog/categories.ts:13` (`{ id: "design", … }`); `src/catalog/paths.ts:17`;
`dist/client/pages.json` contains `"/design/"`; `dist/client/design/index.html` title is
`Design tools · 16tools` (not a proof page). `vite.config.ts:49-53` already passes `prerenderPages()`
plus `/404`; the plan's added entry duplicates an existing path.
**Fix:** Rename the proof page to a free path — `/design-system/` (or `/ui/`) — and update Task 6's
route file, the `pages` entry, the exit check (`dist/client/design-system/index.html`), §5, R9 and Q5.
Do not use any of the 12 category ids (`src/catalog/categories.ts:4-23`) as a page path.

## 2. The gate cannot pass after `shadcn add`: generated `src/ui` fails `vp fmt` and one file fails `house/no-manual-memoization`; the plan has no `src/ui` policy — blocker

**Section:** Task 1, 3, 4, 5, 6 ("gate commands for every slice", line 121).
**What is wrong:** `vp check` = format check + lint. The registry output is not in our format, and
`field.tsx` uses `useMemo`, which this repo bans in `src/**`. `vp check` is green today, so the very
first `shadcn add` turns the gate red, and the plan never decides what to do about it.
**Evidence:**

- Baseline gate green: `bun run check` → "pass: All 159 files are correctly formatted" +
  "pass: Found no warnings, lint errors, or type errors in 48 files".
- `vp fmt --check tmp/button.tsx` (copy of the generated ui-sdk-mira `button.tsx`) → exit 1,
  "Format issues found in above 1 files".
- Registry `field.tsx:3` `import { useMemo } from "react"`, `:185` `const content = useMemo(…)`
  (fetched from `https://ui.shadcn.com/r/styles/ui-sdk-mira/field.json`) vs
  `lint/house/rules.ts:8-34` and `lint/config.ts:66` (`house/no-manual-memoization`: error, all of
  `src/**`), documented in `.agents/rules/code-quality.md:22`.
- We have no ignore for it: `lint/config.ts:258-271`, `vite.config.ts:22-37`. Edtech does:
  `C:\Users\patel\Desktop\personal\edtech\tools\vite-plus\lint.ts:546-548` ("shadcn registry (UI SDK
  base) code, written by `shadcn add`. Never hand-edited, so house rules are not applied").
- The two worries the brief names do **not** apply: none of the 20 registry files contains a type
  assertion (only import aliases such as `Button as ButtonPrimitive`), and `react/jsx-no-literals`
  is scoped to `src/routes|components|tools` (`lint/config.ts:43-53`), so `src/ui` literal strings are
  fine. `cn` usage is fine (every file imports `{ cn } from "cn"`, `deps: ["cn"]`).
  **Fix:** Task 1 adds `src/ui/**` to `lint/config.ts` `ignorePatterns` **and** to `vite.config.ts`
  `fmt.ignorePatterns`, with the edtech comment and a line in `code-quality.md`'s "Vendored code"
  section; Task 7's colour grep excludes `src/ui/**`. Then fix `field.tsx`'s `useMemo` once (it is the
  only house-rule violation in this set) or copy it to `src/components` — decide explicitly, because
  "Ignore `src/ui`" and "hand-written components in `src/ui`" cannot both be true (finding 3).

## 3. `src/ui/theme-toggle.tsx` is hand-written code in the folder that must be excluded — should-fix

**Section:** Task 1 files (line 151) and §2 decision 3; Task 7 `DESIGN.md` file map (line 397).
**What is wrong:** `src/ui/` is the shadcn CLI's output folder; edtech excludes that whole folder from
lint. Putting our own React context + toggle there means either the exclusion cannot be folder-wide
(so generated files fail the gate, finding 2) or the toggle ships unlinted.
**Evidence:** `.agents/rules/design-system.md:7` ("Components live in `src/ui/`" = CLI components);
`.agents/rules/folder-structure.md:37` ("A design-system primitive → `src/ui/` (via the shadcn CLI)");
edtech excludes the directory wholesale (`lint.ts:548`).
**Fix:** `src/components/theme-toggle.tsx` (plus the provider in `src/components/theme.tsx` or
`src/lib/theme.ts`), and update Task 1's file list and `DESIGN.md`'s file map.

## 4. The JS baseline in §1 is stale and the ceiling's unit is ambiguous — should-fix

**Section:** §1 (lines 25-52), Task 1 exit check (line 232), Task 7 gate (line 407).
**What is wrong:** Three separate things.

1. The table is from an older build: it lists 8 chunks totalling 117,171 B; today's build has 10 and
   totals **119,793 B**, so P01 starts 7,153 B over the 110 KiB target, not 4,531 B.
2. "≤ 125 KB decimal gzipped (128,000 B)" is self-contradictory: 128,000 B is 125 **KiB**; 125 KB
   decimal is 125,000 B. The plan then says this "allows about 10.8 KB over today" (that is
   128,000 − 117,171); against the real baseline the headroom is 8,207 B, and against a literal
   "125 KB" gate of 125,000 B it is 5,207 B.
3. Task 7 runs `bun run measure:js -- … --max=125`, while Task 1 defines `--max=<KB>` without a unit,
   so the gate may measure something other than the budget the owner approves.
   **Evidence:** `node tmp/measure.mjs tools/word-counter` (script deleted) →
   `index-DMFOKBsW.js 85252, jsx-runtime 3329, useRouter 20846, runtime 1502, useSelector 825,
   preload-helper 3573, catalog 3144, site 215, route 86, _slug 1021; total 119793` (root page: 119,361).
   The plan's table (`PLAN.md:27-37`) has no `preload-helper-*.js` or `useSelector-*.js`.
   **Fix:** Re-measure with the Task 1 script, restate the ceiling in bytes
   (`--max=128000`), and quote the delta against the measured baseline (`8,207 B`), not "today".

## 5. Task 2's search cannot be parsed under the current lint rules as written — should-fix

**Section:** Task 2 (line 253, "add `validateSearch` returning `{ q: string }`").
**What is wrong:** TanStack's search object is `Record<string, unknown>`. Every ordinary way to read
`q` out of it is an error in this repo: `as string` (`house/no-type-assertion`), `typeof` (even inside
a type guard — `allowInTypeGuards` defaults to false and `lint/config.ts:99` passes no option),
`String(search.q ?? "")` (`typescript/no-base-to-string`), and a helper typed
`Record<string, unknown>` (`anti-slop/no-unsafe-dictionary-type`) or `(x: unknown)`
(`anti-slop/no-unknown-parameters`). The plan also puts the filter logic in the route file, against
"Routes are thin" (`.agents/rules/frontend.md:24`), with no test.
**Evidence:** `lint/anti-slop/rules/no-runtime-typeof.ts:55-73`; `vp lint tmp/search-parse.ts` →
`error typescript(no-base-to-string): 'search.q ?? ""' will use Object's default stringification`;
`lint/anti-slop/shared/dictionary-types.ts:31` (`unknown` value ⇒ unsafe dictionary).
**Fix:** Specify one gate-compatible mechanism and name its file. The cheapest: read
`useLocation({ select: (l) => l.searchStr })` (a `string`), parse with `URLSearchParams().get("q")`,
and put the pure matcher in `src/lib/search.ts` with a test. If `validateSearch` is wanted, the
validator is a new dependency and needs its own Q entry.

## 6. `--ring` at the generated components' `ring-ring/30` fails the "visible focus ring / controls ≥ 3:1" criterion — should-fix

**Section:** §2 token candidates (line 89) and the a11y acceptance row (§5, line 421).
**What is wrong:** The plan quotes the ring at full opacity (5.74:1 light, 3.34:1 dark) and calls it
done. The generated components do not render `--ring` at full opacity.
**Evidence:** registry/edtech `input.tsx:14` and `button.tsx:7` both use
`focus-visible:ring-2 focus-visible:ring-ring/30`. Computed blend of `oklch(0.52 0.19 264)` at 30%
over the page background (`tmp/ring.mjs`, deleted): **1.56:1 light, 1.30:1 dark** — far below 3:1.
(There is also `focus-visible:border-ring` at full opacity, so a 1 px edge carries the indicator;
the 2 px halo does not.)
**Fix:** Task 1 owns the fix: force an opaque ring (override `--tw-ring-color` /
`:focus-visible` in `@layer components`), or accept the 1 px border and write that down. Task 7 must
measure the _rendered_ ring in DevTools, not the token.

## 7. "One accent token, no dark override" cannot also serve text — should-fix

**Section:** §2 decision 2 (line 65) and the token table (line 86).
**What is wrong:** The same `--primary` is used for `text-primary` (the generated `button` `link`
variant) and for `bg-primary`. 3.34:1 on the dark background passes as a focus ring and as a button
fill but fails the PRD's 4.5:1 for text.
**Evidence:** registry/edtech `button.tsx:20` (`link: "text-primary underline-offset-4 …"`);
`dark brand / background` recomputed at 3.34:1 (`tmp/contrast.mjs`, deleted).
**Fix:** Add dark overrides for `--primary` and `--primary-foreground`: `--primary: oklch(0.62 0.16 264)`
with `--primary-foreground: oklch(0.17 0.005 286)` gives 5.14:1 both as text on the dark background
and as a button label on `bg-primary` (white on that brand is only 3.72:1, so the label must flip to
dark in dark mode). Keep `--ring` as its own token, and write both into `DESIGN.md`.

## 8. Task 6's "tool page does not reference the design chunk" check is guaranteed to fail — should-fix

**Section:** Task 6 exit check (line 373): `rg -n "design" dist/client/tools/word-counter/index.html`
"returns nothing".
**What is wrong:** Task 2 puts `CategoryNav` — `categories.map` links, i.e. `href="/design/"` — in the
shared header, so every page (including the tool page) contains the string `design` after Task 2.
**Evidence:** Task 2 line 251 (`categories.map` links, `to="/$category/"`), `src/catalog/categories.ts:13`;
`__root.tsx` wraps every route.
**Fix:** Assert on the chunk, not the word: `rg -n "design-system-[A-Za-z0-9_-]+\.js" <tool page html>`
must be empty; or compare the page's asset list to Checkpoint B's.

## 9. `PROGRESS.md` does not exist and no slice creates it — should-fix

**Section:** Task 2 exit check (line 269) and Checkpoints A/B (lines 301, 333).
**What is wrong:** Measurements are to be "recorded in `PROGRESS.md`", which is not in the repo and not
in any task's file list.
**Evidence:** repo root listing has no `PROGRESS.md`; `AGENTS.md` house rule "Only what exists".
**Fix:** Record in `.agents/NOW.md` (exists), or add `PROGRESS.md` to Task 1's files.

## 10. Task 1's token list omits the `-foreground` pairs the installed components need — should-fix

**Section:** Task 1 line 196 ("Map the semantic aliases (…)").
**What is wrong:** Only base tokens plus `--primary-foreground` (in the brand snippet) are named.
The components the plan installs also use `card-foreground`, `popover-foreground`,
`muted-foreground`, `accent-foreground` and `secondary-foreground`; unmapped, their utilities emit
nothing and text silently inherits `foreground`, which looks acceptable and breaks hierarchy.
**Evidence:** scan of the 20 registry files: tokens used are `background, foreground, card,
card-foreground, popover, popover-foreground, muted, muted-foreground, accent, accent-foreground,
secondary, secondary-foreground, primary, primary-foreground, destructive, border, input, ring`;
Task 3/4 lean on `text-muted-foreground`. The plan's contrast table already computes
`muted-foreground` — it just never maps it.
**Fix:** Enumerate every token in Task 1 and `DESIGN.md`, and add an exit check: list the semantic
utilities used in `src/ui` and diff them against the tokens defined in `src/styles.css`.

## 11. Nothing mounts `<Toaster />`, so Task 6's toast check cannot pass — should-fix

**Section:** Task 6 (line 371, "toast trigger") and its visible check (line 386).
**What is wrong:** `toast.tsx` exports `Toaster`/`createToaster`; a provider must be mounted once.
The plan mounts it nowhere and explicitly keeps `/design/` out of the shell.
**Evidence:** registry `toast.tsx` exports `{ Toaster, createToaster }` (fetched).
**Fix:** Mount `<Toaster />` in `__root.tsx` (then count its JS against the shell budget) or on the
design page only, and add the file to Task 6's list.

## 12. The proof page — the only place all components are verified — comes last — should-fix

**Section:** Task order (Tasks 1-6), R6.
**What is wrong:** Every token decision is consumed by Tasks 2-5 and only visually verified in Task 6's
`/design/` page; R6 admits contrast is "computed, not browser-verified" until Task 7. A wrong token or
a missing `-foreground` (finding 10) is discovered after four slices of work depend on it.
**Evidence:** plan §1 line 59 and Task 6; R6 (line 433); Tasks 2-5 style the whole site first.
**Fix:** Create a minimal proof page in Task 1 (Button, Input, Card, Badge are on hand by then) and
grow it one slice at a time; move the first DevTools contrast pass into Task 1's exit check.

## 13. Task 1 and Task 6 are too big, and everything is serialised behind Task 1 — should-fix

**Section:** §4 ("All slices are sequential"), Task 1 files (line 151), Task 6 (lines 365-386).
**What is wrong:** Task 1 touches 10 files and mixes four concerns (shadcn config, the whole palette,
the theme engine, the measurement tooling). Task 6 adds 10 components and an 18-example page plus
`vite.config.ts`. Both are single points of failure for a strictly sequential plan.
**Evidence:** Task 1 file list (line 151) and bullets 155-220; Task 6 file list (line 365).
**Fix:** 1a = `components.json`, tokens, `button` (no JS); 1b = theme script, provider, toggle, measure
script. 6a = add the 10 components + the `src/ui` policy; 6b = the proof page + its i18n keys.

## 14. `shadcn@4.24.1` is pinned but every command runs `shadcn@latest` — should-fix

**Section:** §3 line 102 vs the `bunx` lines in Task 1 (223), Task 2 (260), Task 3 (290), Task 4 (322),
Task 5 (350), Task 6 (369, 376).
**What is wrong:** `bunx … shadcn@latest` ignores the pinned dev dependency and downloads whatever is
current at run time — the opposite of the plan's own pinning rule, and a network dependency in an
implementation step.
**Evidence:** the two commands as written; `npm view shadcn version` → `4.24.1` (so `@latest` equals
the pin _today_, not tomorrow).
**Fix:** `bunx --bun shadcn@4.24.1 add …`, or the local bin (`bun shadcn add …`).

## 15. The restated budget never reaches the rule that owns it — should-fix

**Section:** §2 decision, Q2, Task 7 files (line 393).
**What is wrong:** Task 7 edits `design-system.md` (status) and `NOW.md` only. The budget being
restated lives in `.agents/rules/dependencies.md:19` ("~110 KB gzipped") and in the PRD's acceptance
criteria (`README.md:22`), both of which would still contradict the shipped site.
**Evidence:** `.agents/rules/dependencies.md:19`; `README.md:22`; `.agents/rules/README.md:25`
("Rules change before code does").
**Fix:** Task 7 also updates `dependencies.md` §Budgets and records the owner's Q2 answer as an
amendment on the PRD (or the PRD's acceptance line).

## 16. Nits

- **Task 3 colour grep scope** (line 298): it scans `src/components` but the slice also edits
  `src/routes/{-$locale}/(catalog)/$category.tsx`; Task 4 (line 330) says "the two touched UI files"
  while three are touched. Use `rg -n "neutral-|gray-|zinc-|slate-" src/{components,routes}`.
- **Task 3 keys** (line 286): `m.catalog__search_count` is introduced without an "Add keys" step
  (Task 2's list only has `nav__*`/`footer__*`), so `check-types` fails on the new message.
- **`src/lib/utils.ts`** (line 151/185): no generated file imports it — they import `{ cn } from "cn"`
  directly. Keep it (the CLI recreates it) but say so, or drop the `utils` alias claim.
- **Theme test plan** (line 219): "storage fallback" is not pure unless you add
  `modeFromStored(raw: string | null): ThemeMode`; the inline script itself cannot be unit-tested.
- **`/design/` pages entry is not "the same pattern as `/404`"** (line 372): `/404` also sets
  `prerender.outputPath` (`vite.config.ts:52`). Also, adding a non-tool page directly in
  `vite.config.ts` bypasses `.agents/rules/frontend.md:29` ("adds its path to
  `src/catalog/paths.ts`") — state the exception and update that rule.
- **R7's rationale** (line 434): React does not render `class`, `data-theme` or `style` on `<html>`, so
  those extra attributes are not a hydration-mismatch source. Keep `suppressHydrationWarning` (it is
  harmless and covers the rendered `lang`/`dir`), but do not justify it with a mismatch that cannot
  occur.
- **Gate block** (line 121) omits `bun run i18n:check` although every slice appends keys; only Task 7
  runs it. `check-types` catches a missing key, so this is low risk.
- **Stale rule the plan depends on:** `.agents/rules/i18n.md:19` still lists `src/i18n/seo.ts` and
  line 26 still says `localeLinks(path, locale)`; both were replaced by `src/seo/site.ts`
  (`publicSeo`/`noindexSeo`) before this plan. Task 7 is already editing one rule file — fix this one
  too, or the next agent will look for a file that does not exist.

---

## What the plan gets right

- **The headline verdict is correct and honest.** 110 KB gzipped is already exceeded (measured
  119,793 B today, 7,153 B over 110 KiB); the plan says so, quantifies it and asks the owner (Q2, R1)
  instead of quietly missing the PRD line.
- **The dependency table is exact.** `npm view` agrees on every row: `@ui-sdk/core|react 0.1.0-beta.24`
  (Apache-2.0, current is beta.25 and the plan says so), `cn 0.5.2` MIT, `class-variance-authority
  0.7.1` Apache-2.0, `lucide-react 1.91.0` ISC, `shadcn 4.24.1` MIT, `tw-animate-css 1.4.0` MIT,
  `next-themes 0.4.6` MIT, `sonner 2.0.8` MIT, `@shadcn/react 0.3.1` MIT, and both fontsource
  packages OFL-1.1 — correctly refused against `dependencies.md:5`.
- **The registry facts check out.** All components I fetched return 200; every file depends on `cn`;
  `dialog` imports the registry `button`; `field` imports `label` + `separator`; `toast` is
  `@ui-sdk/react/toast`, not sonner.
- **The contrast table is accurate.** All ten pairs recompute to the stated ratio (17.73, 6.56, 4.66,
  5.74, 5.57, 16.52, 7.14, 4.46, 3.34, 5.57). Refusing `--border` for control edges is right:
  it measures 1.48:1 light / 1.69:1 dark, and the generated inputs do use `border-input`.
- **The `<details>` decision is correctly argued** against `design-system.md:16` ("never hand-roll a
  role=menu"): a native disclosure is not an ARIA menu, and R8/R10 spell out the trade-off.
- **Small API calls are right.** `localizePath(path, locale)` is the real 2-arg helper
  (`src/i18n/locales.ts:48`); the localized `Link` already emits `aria-current="page"` and
  `data-status` (`dist/client/index.html`), so the Task 2 bullet is implementable as written.
- **The no-flash design is sound for a static prerendered site**: an inline `<head>` script placed
  before the stylesheet, `suppressHydrationWarning` on `<html>`, no provider, no server; the plan's
  built-HTML ordering one-liner is the right check. `public/_headers` has no CSP today, so the inline
  script is safe; record a hash for it in `DESIGN.md` before a CSP is ever added.
- **Budget hygiene is otherwise good:** per-icon `lucide` imports (no `Icons` object), no static
  menu/dialog in the shell, `/design/`-as-its-own-chunk, and one measurement command reused by every
  slice.
- **Page counts are right:** 16 HTML files in `dist/client` today (15 indexable + `404.html`), so
  "16 pages" and "17 after the proof page" are the correct expectations.
- **`@layer ui-sdk;` first and `@import "shadcn/tailwind.css"`** match the design-system rule
  (`design-system.md:15`) and edtech's `globals.css`.
- **Risks are specific and each has a check** (R2 alias, R3 registry placeholders, R4 pin, R6
  computed-vs-browser contrast) — the plan is honest about what it has not run.

---

## Checks run, and what could not be verified

**Ran:** `bun run check` (green: 159 files formatted, 48 linted); `vp fmt --check` on a generated
`button.tsx` copy (FAIL, exit 1); `vp lint` on two synthetic probes (`tmp/search-parse.ts` FAIL
`no-base-to-string`; `tmp/type-import.tsx` FAIL `button-has-type`, no `consistent-type-imports`
error); gzip measurement of `dist/client` (`119,793 B`); OKLCH contrast recomputation; `ring-ring/30`
blend; live registry fetches for 20 components; `npm view` × 12 packages; `git log`/`status`.

**BLOCKED (not installed / out of scope, not asserted either way):**

- Running `vp lint`/`vp fmt` on the real generated files _inside_ `src/ui` — the packages are not
  installed and writing under `src/` was outside this review's file allowance. Findings 2/3 rest on the
  registry content, the edtech equivalents and our rule text, not on a run in place.
- `bunx shadcn info --json` (Task 1 exit check) — cannot confirm the subcommand exists in 4.24.1
  without installing.
- Whether the CLI accepts `#/` aliases (plan R2) — unverified; the fallback it describes is sound.
- `bun run build` / prerender behaviour for a second `/design/` entry (finding 1) — the collision is
  proven from `pages.json` and the route table, not from running the build.
