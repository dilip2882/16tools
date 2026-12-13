import type {
  TanStackStartSeoAlternates,
  TanStackStartSeoLinkTag,
} from "#/seo/tanstack-start/types";
import { getLocalizedCanonicalPath } from "#/seo/tanstack-start/utils/get-localized-canonical-path";
import type { TrailingSlash } from "#/seo/tanstack-start/utils/normalize-canonical-path";
import { resolveRelativePathToAbsoluteUrl } from "#/seo/tanstack-start/utils/resolve-relative-path-to-absolute-url";

/**
 * Canonical link for the current locale, one `hreflang` alternate per locale,
 * and an `x-default` alternate pointing at the base locale URL.
 */
export function generateTanStackStartAlternateLinks({
  baseLocale,
  baseUrl,
  canonicalPath,
  locale,
  locales,
  trailingSlash,
}: TanStackStartSeoAlternates & {
  baseUrl: string;
  trailingSlash?: TrailingSlash;
}): TanStackStartSeoLinkTag[] {
  const links: TanStackStartSeoLinkTag[] = [
    {
      href: resolveRelativePathToAbsoluteUrl(
        getLocalizedCanonicalPath({ baseLocale, canonicalPath, locale, trailingSlash }),
        { baseUrl },
      ),
      rel: "canonical",
    },
  ];

  if (!locales?.length) {
    return links;
  }

  for (const currentLocale of locales) {
    links.push({
      href: resolveRelativePathToAbsoluteUrl(
        getLocalizedCanonicalPath({
          baseLocale,
          canonicalPath,
          locale: currentLocale,
          trailingSlash,
        }),
        { baseUrl },
      ),
      hrefLang: currentLocale,
      rel: "alternate",
    });
  }

  if (baseLocale) {
    links.push({
      href: resolveRelativePathToAbsoluteUrl(
        getLocalizedCanonicalPath({
          baseLocale,
          canonicalPath,
          locale: baseLocale,
          trailingSlash,
        }),
        { baseUrl },
      ),
      hrefLang: "x-default",
      rel: "alternate",
    });
  }

  return links;
}
