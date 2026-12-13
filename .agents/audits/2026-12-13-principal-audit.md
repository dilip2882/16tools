# 16tools: principal engineering and product audit

Date: 2026-12-13 · Scope: the whole repo at `7f189ca` plus the uncommitted P01 work, the live site https://16tools.dilip2882.com, and the reference clone `.internal/reference/openjellykit` (`24202e2`). Read-only audit: no production behaviour was changed.

Evidence labels: **[V]** verified by me in code, a command or the live site · **[H]** informed hypothesis, not verified · **[N]** could not evaluate.

---

## 1. Executive summary

16tools wants to be a free, private, fast site of about 550 browser-only tools that people find through search. The scaffolding is good:

- Static prerendering on a free Cloudflare assets-only Worker.
- Clean URLs and strict TypeScript.
- Lazy per-tool code.
- A real privacy lint rule.

The product barely exists, though. **One tool is live out of a target of 551** [V]. Most of the effort has gone into process: about 21,000 lines of agent documents and 4,600 lines of lint tooling, against 2,430 lines of application code, of which about 1,000 are SEO helpers and their tests [V].

The decisive fact is next door. **OpenJellyKit, an MIT codebase we already have locally, is a working version of this product:**

- 845 tools and 106 engines.
- 19,469 of 19,855 tests passing.
- A clean typecheck and a static build within Cloudflare's limits [V, K3].
- Its tools and engines import nothing from Next.js. Only 11 page-shell files do [V].

The current plan is to port it engine by engine through free LLM delegates and rewrite every tool's UI. That spends months recreating something that can be imported mechanically in days. The first such delegate failed today on a usage limit before writing a line, a preview of how fragile that pipeline is [V].

**Recommendation:**

- Keep our TanStack Start platform.
- Import OpenJellyKit's tool layer wholesale (`engines`, `lib`, `shells`, `ui`, `tools`, `strings`) behind a thin adapter, without the Next-specific page shell, Sentry or Vercel Analytics.
- Spend design effort on restyling its 6 shells and its UI primitives to the approved v2 look, not on rebuilding them.
- Before scaling, fix four things that hurt a search-driven product at launch:
  - 11 empty category pages are indexed.
  - Tool pages ship as "Loading tool…" plus one sentence.
  - The privacy promise is not enforced by a Content Security Policy (CSP).
  - The catalogue is one central file, which will not scale.

Prove all of it with a two-to-three-day spike on one category before committing.

## 2. Honest assessment of the current product

| Dimension                | State                                                                     | Evidence                                                                  |
| ------------------------ | ------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Tools a user can use     | 1 (word counter)                                                          | `src/catalog/tools.ts` has 1 entry [V]                                    |
| Pages                    | 16 prerendered; 15 in the sitemap                                         | live `sitemap.xml` has 15 `<loc>` [V]                                     |
| Category pages           | 12, of which 11 say "No tools here yet" and are `index, follow`           | live `/pdf/` [V]                                                          |
| Tool page content (HTML) | name, one sentence, "Loading tool…", privacy line                         | live `/tools/word-counter/` text [V]                                      |
| Shared JS per tool page  | about 120 KB gzip (119,793 B)                                             | PLAN-REVIEW re-measure [V by reviewer]; live asset list [V]               |
| Privacy enforcement      | lint rule only; no CSP on the live site                                   | live headers have no `content-security-policy` [V]; `public/_headers` [V] |
| Ops cost                 | zero (static assets, Free plan)                                           | `wrangler.jsonc` has no `main` [V]                                        |
| Tests                    | about 52, mostly SEO, i18n and lint-rule tests; 1 product-logic test file | `src/tools/word-counter/count.test.ts` is the only tool test [V]          |
| Process docs             | 184 files, 21,095 lines (15,637 vendored skills, 4,502 research)          | `git ls-files .agents` [V]                                                |

In plain words: the foundation is sound and cheap to run, but a visitor today finds an almost empty site, and a search engine finds 11 thin pages and a tool page with no content before JavaScript runs.

## 3. Strengths worth preserving

1. **Static prerender plus an assets-only Worker** (`vite.config.ts`, `wrangler.jsonc`) [V]. Zero servers, zero cost, near-perfect availability, and no way to accidentally process user files on a server. This is the right architecture for the product promise.
2. **Flat, stable tool URLs** `/tools/<slug>/` with a consistent trailing slash, used by the router, the prerender and Cloudflare (`src/router.tsx`, `wrangler.jsonc` `auto-trailing-slash`) [V]. Better than OpenJellyKit's `/<category>/<slug>/`, because re-categorising a tool never changes its URL.
3. **One lazy chunk per tool** via `import.meta.glob` in `src/tools/widget.tsx`, with elements created once so state survives [V]. Small, correct, and it scales to 845 tools.
4. **The `house/no-network` lint rule** (`lint/house/rules.ts`) [V]. Cheap and aligned with the core promise. It is the right idea; it just needs a runtime counterpart (CSP).
5. **React Compiler plus strict TypeScript** (`noUncheckedIndexedAccess`, no `as`) [V]. Good defaults for code we write by hand.
6. **Devtools stay out of production.** The live bundle has no TanStack devtools code, only React's own hooks [V].
7. **Paraglide for UI strings** (about 1.4 KB runtime) and an English-first URL scheme that does not need redirects [V].
8. **The word counter's logic** uses `Intl.Segmenter` for words, sentences and graphemes (`count.ts`) [V]. That is the correct, Unicode-safe approach.

## 4. Prioritised findings

### P0: immediate threats to users, data or production

**None found.** There is no user data, no server and no third-party script. The one production risk is F10 (CI deploy without secrets), which is a red build, not a user-facing outage [H].

### P1: serious defects and high-impact structural problems

#### F1. Tools are being hand-ported when they can be imported (REPLACE the pipeline)

- **Evidence:**
  - OpenJellyKit has 845 `meta.ts`, 644 `Tool.tsx` and 644 `logic.test.ts` files, plus 106 engines [V].
  - `grep "from 'next/"` finds 11 files, **0 in `src/tools`, 0 in `src/engines`** [V].
  - A typical tool is about 20 lines configuring a shell (`src/tools/text/case-converter/Tool.tsx`) [V].
  - It styles with Tailwind 4 and `@theme inline`, like us [V].
  - Health: typecheck and build pass; 386 of 19,855 tests fail because of an `act` version skew in the test harness; 6,120 files fail Prettier only [V, K3].
  - Our plan ports engines in LLM batches, rewritten to our stricter lint, and redraws every tool UI (`.agents/NOW.md` "Tool pipeline"). The first batch failed on a free-model usage limit before starting [V].
- **Root cause:** the reference was treated as "inspiration to re-derive" (K1's provenance caution, then the old catalogue rule). The owner lifted that on 2026-12-13, but the pipeline did not change shape.
- **Impact:**
  - Hand-porting 106 engines and 845 tool UIs through free models is months of work, with uneven quality and heavy review load.
  - It also forks the logic, so later upstream fixes cannot be taken.
- **Recommendation:**
  - Import OpenJellyKit's tool layer mechanically into `src/` under the same folder names.
  - Map its `@/` alias (we already have `@/*` → `src/*`).
  - Replace its Node registry generator with `import.meta.glob` over `src/tools/*/*/meta.ts` (eager, small) and `Tool.tsx` (lazy).
  - Render tools through our `/tools/<slug>/` route.
  - Leave out its `src/app` and `src/site` (Next routing, Sentry, Vercel Analytics, `next/og`).
  - Fix the test harness skew once and run `vp fmt` over the import.
- **Trade-offs:**
  - About 450,000 lines enter the repo that do not pass our anti-slop and style rules. Lint them with a "ported" profile: correctness rules, react-hooks and `no-network` on; style rules off. Tighten folder by folder as code is touched.
  - 100 more runtime dependencies.
  - Provenance risk becomes concentrated (see §6).
- **Effort:** a 2–3 day spike for one category, then about 1–2 weeks for all. **Risk:** medium, reversible (one branch).
- **Proof:**
  - `vp test` count is at least the imported passing count.
  - The build prerenders one page per tool.
  - Per-route JS stays within budget.
  - A site-health crawl passes.
  - Ten sampled tools work by hand in Chrome, Safari and Firefox.

#### F2. Thin and empty pages are indexed (IMPROVE)

- **Evidence:**
  - `/pdf/` (and 10 more categories) render "No tools here yet" with `robots: index, follow` and are in `sitemap.xml` [V].
  - The tool page's prerendered text is the name, one sentence, "Loading tool…" and the privacy line [V]. The widget is `ClientOnly` (`src/routes/{-$locale}/(catalog)/tools/$slug.tsx`) [V].
- **Root cause:** `pagePaths()` emits every category regardless of content, and the page template has no content model beyond `summary`.
- **Impact:** search is the only acquisition channel. Thin or soft-404 pages early on teach Google that the site is low quality and waste crawl budget [H, standard SEO guidance].
- **Recommendation:**
  - Emit a category page only when it has live tools.
  - Never put `planned` tools in the sitemap.
  - Give every tool page real content: an intro, how it works, what happens to your files, an FAQ, limits, and related tools. OpenJellyKit's `meta.ts` already carries `intro` (120–900 characters), `faq` and `limits` per tool under MIT [V, K1]. Use it as the factual base and rewrite in our voice where it matters.
- **Effort:** small (filtering), medium (content). **Proof:** no URL in the sitemap with fewer than about 150 words of unique main content (add a check to the site-health audit, F9).

#### F3. The privacy promise is not enforced at runtime (MISSING)

- **Evidence:** live response headers have no `Content-Security-Policy` [V]. `public/_headers` sets only nosniff, referrer, permissions and frame options [V]. OpenJellyKit ships one (`vercel.json:13`) [V].
- **Impact:**
  - "Your files are never uploaded" is the product's main differentiator, and today it is a promise backed only by a lint rule over our own code.
  - A dependency, a future CDN script or an imported tool could send data off the device and nothing would stop it.
- **Recommendation:**
  - Ship a CSP whose load-bearing directives are `connect-src 'self' <pinned CDN hosts>`, `form-action 'self'`, `img-src 'self' blob: data:`, `media-src 'self' blob:` and `worker-src 'self' blob:`, plus `default-src 'self'`, `frame-ancestors 'self'`, `object-src 'none'` and `base-uri 'self'`.
  - `script-src` must allow the inline hydration scripts TanStack Start emits. Start with `'self' 'unsafe-inline' 'wasm-unsafe-eval'` and move to per-page hashes later. `connect-src` alone already makes "no uploads" technically true.
  - Add HSTS.
- **Effort:** small. **Proof:** an e2e test calls `fetch("https://example.com")` on a tool page and expects a CSP violation; Observatory score A.

#### F4. The catalogue is one central file and its copy cannot be localised (REFACTOR)

- **Evidence:**
  - `src/catalog/tools.ts` is a single array; names, summaries and category names are English literals outside i18n (`src/catalog/categories.ts`) [V].
  - UI chrome strings are in `src/i18n/messages/en.json`, also one file [V].
- **Impact:** every new tool edits the same two files, so parallel work conflicts. A second locale would serve English tool names under `/hi/…`, which is duplicate content, not localisation.
- **Recommendation:**
  - Adopt OpenJellyKit's per-tool folder contract: `meta.ts`, `strings.ts`, `options.ts`, `logic.ts` and tests, plus `Tool.tsx`.
  - Generate the catalogue with `import.meta.glob`.
  - Keep `CATEGORY_IDS` central.
  - Map OpenJellyKit's categories (`calc`, `code`) to ours (`utilities`, `developer`), or adopt theirs. Owner decision; the URL is unaffected because it is flat.
  - Localise tool copy per tool (`strings.<locale>.ts`) only when a second locale is decided.
- **Effort:** comes with F1. **Proof:** adding a tool touches no shared file.

#### F5. Process has outgrown the product (SIMPLIFY)

- **Evidence:**
  - 21,095 lines in `.agents/` (15,637 vendored skills; for example `vercel-react-best-practices` has 75 files) [V].
  - 4,603 lines in `lint/` (anti-slop vendored, house rules) [V].
  - The P01 plan is about 500 lines for a design system serving one tool, with 10 slices, a showcase page, a token-coverage test and a JS-measure script (`PLAN.md`) [V].
- **Root cause:** governance written up front by LLM agents, each step locally reasonable. Nothing measures tools shipped.
- **Impact:** coordinator time goes to briefing, reviewing and reconciling documents. Every plan needs a review, and the review found 16 issues in a plan that had not shipped anything [V].
- **Recommendation:**
  - Freeze new rules, skills and research unless a shipped tool needs them.
  - Drop vendored skills no task uses.
  - Cut P01 to: tokens, app shell, restyled OpenJellyKit shells and primitives, and 404. Drop the showcase page and pre-installing components; add a component when a tool needs it.
  - Track one number weekly: live, verified tools.
- **Effort:** small. **Proof:** time from "start tool" to "live and verified" drops; docs line count stops growing.

### P2: meaningful improvements

#### F6. i18n: complexity for one locale (KEEP, do not extend)

- **Evidence:**
  - The optional `{-$locale}` segment forces the home page to be served through the `$category` route for `/hi/` (`$category.tsx` loader comment) [V].
  - A localised `Link` wrapper with a `SAFETY` assertion (`src/i18n/link.tsx`) [V].
  - A build-time server entry exists only for Paraglide (`src/server.ts`) [V].
  - Only `en` ships [V].
- **View:** the cost is sunk, tested and about 1.4 KB at runtime, while removing it and re-adding it later is the expensive path. Keep it, but do not add a locale until F4's per-tool copy exists and someone owns translations.

#### F7. Tool UI is not in the HTML (IMPROVE)

`ClientOnly` around every widget [V] means the first paint is "Loading tool…" and the layout shifts when the tool mounts [H for CLS magnitude].

- **Fix:** render the shell's static frame (input area, dropzone, options) at prerender time and keep `ClientOnly` only for parts that touch browser APIs at render. OpenJellyKit's shells already separate the state machine from the markup [H: verify per shell in the spike].
- **Proof:** Lighthouse CLS < 0.05 and LCP on the tool frame, not a placeholder.

#### F8. SEO surface: what is solid and what is missing (KEEP plus MISSING)

- **Keep:** the ported SEO generator (`src/seo/`, 198 lines and 696 lines of tests) [V]. It is more than a static site strictly needs, but it is correct, tested and done.
- **Missing:**
  - JSON-LD (`SoftwareApplication`/`WebApplication` plus `FAQPage` from meta).
  - Open Graph images (OpenJellyKit has one static `og.png`; per-category static images are enough).
  - `llms.txt` (OpenJellyKit has one; cheap and aligned with the A01 agent-access PRD).
  - Search-intent titles ("Word Counter: count words online, private, no upload").

#### F9. Verification is weighted towards infrastructure (IMPROVE)

- **Evidence:** 1 product test file; the rest test SEO helpers, i18n paths and lint rules [V]. There is no built-site check besides the deploy job's curl of 4 URLs (`.github/workflows/deploy.yml`) [V].
- **Fix:**
  - Port OpenJellyKit's tests with the tools (F1).
  - Add a post-build **site-health audit** over `dist/client` (OpenJellyKit has one: "870 pages checked, every rule passes" [V, K3]). It should check one `h1`, a canonical, a unique title and description, a minimum word count, no broken internal links, the CSP header present, and JS weight per route.
  - Add a small Playwright smoke test: load 10 tools, use each, assert output.

#### F10. The deploy workflow needs secrets that are not set [H]

`deploy.yml` runs on every push to `main` and needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; NOW.md says they are not set and `gh` is not signed in [V]. So every push is a red run [H: needs `gh run list`].

- **Fix:** set the secrets, or guard the job with `if: secrets.CLOUDFLARE_API_TOKEN != ''` until they are.

#### F11. Budgets should be per route and enforced (IMPROVE)

- Shared JS is about 120 KB here and 146 KB in OpenJellyKit, with 160–184 KB total per tool page there [V].
- After F1, adopt OpenJellyKit's per-route budget file and check (`page-weight.config.json`) as a build failure, not a document line.
- Starting budgets: about 150 KB shared and about 200 KB total per tool route, then ratchet down.

### P3: refinements and longer term

- **F12. Offline** (service worker; OpenJellyKit has one with build-consistent chunk lists [V, K1]). Valuable for a "runs on your device" product, but only after tools exist. Until then the mockup's "Works offline" chip must not ship [V: mockup-v2].
- **F13. Observability without tracking.** Use Cloudflare's zone analytics (server-side, no JS) for traffic and nothing client-side. Leave out OpenJellyKit's Sentry and Vercel Analytics (`src/site/error-reporter.ts`, `SiteAnalytics.tsx`) [V]: they contradict the promise and would be blocked by F3 anyway.
- **F14. Recent and Saved** (localStorage), **Ctrl K search** over a build-time JSON index (OpenJellyKit emits `search-index.json` [V]).
- **F15. Nits.**
  - `@tanstack/react-devtools` and `@tanstack/react-router-devtools` are runtime `dependencies` but are dev-only [V].
  - The `$category` home-page workaround deserves a test asserting `/hi/` behaviour if a second locale ever ships.

## 5. Greenfield design: what I would build today

### Options considered

| Option                                                                   | For                                                                                                                                              | Against                                                                                                                                              | Verdict                                                              |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **A. Astro with React islands**                                          | Least JS on catalogue pages (≈0); one island per tool                                                                                            | 845 tools become islands with hand-placed boundaries; Ctrl K, recent and saved need cross-island state; SPA navigation lost; migration of everything | Cuts ~30 KB of router and runtime per landing, not 10×. Not worth it |
| **B. Fork OpenJellyKit (Next 16 static export)**                         | 845 tools on day one; site-health, budgets, service worker, licence gate already there                                                           | Abandons the owner's TanStack and edtech alignment; Next's churn; we inherit its page shell, telemetry and copy we would rewrite anyway              | Credible. Close second                                               |
| **C. TanStack Start platform plus the imported OpenJellyKit tool layer** | Keeps what is good here (URLs, prerender, i18n seam, lint, deploy); the tool layer has 0 Next imports, so it drops in; our shell and look on top | ~450k lines of code we did not write; adapter for the registry and page chrome; two component systems for a while                                    | **Chosen**                                                           |

C over B: the parts of OpenJellyKit worth having are framework-agnostic, and the parts that are Next-specific (page shell, telemetry, routing) are exactly the parts we would replace anyway for the v2 look and our URL scheme. If the spike shows the adapter is harder than expected, B is the fallback; the decision is cheap to revisit because tools are the same code either way.

### Architecture

```mermaid
flowchart LR
  subgraph build["Build time (vp build)"]
    M["tools/*/*/meta.ts<br/>(eager glob)"] --> CAT["catalogue<br/>+ search-index.json"]
    CAT --> PR["prerender every route<br/>/, /tools/, /&lt;category&gt;/, /tools/&lt;slug&gt;/"]
    PR --> AUD["site-health audit<br/>+ page-weight budgets"]
  end
  subgraph cdn["Cloudflare assets-only Worker (Free)"]
    HTML["static HTML + CSP headers"]
    JS["hashed chunks: shell · shells · one per tool"]
    V["/vendor/*.wasm (pinned)"]
  end
  subgraph browser["Visitor's browser"]
    SH["app shell (sidebar, Ctrl K)"] --> SL["one of 6 shells"]
    SL --> T["Tool.tsx (config)"] --> L["logic.ts / engine"]
    L -->|heavy| W["Web Worker + WASM"]
  end
  AUD --> HTML
  HTML --> SH
  JS --> SL
  V --> W
```

### Domain model and ownership

- **Tool** = one folder `src/tools/<category>/<slug>/`:
  - `meta.ts` holds the contract and the facts: slug, category, accepts, produces, limits, keywords, intro, FAQ.
  - `strings.ts` holds the words the tool shows.
  - `options.ts` holds the fields as data.
  - `logic.ts` holds pure functions, tested.
  - `Tool.tsx` configures a shell.
  - The folder is the only place a tool's rules live.
- **Engine** = shared, pure or worker-backed logic used by two or more tools (`src/engines/<name>`). It never imports React.
- **Shell** = one of six interaction patterns (text transform, file converter, calculator, inspector, visual, generator). It owns the standard states: input limits and refusal, progress, result bar, download, keyboard, touch. This is where the product's consistency comes from, and **where the v2 visual work pays off 845 times**.
- **Catalogue** = derived at build time from `meta.ts`, never hand-maintained.
- **No runtime state outside the browser.** Preferences, recent and saved live in localStorage under one versioned key.

### Product experience

- The approved v2 feel: quiet panel, hairline lists, a property-list options panel, an action bar with keyboard hints.
- The **landing** is the tool page. The tool frame is visible in the HTML, it works in one gesture (paste or drop), and the result is downloadable without a second step.
- Below the tool comes real content: what it does, privacy, limits, FAQ, and related tools.
- Directory and category pages are for browsing; Ctrl K is for returning users.

### Reliability, security, observability

- **Reliability:** static files mean nothing to fail at runtime except the user's browser. Shells own failure states, so every tool reports "too big", "unsupported" and "failed" the same way, never with a silent empty result.
- **Security:** CSP (F3), no third-party JS, pinned vendor WASM, sanitised HTML output (OpenJellyKit's `SafeHtml`).
- **Observability:** build-time health and budgets, Cloudflare request analytics, and nothing client-side.

### Deliberately omitted

Accounts, servers, a CMS, client analytics, A/B testing, a component showcase site, more than one locale before content exists, per-tool React icon components (use one SVG sprite), and a monorepo.

## 6. Current versus ideal

| Area                           | Current                                | Ideal                                                            | Class                    |
| ------------------------------ | -------------------------------------- | ---------------------------------------------------------------- | ------------------------ |
| Hosting and prerender          | static, assets-only Worker             | same                                                             | **KEEP**                 |
| URLs                           | `/tools/<slug>/`, trailing slash       | same                                                             | **KEEP**                 |
| Per-tool lazy chunks           | `import.meta.glob`                     | same, over `tools/*/*/Tool.tsx`                                  | **KEEP**                 |
| Tool production                | hand-port engines via LLM batches      | mechanical import of the OpenJellyKit layer                      | **REPLACE**              |
| Catalogue                      | one `tools.ts` array                   | generated from per-tool `meta.ts`                                | **REFACTOR**             |
| Tool page                      | name + sentence + `ClientOnly` widget  | SSR'd shell frame + content + JSON-LD                            | **IMPROVE**              |
| Category pages                 | all 12 indexed, 11 empty               | only non-empty, indexed                                          | **IMPROVE**              |
| Privacy enforcement            | lint only                              | lint + CSP                                                       | **MISSING**              |
| Design system (P01)            | 10-slice plan, ui-sdk everywhere       | tokens + shell + restyled shells/primitives; ui-sdk for overlays | **SIMPLIFY**             |
| i18n                           | Paraglide + optional segment, 1 locale | same, frozen until tool copy is per-tool                         | **KEEP** (do not extend) |
| SEO helpers                    | edtech port                            | same + JSON-LD, OG, llms.txt                                     | **KEEP** + **MISSING**   |
| Lint                           | very strict, everywhere                | strict for our code; "ported" profile for imported code          | **IMPROVE**              |
| Tests                          | infra-weighted                         | imported tool tests + site-health + smoke e2e                    | **IMPROVE**              |
| Agent docs                     | 21k lines                              | trimmed; frozen unless a shipped tool needs more                 | **SIMPLIFY**             |
| Vendored skills not used       | present                                | removed                                                          | **REMOVE**               |
| CI deploy                      | secrets unset [H]                      | set, or job guarded                                              | **IMPROVE**              |
| Offline, recent, saved, Ctrl K | none                                   | later, from OpenJellyKit                                         | **MISSING** (P3)         |

## 7. Technical debt and unnecessary complexity inventory

| Item                                                            | Where                                            | Why it is debt                                                         | Action                                                |
| --------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------- | ----------------------------------------------------- |
| Home page served via the `$category` route for non-base locales | `src/routes/{-$locale}/(catalog)/$category.tsx`  | Workaround for router ranking; surprising                              | Keep; test it if a locale ships                       |
| `Link` wrapper with a SAFETY cast                               | `src/i18n/link.tsx`                              | Type gymnastics for one locale                                         | Keep; small and tested                                |
| Build-only server entry                                         | `src/server.ts`                                  | Exists only for Paraglide at prerender                                 | Keep                                                  |
| Central catalogue and messages                                  | `src/catalog/tools.ts`, `messages/en.json`       | Merge hotspot; copy not localisable                                    | Refactor (F4)                                         |
| 15.6k lines of vendored skills                                  | `.agents/skills/vercel-*`, `shadcn`, `ui-sdk`, … | Context weight; partly irrelevant (Next-centric)                       | Keep `ui-sdk` and `shadcn`; drop the rest unless used |
| P01 plan and review                                             | `.agents/prds/platform/P01-design-system/`       | ~500 + ~400 lines for one tool                                         | Cut to 4 slices (§9)                                  |
| Lint stack                                                      | `lint/` (4.6k lines)                             | Strong but tuned for hand-written code; will fight 450k imported lines | Add a "ported" profile                                |
| Runtime devtools dependencies                                   | `package.json`                                   | Wrong dependency section                                               | Move to devDependencies                               |

## 8. Missing or incomplete capabilities

1. **About 550 working tools** (F1). Everything else is secondary.
2. Page content per tool (intro, how-to, FAQ, limits, related tools) (F2).
3. CSP and HSTS (F3).
4. Site-health audit and per-route budgets as build failures (F9, F11).
5. JSON-LD, Open Graph images, `llms.txt` (F8).
6. Search (Ctrl K) over a build-time index; recent and saved (F14).
7. Offline (F12).
8. Agent access (A01: MCP and WebMCP). OpenJellyKit's typed `meta.ts` accepts/produces contract is what makes this cheap later.

## 9. Phased roadmap

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  title 16tools: from 1 tool to the full catalogue
  section Phase 0 · decide
  Spike: import OpenJellyKit text category (75 tools) :p0, 2026-12-14, 3d
  Go / no-go review                     :milestone, 2026-12-17, 0d
  section Phase 1 · catalogue
  Import all categories + registry glob :p1, after p0, 5d
  Test harness fix, fmt, ported lint profile :p1b, after p0, 3d
  CSP + HSTS + noindex empty pages      :p1c, 2026-12-14, 1d
  Site-health audit + route budgets     :p1d, after p1, 2d
  section Phase 2 · look
  Tokens + app shell (sidebar, top bar) :p2, after p0, 4d
  Restyle 6 shells + ui primitives (v2) :p2b, after p1, 6d
  section Phase 3 · reach
  Tool page content, JSON-LD, OG, llms.txt :p3, after p2b, 7d
  Ctrl K, recent/saved                  :p3b, after p2b, 4d
  section Phase 4 · later
  Offline service worker                :p4, after p3, 4d
  Second locale (decision first)        :p4b, after p3, 10d
```

**Phase 0: decide with evidence (2–3 days, reversible, on a branch).**

- Copy OpenJellyKit's `engines`, `lib`, `shells`, `ui`, `strings` and `tools/text` into a branch.
- Add the `meta.ts`/`Tool.tsx` glob registry and render through `/tools/<slug>/`.
- Install the dependencies that category needs.
- Fix the testing-library skew.
- **Go if** all 75 text tools prerender and work, their tests pass, shared JS is at most about 150 KB, and the build stays green. **No-go** falls back to option B (fork) or a narrower import.

**Phase 1: catalogue (1–2 weeks).**

- Import all categories.
- Map categories.
- Remove `src/app` and `src/site` equivalents, Sentry and Vercel Analytics.
- Move LGPL `libheif` and the MP3 encoder to separate files under `/vendor` (allowed since 2026-12-13).
- Add the "ported" lint profile.
- Add CSP and HSTS, and noindex empty pages; these two can ship today, independent of everything else.
- Add the site-health audit and per-route budgets.

**Phase 2: look (1–2 weeks, in parallel with late Phase 1).**

- v2 tokens, then the app shell, then the six shells and UI primitives restyled.
- ui-sdk only for overlays (dialog, sheet, command, menu, tooltip).
- This replaces P01 Tasks 1b–7.

**Phase 3: reach (1–2 weeks).**

- Tool page content (from meta, in our voice), JSON-LD, OG and `llms.txt`.
- Ctrl K and recent/saved.

**Phase 4: depth.**

- Offline, a second locale, and agent access (A01).

**Dependencies and parallel work:**

- CSP and noindex are independent quick wins.
- The look can start on tokens and the shell during the spike.
- Content (Phase 3) depends on the import.

**Deliberately deferred:** a second locale, offline, and agent access.

## 10. Verification and acceptance criteria

| Claim                     | How we prove it                                                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tools work                | Imported unit tests pass (target ≥ 19,000); Playwright smoke on 20 sampled tools across 3 browsers; a manual pass on 10 file tools with real files                                    |
| Nothing leaves the device | CSP header on every HTML response; an e2e test asserts a cross-origin `fetch` is blocked; `house/no-network` stays on for all code                                                    |
| Pages are search-worthy   | Site-health audit: every sitemap URL has one `h1`, a unique title and description, a canonical, at least 150 words of main content, no broken links; no empty category in the sitemap |
| Fast                      | Per-route budgets fail the build; Lighthouse mobile on 5 representative tool pages: LCP < 2.5 s, CLS < 0.05, INP < 200 ms                                                             |
| Within platform limits    | `deploy:check` passes; < 20,000 files; no file > 25 MiB                                                                                                                               |
| Look is consistent        | All tools render through 6 shells; screenshot diff of 1 tool per shell in light and dark                                                                                              |
| Pipeline health           | Weekly count of live, verified tools; CI green on `main`                                                                                                                              |

## 11. The ten highest-value actions next

1. **Pause the hand-porting pipeline.** Do not relaunch the failed engine batch.
2. **Run the Phase 0 spike** (OpenJellyKit text category through our routes) and decide go/no-go with numbers.
3. **Ship CSP and HSTS.** Small change, makes the core promise technically true.
4. **Stop indexing empty category pages** and keep `planned` tools out of the sitemap.
5. **Set the two GitHub deploy secrets** (or guard the job) so `main` is green.
6. **Cut P01 to tokens, app shell and shell restyle.** Let the running Task 1a finish (tokens stay valid); hold 1b onward until the spike decides.
7. **Generate the catalogue from per-tool `meta.ts`** (with the import).
8. **Add the site-health audit and per-route budgets** to the build.
9. **Put tool content in the HTML:** SSR the shell frame and add intro, FAQ and JSON-LD.
10. **Freeze process growth** and trim unused vendored skills; measure live tools per week.

## 12. If I owned this for the next 12 months

- **Month 1:**
  - 500+ tools live through our shell.
  - CSP on, site-health green, budgets enforced, v2 look on all six shells.
  - Submit to Search Console.
- **Months 2–3:**
  - Content quality on the top 100 tools by search demand: written intros, how-to and FAQ, plus screenshots.
  - Ctrl K search; recent and saved.
  - Fix the 18 benchmark tools OpenJellyKit lacks (K2).
- **Months 4–6:**
  - Offline/PWA install.
  - The second locale with the highest demand-to-effort ratio, if Search Console shows non-English demand, with per-tool translated strings.
  - Agent access: `llms.txt`, WebMCP on tool pages.
- **Months 7–12:**
  - Depth over breadth: make the 50 most-used tools best-in-class (batch everything, large-file workers, keyboard-complete).
  - Prune tools nobody uses.
  - Keep the stack boring: no servers, no accounts, no client analytics.
  - The moat is trust (provably local), speed and polish, not tool count.

I would not spend this year on process documents, a component showcase, or hand-re-deriving logic that already exists under MIT with tests.

## 13. Challenging my own conclusions

- **The strongest case for the current plan:**
  - Hand-porting yields code we understand, written to our strict standard, in our structure.
  - It avoids importing 450k lines and 100 dependencies of unknown quality that we would then own.
  - Agentic pipelines are getting cheaper, so throughput may rise.
  - It also limits provenance exposure to what we actually port.
- **Where my plan could be worse:**
  - We inherit OpenJellyKit's bugs, bundle choices and some tools we would not have built.
  - Two component systems coexist for a while.
  - The "ported" lint profile is a real quality concession.
  - If OpenJellyKit's provenance is challenged (K1: the repo was a 6,056-file drop that presents itself as openjellykit.com), a takedown would hit the whole catalogue, not a few tools. The owner accepted this risk on 2026-12-13; it should stay a conscious choice.
- **Assumptions I am making:**
  - That OpenJellyKit's 98% test pass rate reflects working tools. Tests can be shallow; the spike's manual checks are there to catch that.
  - That the adapter is thin, because of the 0 Next imports. Shells and `ui` may still assume Next conventions; the spike will show it.
- **What an equally capable engineer might disagree with:**
  - (a) Forking OpenJellyKit outright (option B) is simpler than adapting.
  - (b) Astro would serve a search-driven site better by shipping less JS.
  - (c) Strict lint on all code is worth the slower start.

  All three are defensible. My choice rests on keeping the platform that already works and moving the effort to where users feel it.

- **Removed from this audit as not worth it:**
  - Replacing the edtech SEO port (works, done).
  - Ripping out the i18n segment (cheaper to keep).
  - Changing the URL scheme (ours is better).
  - Moving off Cloudflare (it is free and fits).
- **The smallest set of changes with the largest effect:** actions 1–4 in §11. Spike, CSP, noindex empty pages, green CI.

## Not evaluated

- Real-device performance on the live site (no Lighthouse run).
- Whether GitHub Actions runs are actually failing (`gh` not authenticated).
- OpenJellyKit tool quality beyond its own test results.
- Search demand per tool.
- Accessibility of OpenJellyKit's shells under our tokens.
