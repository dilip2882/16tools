import { createFileRoute, notFound } from "@tanstack/react-router";

import { ToolPage } from "#/components/tool/tool-page";
import { routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";
import { toolJsonLd } from "#/seo/json-ld";
import { publicSeo } from "#/seo/site";

export const Route = createFileRoute("/{-$locale}/(catalog)/tools/$slug")({
  loader: async ({ params }) => {
    const data = await (await import("#/catalog/tool-page")).loadToolPage(params.slug);
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return {};
    const { tool, category } = loaderData;
    const locale = routeLocale(params.locale);
    return publicSeo({
      canonicalPath: `/tools/${tool.slug}/`,
      locale: params.locale,
      title: tool.title,
      description: tool.description,
      scripts: [
        toolJsonLd(tool, [
          { name: m.nav__home({}, { locale }), path: "/" },
          { name: category.name, path: `/${category.id}/` },
          { name: tool.title, path: `/tools/${tool.slug}/` },
        ]),
      ],
    });
  },
  component: Tool,
});

function Tool() {
  return <ToolPage data={Route.useLoaderData()} />;
}
