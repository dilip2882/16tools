import { expect, test } from "vite-plus/test";

import { localeFromPathname, localizePath, stripLocalePrefix, type LocaleRule } from "./paths";

const rule: LocaleRule = { locales: ["en", "hi"], base: "en" };

test("stripLocalePrefix removes locale and route-pattern segments", () => {
  expect(stripLocalePrefix("/", rule)).toBe("/");
  expect(stripLocalePrefix("/tools/", rule)).toBe("/tools/");
  expect(stripLocalePrefix("/hi/tools/", rule)).toBe("/tools/");
  expect(stripLocalePrefix("/hi/", rule)).toBe("/");
  expect(stripLocalePrefix("/hi", rule)).toBe("/");
  expect(stripLocalePrefix("/{-$locale}/tools/$slug/", rule)).toBe("/tools/$slug/");
  expect(stripLocalePrefix("/hi/hi/tools/", rule)).toBe("/tools/");
  expect(stripLocalePrefix("/history/", rule)).toBe("/history/");
});

test("localeFromPathname reads the first segment", () => {
  expect(localeFromPathname("/", rule)).toBe("en");
  expect(localeFromPathname("/tools/", rule)).toBe("en");
  expect(localeFromPathname("/hi/", rule)).toBe("hi");
  expect(localeFromPathname("/hi/tools/word-counter/", rule)).toBe("hi");
  expect(localeFromPathname("/xx/tools/", rule)).toBe("en");
});

test("localizePath keeps the base unprefixed and never doubles a prefix", () => {
  expect(localizePath("/tools/", "en", rule)).toBe("/tools/");
  expect(localizePath("/tools/", "hi", rule)).toBe("/hi/tools/");
  expect(localizePath("/", "hi", rule)).toBe("/hi/");
  expect(localizePath("/hi/tools/", "hi", rule)).toBe("/hi/tools/");
  expect(localizePath("/hi/tools/", "en", rule)).toBe("/tools/");
});
