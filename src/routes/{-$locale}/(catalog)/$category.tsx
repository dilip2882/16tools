import { createFileRoute, notFound } from "@tanstack/react-router";

import { HomePage } from "#/components/catalog/home-page";
import { ToolList } from "#/components/catalog/tool-list";
import { BASE_LOCALE, isLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";
import { publicSeo } from "#/seo/site";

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
  head: ({ loaderData, params }) => {
    if (!loaderData) return {};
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
      <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        {m.catalog__category_title({ category: data.category.name })}
      </h1>
      <p className="mt-2 max-w-3xl text-ink-faint">{data.category.description}</p>
      <div className="mt-6">
        <ToolList tools={data.tools} />
      </div>
    </main>
  );
}
