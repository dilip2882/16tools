import { createFileRoute, notFound } from "@tanstack/react-router";

import { HomePage } from "#/components/catalog/home-page";
import { ToolList } from "#/components/catalog/tool-list";
import { BASE_LOCALE, isLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";

export const Route = createFileRoute("/{-$locale}/(catalog)/$category")({
  loader: async ({ params }) => {
    const catalog = await import("#/catalog");
    // The router matches `/hi/` here as category "hi" (a required param outranks the optional
    // locale), so a shipped locale code is that locale's home page. Category ids are words and
    // never collide with locale codes.
    if (params.locale === undefined && isLocale(params.category)) {
      if (params.category === BASE_LOCALE) throw notFound();
      return {
        kind: "home",
        locale: params.category,
        categories: catalog.liveCategories(),
      } as const;
    }
    const category = catalog.findLiveCategory(params.category);
    if (!category) throw notFound();
    return { kind: "category", category, tools: catalog.toolsIn(category.id) } as const;
  },
  head: async ({ loaderData, params }) => {
    if (!loaderData) return {};
    const { publicSeo } = await import("#/seo/site");
    if (loaderData.kind === "home") {
      return publicSeo({
        canonicalPath: "/",
        locale: loaderData.locale,
        title: m.home__title({}, { locale: loaderData.locale }),
      });
    }
    return publicSeo({
      canonicalPath: `/${loaderData.category.id}/`,
      locale: params.locale,
      title: loaderData.category.pageTitle,
      description: loaderData.category.description,
    });
  },
  component: CategoryPage,
});

function CategoryPage() {
  const data = Route.useLoaderData();
  if (data.kind === "home") return <HomePage categories={data.categories} />;
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span
            className="size-[7px] shrink-0 rounded-full"
            style={{ backgroundColor: `var(--cat-${data.category.id})` }}
            aria-hidden="true"
          />
          <h1 className="text-[21px] font-semibold tracking-[-0.015em] text-foreground">
            {m.catalog__category_title({ category: data.category.name })}
          </h1>
          <span className="text-[13px] tabular-nums text-muted-foreground">
            {data.tools.length}
          </span>
        </div>
        <p className="mt-1 max-w-3xl text-[13.5px] text-muted-foreground">
          {data.category.description}
        </p>
      </header>
      <ToolList tools={data.tools} />
    </main>
  );
}
