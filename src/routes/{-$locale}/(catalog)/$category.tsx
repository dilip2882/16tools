import { createFileRoute, notFound } from "@tanstack/react-router";

import { findCategory, toolsIn } from "#/catalog";
import { HomePage } from "#/components/home";
import { ToolList } from "#/components/tool-list";
import { BASE_LOCALE, isLocale, routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";
import { localeLinks } from "#/i18n/seo";
import { SITE } from "#/site";

export const Route = createFileRoute("/{-$locale}/(catalog)/$category")({
  loader: ({ params }) => {
    // The router matches `/hi/` here as category "hi" (a required param outranks the optional
    // locale), so a shipped locale code is that locale's home page. Category ids are words and
    // never collide with locale codes.
    if (params.locale === undefined && isLocale(params.category)) {
      if (params.category === BASE_LOCALE) throw notFound();
      return { kind: "home", locale: params.category } as const;
    }
    const category = findCategory(params.category);
    if (!category) throw notFound();
    return { kind: "category", category, tools: toolsIn(category.id) } as const;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return {};
    if (loaderData.kind === "home") return { links: localeLinks("/", loaderData.locale) };
    const locale = routeLocale(params.locale);
    const title = m.catalog__category_title({ category: loaderData.category.name }, { locale });
    return {
      meta: [
        { title: `${title} · ${SITE.name}` },
        { name: "description", content: loaderData.category.summary },
      ],
      links: localeLinks(`/${loaderData.category.id}/`, locale),
    };
  },
  component: CategoryPage,
});

function CategoryPage() {
  const data = Route.useLoaderData();
  if (data.kind === "home") return <HomePage />;
  return (
    <main className="mx-auto max-w-5xl p-8">
      <h1 className="text-3xl font-bold">
        {m.catalog__category_title({ category: data.category.name })}
      </h1>
      <p className="mt-2 text-neutral-600">{data.category.summary}</p>
      <ToolList tools={data.tools} />
    </main>
  );
}
