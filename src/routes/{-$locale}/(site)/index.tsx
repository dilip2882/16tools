import { createFileRoute } from "@tanstack/react-router";

import { HomePage } from "#/components/home";
import { routeLocale } from "#/i18n/locales";
import { localeLinks } from "#/i18n/seo";

// Serves `/` only: a localized home (`/hi/`) is matched by `$category` instead, see there.
export const Route = createFileRoute("/{-$locale}/(site)/")({
  head: ({ params }) => ({ links: localeLinks("/", routeLocale(params.locale)) }),
  component: HomePage,
});
