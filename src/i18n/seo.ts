import { SITE } from "#/site";

import { BASE_LOCALE, LOCALE_CODES, localizePath, type Locale } from "./locales";

/**
 * The canonical URL for a page in `locale`, plus one `hreflang` alternate per shipped locale and
 * `x-default` (the base locale). With a single locale only the canonical is emitted.
 * `path` is the locale-stripped app path with its trailing slash, e.g. `/tools/word-counter/`.
 */
export function localeLinks(path: string, locale: Locale) {
  const url = (code: Locale) => `${SITE.origin}${localizePath(path, code)}`;
  const links: Array<{ rel: string; href: string; hrefLang?: string }> = [
    { rel: "canonical", href: url(locale) },
  ];
  if (LOCALE_CODES.length < 2) return links;
  for (const code of LOCALE_CODES)
    links.push({ rel: "alternate", hrefLang: code, href: url(code) });
  links.push({ rel: "alternate", hrefLang: "x-default", href: url(BASE_LOCALE) });
  return links;
}
