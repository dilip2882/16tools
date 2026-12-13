import { ClientOnly, createFileRoute, notFound } from "@tanstack/react-router";
import { Suspense } from "react";

import { findCategory, findTool } from "#/catalog";
import { routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";
import { localeLinks } from "#/i18n/seo";
import { SITE } from "#/site";
import { toolWidget } from "#/tools/load";

export const Route = createFileRoute("/{-$locale}/(catalog)/tools/$slug")({
  loader: ({ params }) => {
    const tool = findTool(params.slug);
    if (!tool) throw notFound();
    return { tool, category: findCategory(tool.category) };
  },
  head: ({ loaderData, params }) =>
    loaderData
      ? {
          meta: [
            { title: `${loaderData.tool.name} · ${SITE.name}` },
            { name: "description", content: loaderData.tool.summary },
          ],
          links: localeLinks(`/tools/${loaderData.tool.slug}/`, routeLocale(params.locale)),
        }
      : {},
  component: ToolPage,
});

function ToolPage() {
  const { tool, category } = Route.useLoaderData();
  const Widget = toolWidget(tool.slug);
  const loading = <p className="text-neutral-500">{m.tool__loading()}</p>;

  return (
    <main className="mx-auto max-w-5xl p-8">
      <p className="text-sm text-neutral-500">{category?.name}</p>
      <h1 className="text-3xl font-bold">{tool.name}</h1>
      <p className="mt-2 text-neutral-600">{tool.summary}</p>
      <section className="mt-8">
        {Widget ? (
          // The widget reads files and browser APIs, so the prerendered HTML carries the page copy
          // and the widget mounts after hydration.
          <ClientOnly fallback={loading}>
            <Suspense fallback={loading}>
              <Widget />
            </Suspense>
          </ClientOnly>
        ) : (
          <p className="rounded-md border border-dashed border-neutral-300 p-6 text-neutral-500">
            {m.tool__coming_soon()}
          </p>
        )}
      </section>
      <p className="mt-8 text-sm text-neutral-500">{m.tool__privacy_note()}</p>
    </main>
  );
}
