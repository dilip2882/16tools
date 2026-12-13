import { ClientOnly, createFileRoute, notFound } from "@tanstack/react-router";
import { Suspense } from "react";

import { findCategory, findTool } from "#/catalog";
import { m } from "#/i18n/messages";
import { publicSeo } from "#/seo/site";
import { ToolWidget, hasWidget } from "#/tools/widget";

export const Route = createFileRoute("/{-$locale}/(catalog)/tools/$slug")({
  loader: ({ params }) => {
    const tool = findTool(params.slug);
    if (!tool) throw notFound();
    return { tool, category: findCategory(tool.category) };
  },
  head: ({ loaderData, params }) =>
    loaderData
      ? publicSeo({
          canonicalPath: `/tools/${loaderData.tool.slug}/`,
          locale: params.locale,
          title: loaderData.tool.name,
          description: loaderData.tool.summary,
        })
      : {},
  component: ToolPage,
});

function ToolPage() {
  const { tool, category } = Route.useLoaderData();
  const loading = <p className="text-muted-foreground">{m.tool__loading()}</p>;

  return (
    <main className="mx-auto max-w-5xl p-8">
      <p className="text-sm text-muted-foreground">{category?.name}</p>
      <h1 className="text-3xl font-bold">{tool.name}</h1>
      <p className="mt-2 text-muted-foreground">{tool.summary}</p>
      <section className="mt-8">
        {hasWidget(tool.slug) ? (
          // The widget reads files and browser APIs, so the prerendered HTML carries the page copy
          // and the widget mounts after hydration.
          <ClientOnly fallback={loading}>
            <Suspense fallback={loading}>
              <ToolWidget slug={tool.slug} />
            </Suspense>
          </ClientOnly>
        ) : (
          <p className="rounded-md border border-dashed border-input p-6 text-muted-foreground">
            {m.tool__coming_soon()}
          </p>
        )}
      </section>
      <p className="mt-8 text-sm text-muted-foreground">{m.tool__privacy_note()}</p>
    </main>
  );
}
