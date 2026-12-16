import settings from "#/i18n/project.inlang/settings.json" with { type: "json" };
import { localizePath, type LocaleRule } from "#/i18n/paths";
import { generateTanStackStartAlternateLinks } from "#/seo/tanstack-start/utils/generate-tanstack-start-alternate-links";
import { SITE } from "#/site";
import { TOOLS, liveCategories } from "./index";

// Read from the inlang settings, not the compiled runtime: `vite.config.ts` imports this before
// Paraglide has compiled anything.
const RULE: LocaleRule = { locales: settings.locales, base: settings.baseLocale };

/** Site path of a tool page, without the locale segment. Always ends in a slash. */
export function toolPath(slug: string): `/${string}` {
  return `/tools/${slug}/`;
}

/** Every indexable page, locale-stripped, with its trailing slash. */
export function pagePaths(): `/${string}`[] {
  return [
    "/",
    "/tools/",
    "/about/",
    "/privacy/",
    "/licences/",
    ...liveCategories().map((category) => `/${category.id}/` as const),
    ...TOOLS.map((tool) => toolPath(tool.slug)),
  ];
}

/** Sitemap `hreflang` alternates, built by the same helper as each page's head links. */
function alternateRefs(path: `/${string}`) {
  return generateTanStackStartAlternateLinks({
    baseUrl: SITE.origin,
    canonicalPath: path,
    locale: RULE.base,
    locales: RULE.locales,
    baseLocale: RULE.base,
    trailingSlash: "always",
  }).flatMap((link) =>
    link.rel === "alternate" && link.hrefLang ? [{ hreflang: link.hrefLang, href: link.href }] : [],
  );
}

/** One prerendered page per path and shipped locale; alternates only once there are two locales. */
export function prerenderPages() {
  return pagePaths().flatMap((path) =>
    RULE.locales.map((code) => ({
      path: localizePath(path, code, RULE),
      sitemap: RULE.locales.length > 1 ? { alternateRefs: alternateRefs(path) } : {},
    })),
  );
}
