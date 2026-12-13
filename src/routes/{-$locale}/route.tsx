import { Outlet, createFileRoute, notFound } from "@tanstack/react-router";

import { BASE_LOCALE, isLocale } from "#/i18n/locales";

// The optional locale segment every page sits under: absent for the base locale (`/tools/`), or a
// shipped non-base code (`/hi/tools/`). An unknown segment and an explicit `/en/…` are 404s: the
// site is static, so there is no redirect, and only canonical URLs are prerendered.
export const Route = createFileRoute("/{-$locale}")({
  beforeLoad: ({ params }) => {
    const { locale } = params;
    if (locale === undefined) return;
    if (!isLocale(locale) || locale === BASE_LOCALE) throw notFound();
  },
  component: Outlet,
});
