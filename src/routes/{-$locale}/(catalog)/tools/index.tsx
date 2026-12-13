import { createFileRoute } from "@tanstack/react-router";

import { ToolList } from "#/components/catalog/tool-list";
import { routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";
import { publicSeo } from "#/seo/site";

export const Route = createFileRoute("/{-$locale}/(catalog)/tools/")({
  loader: async () => {
    const catalog = await import("#/catalog");
    return {
      groups: catalog
        .liveCategories()
        .map((category) => ({ category, tools: catalog.toolsIn(category.id) })),
    };
  },
  head: ({ params }) =>
    publicSeo({
      canonicalPath: "/tools/",
      locale: params.locale,
      title: m.catalog__all_tools_title({}, { locale: routeLocale(params.locale) }),
    }),
  component: AllTools,
});

function AllTools() {
  const { groups } = Route.useLoaderData();
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        {m.catalog__all_tools_title()}
      </h1>
      {groups.map(({ category, tools }) => (
        <section key={category.id} className="mt-8">
          <h2 className="mb-3 flex items-baseline gap-2 text-lg font-semibold text-ink">
            {category.name}
            <span className="text-sm font-normal text-ink-faint tabular-nums">{tools.length}</span>
          </h2>
          <ToolList tools={tools} />
        </section>
      ))}
    </main>
  );
}
