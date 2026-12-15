import { Fragment } from "react";
import { createFileRoute, useHydrated, useLocation } from "@tanstack/react-router";

import { filterToolsByQuery, parseToolSearch } from "#/catalog/search-params";
import { ToolRow, toolListClass } from "#/components/catalog/tool-list";
import { SearchIcon } from "#/components/site/icons";
import { Link } from "#/i18n/link";
import { localeFromPathname, localizePath, routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";

export const Route = createFileRoute("/{-$locale}/(catalog)/tools/")({
  loader: async () => {
    const catalog = await import("#/catalog");
    return {
      groups: catalog
        .liveCategories()
        .map((category) => ({ category, tools: catalog.toolsIn(category.id) })),
    };
  },
  head: async ({ params }) => {
    const { publicSeo } = await import("#/seo/site");
    return publicSeo({
      canonicalPath: "/tools/",
      locale: params.locale,
      title: m.catalog__all_tools_title({}, { locale: routeLocale(params.locale) }),
    });
  },
  component: AllTools,
});

function AllTools() {
  const { groups } = Route.useLoaderData();
  const searchStr = useLocation({ select: (location) => location.searchStr });
  const pathname = useLocation({ select: (location) => location.pathname });
  // The page is prerendered without ?q, so the first render after load must not filter: a list
  // that differs from the HTML would throw it away and render all 845 rows again.
  const hydrated = useHydrated();
  const q = hydrated ? (parseToolSearch(searchStr).q ?? "") : "";
  const action = localizePath("/tools/", localeFromPathname(pathname));

  const visibleGroups = groups.flatMap(({ category, tools }) => {
    const matches = filterToolsByQuery(tools, q);
    return matches.length > 0 ? [{ category, tools: matches }] : [];
  });
  const isEmpty = q.length > 0 && visibleGroups.length === 0;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-5">
        <h1 className="text-[21px] font-semibold tracking-[-0.015em] text-foreground">
          {m.catalog__all_tools_title()}
        </h1>
        <p className="mt-1 text-[13.5px] text-muted-foreground">{m.site__description()}</p>
        {/* Plain GET form: it submits to /tools/?q=… before hydration too. */}
        <form method="get" action={action} role="search" className="mt-4 flex items-center gap-2">
          <input
            ref={(el) => {
              if (el && el.value !== q) el.value = q;
            }}
            type="search"
            name="q"
            aria-label={m.nav__search_tools()}
            placeholder={m.catalog__search_placeholder()}
            className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-[13.5px] text-foreground placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            aria-label={m.nav__search_tools()}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-[13px] font-medium text-foreground hover:bg-muted"
          >
            <SearchIcon className="size-4 text-muted-foreground" />
            <span className="hidden sm:inline">{m.nav__search_tools()}</span>
          </button>
        </form>
      </header>

      {isEmpty ? (
        <div className="rounded-lg border border-border bg-background px-4 py-12 text-center">
          <p className="text-[14px] text-muted-foreground">
            {m.catalog__search_empty({ query: q })}
          </p>
        </div>
      ) : (
        <ul className={toolListClass}>
          {visibleGroups.map(({ category, tools }) => (
            <Fragment key={category.id}>
              <li className="flex items-center gap-2 bg-muted/50 px-4 py-2">
                <span
                  className="size-[7px] shrink-0 rounded-full"
                  style={{ backgroundColor: `var(--cat-${category.id})` }}
                  aria-hidden="true"
                />
                <span className="font-[550] text-foreground">{category.name}</span>
                <span className="text-[13px] tabular-nums text-muted-foreground">
                  {tools.length}
                </span>
                <Link
                  to="/$category/"
                  params={{ category: category.id }}
                  className="ml-auto text-[13px] text-muted-foreground hover:text-foreground"
                >
                  {m.catalog__see_all()}
                </Link>
              </li>
              {tools.map((tool) => (
                <ToolRow key={tool.slug} tool={tool} />
              ))}
            </Fragment>
          ))}
        </ul>
      )}
    </main>
  );
}
