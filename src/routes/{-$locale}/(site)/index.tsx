import { createFileRoute } from "@tanstack/react-router";

import { HomePage } from "#/components/home";
import { m } from "#/i18n/messages";
import { routeLocale } from "#/i18n/locales";
import { publicSeo } from "#/seo/site";

// Serves `/` only: a localized home (`/hi/`) is matched by `$category` instead, see there.
export const Route = createFileRoute("/{-$locale}/(site)/")({
  head: ({ params }) =>
    publicSeo({
      canonicalPath: "/",
      locale: params.locale,
      title: m.home__title({}, { locale: routeLocale(params.locale) }),
    }),
  component: HomePage,
});
