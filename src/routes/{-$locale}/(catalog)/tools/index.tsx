import { createFileRoute } from "@tanstack/react-router";

import { tools } from "#/catalog";
import { ToolList } from "#/components/tool-list";
import { routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";
import { localeLinks } from "#/i18n/seo";
import { SITE } from "#/site";

export const Route = createFileRoute("/{-$locale}/(catalog)/tools/")({
  head: ({ params }) => {
    const locale = routeLocale(params.locale);
    return {
      meta: [{ title: `${m.catalog__all_tools_title({}, { locale })} · ${SITE.name}` }],
      links: localeLinks("/tools/", locale),
    };
  },
  component: AllTools,
});

function AllTools() {
  return (
    <main className="mx-auto max-w-5xl p-8">
      <h1 className="text-3xl font-bold">{m.catalog__all_tools_title()}</h1>
      <ToolList tools={tools} />
    </main>
  );
}
