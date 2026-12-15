import { createFileRoute } from "@tanstack/react-router";

import { HomePage } from "#/components/catalog/home-page";
import { routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";

// Serves `/` only: a localized home (`/hi/`) is matched by `$category` instead, see there.
// The catalogue is imported inside the loader so it stays out of the bundle every page loads.
export const Route = createFileRoute("/{-$locale}/(site)/")({
  loader: async () => ({ categories: (await import("#/catalog")).liveCategories() }),
  head: async ({ params }) => {
    const { publicSeo } = await import("#/seo/site");
    return publicSeo({
      canonicalPath: "/",
      locale: params.locale,
      title: m.home__title({}, { locale: routeLocale(params.locale) }),
    });
  },
  component: Home,
});

function Home() {
  return <HomePage categories={Route.useLoaderData().categories} />;
}
