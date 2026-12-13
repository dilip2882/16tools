// The path <-> locale rule every localized helper shares. Pure: the locale list is passed in,
// so the rule is testable with locales the project does not ship yet.
//
// The base locale is unprefixed (`/tools/`); every other locale is a leading segment
// (`/hi/tools/`). Paths keep the router's trailing slash.

/** The optional locale segment every page route sits under; TanStack Router matches the literal. */
export const LOCALE_ROUTE_PREFIX = "{-$locale}" as const;

export interface LocaleRule {
  readonly locales: readonly string[];
  readonly base: string;
}

/** Removes the route-pattern segment and any locale segments: `/hi/tools/` → `/tools/`. */
export function stripLocalePrefix(path: string, rule: LocaleRule): string {
  if (!path || path === "/") return path;
  let clean = path;
  while (clean.startsWith(`/${LOCALE_ROUTE_PREFIX}`)) {
    clean = clean.slice(LOCALE_ROUTE_PREFIX.length + 1) || "/";
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const locale of rule.locales) {
      if (clean === `/${locale}` || clean === `/${locale}/`) return "/";
      if (clean.startsWith(`/${locale}/`)) {
        clean = clean.slice(locale.length + 1);
        changed = true;
        break;
      }
    }
  }
  return clean;
}

/** The locale a pathname renders: a shipped non-base first segment, otherwise the base. */
export function localeFromPathname(pathname: string, rule: LocaleRule): string {
  const [first] = pathname.split("/").filter(Boolean);
  return first !== undefined && first !== rule.base && rule.locales.includes(first)
    ? first
    : rule.base;
}

/** The URL path that renders `locale` for an app path; any locale already on it is replaced. */
export function localizePath(path: string, locale: string, rule: LocaleRule): string {
  const clean = stripLocalePrefix(path, rule);
  if (locale === rule.base) return clean;
  return clean === "/" ? `/${locale}/` : `/${locale}${clean}`;
}
