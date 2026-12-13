# Folder structure

One package. No workspaces, no `packages/*`, no `apps/*`. Shared code is a folder under `src/`, imported with the `#/` alias (`package.json` `imports`, mirrored in `tsconfig.json`).

```text
.
├── AGENTS.md, CLAUDE.md, README.md
├── .agents/                 agent system (rules, skills, agents, prds, notes, issues, research, NOW.md)
├── public/                  copied verbatim to dist/client: _headers, robots.txt, icons
├── src/
│   ├── routes/              TanStack file routes under {-$locale}/ in route groups (site)/, (catalog)/ — thin pages only
│   ├── seo/                 head builder ported from edtech (tanstack-start/) + the app seam site.ts
│   ├── i18n/                Paraglide project, messages/<locale>.json, localized Link, hreflang (see i18n rule)
│   ├── catalog/             the tool + category registry and prerender paths (source of truth)
│   ├── tools/<slug>/        one tool: index.tsx (widget, default export) + logic *.ts + *.test.ts
│   ├── tools/widget.tsx     lazy widget registry + <ToolWidget> (one chunk per tool)
│   ├── engines/<name>/      shared engines used by many tools (planned: raster, pdf, media, …)
│   ├── components/          app-level components (tool list, page shell, file drop, download)
│   ├── ui/                  design-system components (planned, PRD P01)
│   ├── lib/                 tiny shared helpers with no React (planned)
│   ├── server.ts            build-time server entry (prerender only): Paraglide locale per page
│   ├── site.ts              site name and origin
│   ├── router.tsx, styles.css, routeTree.gen.ts (generated: never edit)
├── lint/                    lint gate: config.ts, vendored anti-slop/ (MIT), house/ rules + tests
├── vite.config.ts           Vite+ config: fmt, test, staged, Start prerender + sitemap; lint from lint/config.ts
├── wrangler.jsonc           assets-only Cloudflare Worker
└── skills-lock.json         pinned vendored skills
```

## Where a new thing goes

| You are adding…                           | Put it in                                                |
| ----------------------------------------- | -------------------------------------------------------- |
| A tool                                    | `src/tools/<slug>/` + an entry in `src/catalog/tools.ts` |
| Logic two or more tools share             | `src/engines/<engine>/` (see [engines](engines.md))      |
| A React component two or more tools share | `src/components/`                                        |
| A design-system primitive                 | `src/ui/` (via the shadcn CLI once P01 lands)            |
| A page that is not a tool                 | `src/routes/` + its path in `src/catalog/paths.ts`       |
| A static file served as-is                | `public/`                                                |
| UI text                                   | a key in `src/i18n/messages/en.json`, read with `m.*()`  |

## Import direction

`routes → components → tools → engines → lib`; `i18n` is usable from routes, components and tool widgets, never from engines. Never the reverse; a tool never imports another tool (move the shared part into an engine). `catalog` is data and may be imported from anywhere except engines.
