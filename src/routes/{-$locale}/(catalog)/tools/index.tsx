import { createFileRoute, useHydrated, useLocation } from "@tanstack/react-router";

import { useKeywordIndex } from "#/catalog/keyword-index";
import { filterToolsByQuery, parseToolSearch } from "#/catalog/search-params";
import { CategoryChips } from "#/components/catalog/category-chips";
import { ToolRow, toolListClass } from "#/components/catalog/tool-list";
import { GridIcon, SearchIcon } from "#/components/site/icons";
import { Link } from "#/i18n/link";
import { localeFromPathname, localizePath, routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";

export const Route = createFileRoute("/{-$locale}/(catalog)/tools/")({
  loader: async () => {
    const catalog = await import("#/catalog");
    return {
      // Rows only: keywords load on the first search (keyword-index.ts), `host` is never shown.
      groups: catalog.liveCategories().map((category) => ({
        category,
        tools: catalog.toolsIn(category.id).map((tool) => ({
          slug: tool.slug,
          category: tool.category,
          title: tool.title,
          description: tool.description,
        })),
      })),
    };
  },
  head: async ({ loaderData, params }) => {
    const locale = routeLocale(params.locale);
    const [{ publicSeo }, { listingJsonLd }] = await Promise.all([
      import("#/seo/site"),
      import("#/seo/json-ld"),
    ]);
    const groups = loaderData?.groups ?? [];
    const total = groups.reduce((sum, group) => sum + group.tools.length, 0);
    const items = groups.map(({ category }) => ({
      name: category.pageTitle,
      path: `/${category.id}/` as const,
    }));
    const name = m.catalog__all_tools_title({}, { locale });
    const description = m.catalog__all_tools_description({ count: total }, { locale });
    return publicSeo({
      canonicalPath: "/tools/",
      locale: params.locale,
      title: name,
      description,
      scripts: [
        listingJsonLd({ name, description, path: "/tools/", items }, [
          { name: m.nav__home({}, { locale }), path: "/" },
          { name, path: "/tools/" },
        ]),
      ],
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

  const keywords = useKeywordIndex(q !== "");
  const visibleGroups = groups.flatMap(({ category, tools }) => {
    const searchable = tools.map((tool) => ({ ...tool, keywords: keywords?.get(tool.slug) ?? [] }));
    const matches = filterToolsByQuery(searchable, q);
    return matches.length > 0 ? [{ category, tools: matches }] : [];
  });
  const isEmpty = q.length > 0 && visibleGroups.length === 0;
  const categories = groups.map((group) => group.category);
  const total = groups.reduce((sum, group) => sum + group.tools.length, 0);

  return (
    <main>
      <header className="mx-auto w-full max-w-6xl px-4 pt-10 pb-6 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[11px] border border-border text-foreground">
            <GridIcon className="size-5" />
          </span>
          <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-foreground sm:text-[32px]">
            {m.catalog__all_tools_title()}
          </h1>
          <span className="mt-1.5 text-[14px] tabular-nums text-muted-foreground">{total}</span>
        </div>
        <p className="mt-3 max-w-3xl text-[16px] text-pretty text-muted-foreground">
          {m.catalog__all_tools_description({ count: total })}
        </p>
        {/* Plain GET form: it submits to /tools/?q=… before hydration too. */}
        <form method="get" action={action} role="search" className="mt-5 flex max-w-2xl gap-2">
          <label className="relative flex min-w-0 flex-1 items-center">
            <SearchIcon className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" />
            <input
              ref={(el) => {
                if (el && el.value !== q) el.value = q;
              }}
              type="search"
              name="q"
              aria-label={m.nav__search_tools()}
              placeholder={m.catalog__search_placeholder()}
              className="h-11 w-full rounded-[10px] border border-input bg-background pr-3 pl-10 text-[15px] text-foreground placeholder:text-muted-foreground"
            />
          </label>
          <button
            type="submit"
            className="hidden h-11 shrink-0 items-center rounded-[10px] bg-foreground sm:inline-flex px-4 text-[14px] font-medium text-background hover:opacity-90"
          >
            {m.nav__search_tools()}
          </button>
        </form>
      </header>

      <CategoryChips categories={categories} />

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pt-6 sm:px-6">
        {isEmpty ? (
          <div className="rounded-xl border border-border bg-background px-4 py-12 text-center">
            <p className="text-[14px] text-muted-foreground">
              {m.catalog__search_empty({ query: q })}
            </p>
          </div>
        ) : (
          visibleGroups.map(({ category, tools }) => (
            <section
              key={category.id}
              aria-labelledby={`group-${category.id}`}
              className="[content-visibility:auto] [contain-intrinsic-size:auto_900px]"
            >
              <div className="mb-3 flex items-center gap-2.5">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: `var(--cat-${category.id})` }}
                  aria-hidden="true"
                />
                <h2
                  id={`group-${category.id}`}
                  className="text-[18px] font-semibold tracking-[-0.015em] text-foreground"
                >
                  {category.name}
                </h2>
                <span className="text-[13px] tabular-nums text-muted-foreground">
                  {tools.length}
                </span>
                <Link
                  to="/$category/"
                  params={{ category: category.id }}
                  className="ml-auto text-[13.5px] text-muted-foreground hover:text-foreground"
                >
                  {m.catalog__see_all()}
                </Link>
              </div>
              <ul className={toolListClass}>
                {tools.map((tool) => (
                  <ToolRow key={tool.slug} tool={tool} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </main>
  );
}
