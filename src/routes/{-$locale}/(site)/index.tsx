import { createFileRoute } from "@tanstack/react-router";

import { HomePage } from "#/components/catalog/home-page";
import { routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";

// Serves `/` only: a localized home (`/hi/`) is matched by `$category` instead, see there.
// The catalogue is imported inside the loader so it stays out of the bundle every page loads.
export const Route = createFileRoute("/{-$locale}/(site)/")({
  loader: async () => (await import("#/catalog/home")).homeData(),
  head: async ({ params }) => {
    const locale = routeLocale(params.locale);
    const [{ publicSeo }, { websiteJsonLd }] = await Promise.all([
      import("#/seo/site"),
      import("#/seo/json-ld"),
    ]);
    return publicSeo({
      canonicalPath: "/",
      locale: params.locale,
      title: m.home__title({}, { locale }),
      scripts: [websiteJsonLd(m.site__description({}, { locale }), locale)],
    });
  },
  component: Home,
});

function Home() {
  return <HomePage data={Route.useLoaderData()} />;
}
