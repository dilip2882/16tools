import { BASE_LOCALE, LOCALE_CODES, routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";
import { generateTanStackStartSeo } from "#/seo/tanstack-start/generate-tanstack-start-seo";
import type {
  GenerateTanStackStartSeoParams,
  TanStackStartSeoHead,
  TanStackStartSeoSite,
} from "#/seo/tanstack-start/types";
import { SITE } from "#/site";

// The app's seam to the SEO helpers (ported from the owner's edtech repo, `packages/seo`): it
// injects the origin, the locales and the trailing-slash rule. Routes import from here only.

const SEO_SITE = {
  applicationName: SITE.name,
  baseUrl: SITE.origin,
  defaultImages: [
    {
      url: "/og.png",
      width: 1200,
      height: 630,
      type: "image/png",
      alt: "16tools: free tools that run in your browser",
    },
  ],
  defaultTitle: SITE.name,
  defaultTwitterCard: "summary_large_image",
  siteName: SITE.name,
  titleTemplate: `%s · ${SITE.name}`,
  trailingSlash: "always",
} satisfies TanStackStartSeoSite;

type PublicSeoOptions = Pick<
  GenerateTanStackStartSeoParams,
  "title" | "description" | "scripts"
> & {
  /** Locale-stripped route path with its trailing slash, e.g. `/tools/word-counter/`. */
  canonicalPath: `/${string}`;
  /** `params.locale` from the `{-$locale}` segment (absent for the base locale). */
  locale: string | undefined;
};

/** Head for an indexable page: title, description, canonical, hreflang, Open Graph, Twitter. */
export function publicSeo({
  canonicalPath,
  locale,
  ...options
}: PublicSeoOptions): TanStackStartSeoHead {
  const resolved = routeLocale(locale);
  return generateTanStackStartSeo({
    ...options,
    description: options.description ?? m.site__description({}, { locale: resolved }),
    site: SEO_SITE,
    robots: { index: true, follow: true },
    alternates: { canonicalPath, locale: resolved, locales: LOCALE_CODES, baseLocale: BASE_LOCALE },
  });
}

/** Head for a page that must stay out of search results (the 404 page). */
export function noindexSeo(title: string): TanStackStartSeoHead {
  return generateTanStackStartSeo({
    site: SEO_SITE,
    title,
    robots: { index: false, follow: false },
  });
}
