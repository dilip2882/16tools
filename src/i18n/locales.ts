import { baseLocale, locales as compiledLocales } from "./paraglide/runtime.js";
import * as paths from "./paths";

// `project.inlang/settings.json` is the source of truth for which locales exist; this adds only
// what a language picker and `<html>` need. `dir` is explicit: the RTL set is a product decision.

export type Locale = (typeof compiledLocales)[number];
export type Direction = "ltr" | "rtl";

export interface LocaleInfo {
  readonly code: Locale;
  /** Endonym, so every entry reads correctly whichever language is active. */
  readonly label: string;
  readonly dir: Direction;
}

const LABELS: Readonly<Record<Locale, string>> = { en: "English" };
const RTL: ReadonlySet<string> = new Set(["ar", "fa", "he", "ur"]);

export const LOCALE_CODES: readonly Locale[] = compiledLocales;
export const BASE_LOCALE: Locale = baseLocale;
export const LOCALES: readonly LocaleInfo[] = compiledLocales.map((code) => ({
  code,
  label: LABELS[code],
  dir: RTL.has(code) ? "rtl" : "ltr",
}));

const RULE: paths.LocaleRule = { locales: LOCALE_CODES, base: BASE_LOCALE };
const CODES: ReadonlySet<string> = new Set(LOCALE_CODES);

export function isLocale(value: string): value is Locale {
  return CODES.has(value);
}

export function directionOf(locale: Locale): Direction {
  return RTL.has(locale) ? "rtl" : "ltr";
}

export function stripLocalePrefix(path: string): string {
  return paths.stripLocalePrefix(path, RULE);
}

export function localeFromPathname(pathname: string): Locale {
  const locale = paths.localeFromPathname(pathname, RULE);
  return isLocale(locale) ? locale : BASE_LOCALE;
}

export function localizePath(path: string, locale: Locale): string {
  return paths.localizePath(path, locale, RULE);
}

/** The locale a route renders: `params.locale` is absent for the base locale. */
export function routeLocale(param: string | undefined): Locale {
  return param !== undefined && isLocale(param) ? param : BASE_LOCALE;
}
