import { createFileRoute, notFound } from "@tanstack/react-router";

import { HomePage } from "#/components/catalog/home-page";
import { CategoryChips } from "#/components/catalog/category-chips";
import { CategoryIcon } from "#/components/catalog/category-icons";
import { ToolCard } from "#/components/catalog/tool-card";
import { featuredIn } from "#/catalog/featured";
import { BASE_LOCALE, isLocale, routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";

export const Route = createFileRoute("/{-$locale}/(catalog)/$category")({
  loader: async ({ params }) => {
    const catalog = await import("#/catalog");
    // The router matches `/hi/` here as category "hi" (a required param outranks the optional
    // locale), so a shipped locale code is that locale's home page. Category ids are words and
    // never collide with locale codes.
    if (params.locale === undefined && isLocale(params.category)) {
      if (params.category === BASE_LOCALE) throw notFound();
      const { homeData } = await import("#/catalog/home");
      return { kind: "home", locale: params.category, home: homeData() } as const;
    }
    const category = catalog.findLiveCategory(params.category);
    if (!category) throw notFound();
    return {
      kind: "category",
      category,
      categories: catalog.liveCategories(),
      tools: catalog.toolsIn(category.id),
    } as const;
  },
  head: async ({ loaderData, params }) => {
    if (!loaderData) return {};
    const [{ publicSeo }, { listingJsonLd, websiteJsonLd }] = await Promise.all([
      import("#/seo/site"),
      import("#/seo/json-ld"),
    ]);
    if (loaderData.kind === "home") {
      const locale = loaderData.locale;
      return publicSeo({
        canonicalPath: "/",
        locale,
        title: m.home__title({}, { locale }),
        scripts: [websiteJsonLd(m.site__description({}, { locale }), locale)],
      });
    }
    const { category, tools } = loaderData;
    const locale = routeLocale(params.locale);
    const path = `/${category.id}/` as const;
    return publicSeo({
      canonicalPath: path,
      locale: params.locale,
      title: category.pageTitle,
      description: category.description,
      scripts: [
        listingJsonLd(
          {
            name: category.pageTitle,
            description: category.description,
            path,
            items: tools.map((tool) => ({
              name: tool.title,
              path: `/tools/${tool.slug}/` as const,
            })),
          },
          [
            { name: m.nav__home({}, { locale }), path: "/" },
            { name: category.name, path },
          ],
        ),
      ],
    });
  },
  component: CategoryPage,
});

function CategoryPage() {
  const data = Route.useLoaderData();
  if (data.kind === "home") return <HomePage data={data.home} />;
  const featured = featuredIn(data.category.id, data.tools);
  return (
    <main>
      <header className="mx-auto w-full max-w-6xl px-4 pt-10 pb-6 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[11px] border border-border text-foreground">
            <CategoryIcon id={data.category.id} className="size-5" />
          </span>
          <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-foreground sm:text-[32px]">
            {m.catalog__category_title({ category: data.category.name })}
          </h1>
          <span className="mt-1.5 text-[14px] tabular-nums text-muted-foreground">
            {data.tools.length}
          </span>
        </div>
        <p className="mt-3 max-w-3xl text-[16px] text-pretty text-muted-foreground">
          {data.category.description}
        </p>
      </header>
      <CategoryChips categories={data.categories} />
      {featured.length > 0 && (
        <section
          aria-labelledby="featured-title"
          className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6"
        >
          <h2
            id="featured-title"
            className="mb-3 text-[13px] font-semibold tracking-[0.04em] text-muted-foreground uppercase"
          >
            {m.catalog__featured()}
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {featured.map((tool) => (
              <li key={tool.slug}>
                <ToolCard tool={tool} featured />
              </li>
            ))}
          </ul>
          <h2 className="mt-8 text-[13px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">
            {m.catalog__all_in({ category: data.category.name })}
          </h2>
        </section>
      )}
      <ul className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3 px-4 pt-6 sm:grid-cols-2 sm:px-6 xl:grid-cols-3">
        {data.tools.map((tool) => (
          <li
            key={tool.slug}
            className="[content-visibility:auto] [contain-intrinsic-size:auto_124px]"
          >
            <ToolCard tool={tool} />
          </li>
        ))}
      </ul>
    </main>
  );
}
