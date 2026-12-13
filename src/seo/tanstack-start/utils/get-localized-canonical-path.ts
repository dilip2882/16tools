import {
  normalizeCanonicalPath,
  type TrailingSlash,
} from "#/seo/tanstack-start/utils/normalize-canonical-path";

/**
 * Prefix a path with the locale, unless it is the base locale: the base locale is
 * unprefixed, every other locale is a leading segment.
 */
export function getLocalizedCanonicalPath({
  baseLocale,
  canonicalPath,
  locale,
  trailingSlash = "never",
}: {
  baseLocale?: string;
  canonicalPath: `/${string}`;
  locale?: string;
  trailingSlash?: TrailingSlash;
}): `/${string}` {
  const normalizedPath = normalizeCanonicalPath(canonicalPath, trailingSlash);

  if (!locale || locale === baseLocale) {
    return normalizedPath;
  }

  if (normalizedPath === "/") {
    return trailingSlash === "always" ? `/${locale}/` : `/${locale}`;
  }

  return `/${locale}${normalizedPath}`;
}
