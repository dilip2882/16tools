import settings from "../i18n/project.inlang/settings.json" with { type: "json" };
import { localizePath, type LocaleRule } from "../i18n/paths";
import { SITE } from "../site";
import { categories } from "./categories";
import { tools } from "./tools";

// Read from the inlang settings, not the compiled runtime: `vite.config.ts` imports this before
// Paraglide has compiled anything.
const RULE: LocaleRule = { locales: settings.locales, base: settings.baseLocale };

/** Every indexable page, locale-stripped, with its trailing slash. */
export function pagePaths(): string[] {
  return [
    "/",
    "/tools/",
    ...categories.map((category) => `/${category.id}/`),
    ...tools.map((tool) => `/tools/${tool.slug}/`),
  ];
}

/** One prerendered page per path and shipped locale, with `hreflang` sitemap alternates. */
export function prerenderPages() {
  return pagePaths().flatMap((path) => {
    const alternateRefs =
      RULE.locales.length < 2
        ? undefined
        : [
            ...RULE.locales.map((code) => ({
              hreflang: code,
              href: `${SITE.origin}${localizePath(path, code, RULE)}`,
            })),
            { hreflang: "x-default", href: `${SITE.origin}${localizePath(path, RULE.base, RULE)}` },
          ];
    return RULE.locales.map((code) => ({
      path: localizePath(path, code, RULE),
      sitemap: alternateRefs ? { alternateRefs } : {},
    }));
  });
}
