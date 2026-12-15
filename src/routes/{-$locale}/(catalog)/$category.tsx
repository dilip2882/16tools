import { createFileRoute, notFound } from "@tanstack/react-router";

import { HomePage } from "#/components/catalog/home-page";
import { CategoryChips } from "#/components/catalog/category-chips";
import { CategoryIcon } from "#/components/catalog/category-icons";
import { ToolCard } from "#/components/catalog/tool-card";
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
  if (data.kind === "home") return <HomePage data={data.home} />;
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
      <ul className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3 px-4 pt-6 sm:grid-cols-2 sm:px-6 xl:grid-cols-3">
        {data.tools.map((tool) => (
          <li key={tool.slug} className="[content-visibility:auto] [contain-intrinsic-size:auto_124px]">
            <ToolCard tool={tool} />
          </li>
        ))}
      </ul>
    </main>
  );
}
