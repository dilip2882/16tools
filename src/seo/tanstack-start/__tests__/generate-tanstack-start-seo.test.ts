import { describe, expect, test } from "vite-plus/test";

import { generateTanStackStartSeo } from "#/seo/tanstack-start/generate-tanstack-start-seo";
import type {
  GenerateTanStackStartSeoParams,
  TanStackStartSeoMetaTag,
  TanStackStartSeoSite,
} from "#/seo/tanstack-start/types";

/** The base locale `en` is unprefixed; the rest are prefixed. */
const LOCALES = ["en", "es", "hi", "ar"] as const;
const BASE_LOCALE = "en";

const baseSite = {
  applicationName: "Example",
  baseUrl: "https://example.com",
  defaultDescription: "A full-stack TanStack Start + Hono + Drizzle starter template.",
  defaultImages: [
    {
      alt: "Example default social card",
      height: 630,
      type: "image/png",
      url: "/tanstack-dashboard.png",
      width: 1200,
    },
  ],
  defaultKeywords: ["TanStack Start", "Hono", "Drizzle ORM"],
  defaultTitle: "Example",
  defaultTwitterCard: "summary_large_image",
  siteName: "Example",
  titleTemplate: "%s | Example",
  twitterCreator: "@starter_creator",
  twitterSite: "@startertemplate",
} satisfies TanStackStartSeoSite;

function createSubject(overrides: Partial<GenerateTanStackStartSeoParams> = {}) {
  return generateTanStackStartSeo({
    site: baseSite,
    ...overrides,
  });
}

function createLocalizedSubject(
  overrides: Omit<Partial<GenerateTanStackStartSeoParams>, "alternates"> & {
    alternates?: Omit<
      NonNullable<GenerateTanStackStartSeoParams["alternates"]>,
      "baseLocale" | "locales"
    >;
  } = {},
) {
  const { alternates, ...rest } = overrides;
  return createSubject({
    ...rest,
    alternates: alternates
      ? { ...alternates, baseLocale: BASE_LOCALE, locales: LOCALES }
      : undefined,
  });
}

function getMetaByName(meta: TanStackStartSeoMetaTag[] | undefined, name: string) {
  return meta?.find((tag) => "name" in tag && tag.name === name);
}

function getMetaByProperty(meta: TanStackStartSeoMetaTag[] | undefined, property: string) {
  return meta?.find((tag) => "property" in tag && tag.property === property);
}

function getAllMetaByProperty(meta: TanStackStartSeoMetaTag[] | undefined, property: string) {
  return meta?.filter(
    (tag): tag is Extract<TanStackStartSeoMetaTag, { property: string }> =>
      "property" in tag && tag.property === property,
  );
}

function getTitle(meta: TanStackStartSeoMetaTag[] | undefined) {
  return meta?.find(
    (tag): tag is Extract<TanStackStartSeoMetaTag, { title: string }> => "title" in tag,
  );
}

describe("generateTanStackStartSeo", () => {
  describe("happy path behavior", () => {
    test("builds a route head with templated titles, localized alternates, social meta, and robots tags", () => {
      const result = createLocalizedSubject({
        alternates: {
          canonicalPath: "/pricing",
          locale: "es",
        },
        description: "Plans and pricing for every team size.",
        images: [
          {
            alt: "Pricing banner",
            height: 720,
            type: "image/webp",
            url: "/og/pricing.webp",
            width: 1280,
          },
        ],
        openGraphType: "website",
        robots: {
          follow: false,
          index: false,
          maxImagePreview: "large",
          noarchive: true,
        },
        title: "Pricing",
      });

      expect(getTitle(result.meta)).toEqual({
        title: "Pricing | Example",
      });
      expect(getMetaByName(result.meta, "description")).toEqual({
        content: "Plans and pricing for every team size.",
        name: "description",
      });
      expect(getMetaByProperty(result.meta, "og:title")).toEqual({
        content: "Pricing | Example",
        property: "og:title",
      });
      expect(getMetaByProperty(result.meta, "og:type")).toEqual({
        content: "website",
        property: "og:type",
      });
      expect(getMetaByProperty(result.meta, "og:url")).toEqual({
        content: "https://example.com/es/pricing",
        property: "og:url",
      });
      expect(getMetaByProperty(result.meta, "og:locale")).toEqual({
        content: "es",
        property: "og:locale",
      });
      expect(getMetaByProperty(result.meta, "og:image")).toEqual({
        content: "https://example.com/og/pricing.webp",
        property: "og:image",
      });
      expect(getMetaByName(result.meta, "twitter:title")).toEqual({
        content: "Pricing | Example",
        name: "twitter:title",
      });
      expect(getMetaByName(result.meta, "twitter:image")).toEqual({
        content: "https://example.com/og/pricing.webp",
        name: "twitter:image",
      });
      expect(getMetaByName(result.meta, "robots")).toEqual({
        content: "noindex, nofollow, noarchive, max-image-preview:large",
        name: "robots",
      });
      expect(getMetaByName(result.meta, "googlebot")).toEqual({
        content: "noindex, nofollow, noarchive, max-image-preview:large",
        name: "googlebot",
      });

      // Canonical is the current locale; alternates cover every locale plus x-default.
      expect(result.links).toEqual([
        {
          href: "https://example.com/es/pricing",
          rel: "canonical",
        },
        {
          href: "https://example.com/pricing",
          hrefLang: "en",
          rel: "alternate",
        },
        {
          href: "https://example.com/es/pricing",
          hrefLang: "es",
          rel: "alternate",
        },
        {
          href: "https://example.com/hi/pricing",
          hrefLang: "hi",
          rel: "alternate",
        },
        {
          href: "https://example.com/ar/pricing",
          hrefLang: "ar",
          rel: "alternate",
        },
        {
          href: "https://example.com/pricing",
          hrefLang: "x-default",
          rel: "alternate",
        },
      ]);
    });
  });

  describe("locale URLs", () => {
    test.each([
      {
        expectedCanonical: "https://example.com/",
        locale: "en",
        name: "base locale on the root path omits the locale prefix",
        path: "/",
      },
      {
        expectedCanonical: "https://example.com/pricing",
        locale: "en",
        name: "base locale keeps the path unprefixed",
        path: "/pricing",
      },
      {
        expectedCanonical: "https://example.com/es",
        locale: "es",
        name: "non-base locale on the root path adds exactly one prefix",
        path: "/",
      },
      {
        expectedCanonical: "https://example.com/es/pricing",
        locale: "es",
        name: "non-base locale prefixes the path",
        path: "/pricing",
      },
      {
        expectedCanonical: "https://example.com/hi/pricing",
        locale: "hi",
        name: "trailing slashes are normalized before prefixing",
        path: "/pricing/",
      },
    ])("$name", ({ expectedCanonical, locale, path }) => {
      const result = createLocalizedSubject({
        alternates: {
          // SAFETY: every `path` in this table is a string literal starting with "/".
          canonicalPath: path as `/${string}`,
          locale,
        },
      });

      expect(result.links?.[0]).toEqual({
        href: expectedCanonical,
        rel: "canonical",
      });
      expect(getMetaByProperty(result.meta, "og:url")).toEqual({
        content: expectedCanonical,
        property: "og:url",
      });
    });

    test("points x-default at the unprefixed base-locale URL", () => {
      const result = createLocalizedSubject({
        alternates: {
          canonicalPath: "/pricing",
          locale: "ar",
        },
      });

      const xDefault = result.links?.find((link) => link.hrefLang === "x-default");
      expect(xDefault).toEqual({
        href: "https://example.com/pricing",
        hrefLang: "x-default",
        rel: "alternate",
      });
    });
  });

  describe("robots and indexing", () => {
    test("emits noindex, nofollow for app routes", () => {
      const result = createLocalizedSubject({
        robots: {
          follow: false,
          index: false,
        },
      });

      expect(getMetaByName(result.meta, "robots")).toEqual({
        content: "noindex, nofollow",
        name: "robots",
      });
      expect(getMetaByName(result.meta, "googlebot")).toEqual({
        content: "noindex, nofollow",
        name: "googlebot",
      });
    });

    test("emits no robots tag at all when robots is omitted (indexable by default)", () => {
      const result = createSubject();

      expect(getMetaByName(result.meta, "robots")).toBeUndefined();
      expect(getMetaByName(result.meta, "googlebot")).toBeUndefined();
    });

    test("serializes robots directives in a stable, crawler-friendly order", () => {
      const result = createSubject({
        robots: {
          maxImagePreview: "standard",
          noarchive: true,
          noimageindex: true,
          nosnippet: true,
        },
      });

      expect(getMetaByName(result.meta, "robots")).toEqual({
        content: "index, follow, noarchive, noimageindex, nosnippet, max-image-preview:standard",
        name: "robots",
      });
    });
  });

  describe("article times", () => {
    test("emits article:published_time and article:modified_time when given", () => {
      const result = createSubject({
        article: {
          modifiedTime: "2026-12-11T10:00:00.000Z",
          publishedTime: "2026-12-01T00:00:00.000Z",
        },
        openGraphType: "article",
      });

      expect(getMetaByProperty(result.meta, "article:published_time")).toEqual({
        content: "2026-12-01T00:00:00.000Z",
        property: "article:published_time",
      });
      expect(getMetaByProperty(result.meta, "article:modified_time")).toEqual({
        content: "2026-12-11T10:00:00.000Z",
        property: "article:modified_time",
      });
    });

    test("emits only article:published_time when no modified time is correct", () => {
      const result = createSubject({
        article: { publishedTime: "2026-12-01T00:00:00.000Z" },
        openGraphType: "article",
      });

      expect(getMetaByProperty(result.meta, "article:published_time")).toEqual({
        content: "2026-12-01T00:00:00.000Z",
        property: "article:published_time",
      });
      expect(getMetaByProperty(result.meta, "article:modified_time")).toBeUndefined();
    });

    test("emits no article times when none are given", () => {
      const result = createSubject();

      expect(getAllMetaByProperty(result.meta, "article:published_time")).toEqual([]);
      expect(getAllMetaByProperty(result.meta, "article:modified_time")).toEqual([]);
    });
  });

  describe("images and keywords", () => {
    test("resolves relative Open Graph and Twitter image URLs to absolute URLs", () => {
      const result = createSubject({
        images: [
          {
            alt: "Primary social image",
            url: "/og/primary.png",
          },
        ],
      });

      expect(getMetaByProperty(result.meta, "og:image")).toEqual({
        content: "https://example.com/og/primary.png",
        property: "og:image",
      });
      expect(getMetaByName(result.meta, "twitter:image")).toEqual({
        content: "https://example.com/og/primary.png",
        name: "twitter:image",
      });
    });

    test("leaves already-absolute image URLs untouched and keeps every og:image", () => {
      const result = createSubject({
        images: [
          {
            alt: "Primary social image",
            url: "https://cdn.example.com/social/primary.png",
          },
          {
            alt: "Secondary social image",
            height: 900,
            type: "image/jpeg",
            url: "/social/secondary.jpg",
            width: 1600,
          },
        ],
      });

      expect(getMetaByName(result.meta, "twitter:image")).toEqual({
        content: "https://cdn.example.com/social/primary.png",
        name: "twitter:image",
      });
      expect(getAllMetaByProperty(result.meta, "og:image")).toEqual([
        {
          content: "https://cdn.example.com/social/primary.png",
          property: "og:image",
        },
        {
          content: "https://example.com/social/secondary.jpg",
          property: "og:image",
        },
      ]);
    });

    test("uses the first resolved image for Twitter while retaining all Open Graph images", () => {
      const result = createSubject({
        images: [
          {
            alt: "Primary social image",
            url: "https://cdn.example.com/social/primary.png",
          },
          {
            height: 1200,
            url: "/social/secondary.png",
            width: 1200,
          },
        ],
      });

      expect(getMetaByName(result.meta, "twitter:image")).toEqual({
        content: "https://cdn.example.com/social/primary.png",
        name: "twitter:image",
      });
      expect(getMetaByName(result.meta, "twitter:image:alt")).toEqual({
        content: "Primary social image",
        name: "twitter:image:alt",
      });
      expect(getAllMetaByProperty(result.meta, "og:image")).toHaveLength(2);
    });

    test("emits keywords from the site defaults and allows a route override", () => {
      expect(getMetaByName(createSubject().meta, "keywords")).toEqual({
        content: "TanStack Start, Hono, Drizzle ORM",
        name: "keywords",
      });

      const overridden = createSubject({ keywords: ["pricing", "plans"] });
      expect(getMetaByName(overridden.meta, "keywords")).toEqual({
        content: "pricing, plans",
        name: "keywords",
      });
    });

    test("omits keywords when neither a route nor site default exists", () => {
      const result = generateTanStackStartSeo({
        site: {
          baseUrl: "https://example.com",
          defaultTitle: "Minimal",
        },
      });

      expect(getMetaByName(result.meta, "keywords")).toBeUndefined();
    });
  });

  describe("JSON-LD passthrough", () => {
    test("includes prebuilt application/ld+json scripts in order", () => {
      const result = createSubject({
        scripts: [
          {
            children: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "Example",
            }),
            type: "application/ld+json",
          },
          {
            children: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "Starter Studio",
            }),
            type: "application/ld+json",
          },
        ],
      });

      expect(result.scripts).toEqual([
        {
          children: '{"@context":"https://schema.org","@type":"WebSite","name":"Example"}',
          type: "application/ld+json",
        },
        {
          children:
            '{"@context":"https://schema.org","@type":"Organization","name":"Starter Studio"}',
          type: "application/ld+json",
        },
      ]);
    });
  });

  describe("fallback precedence and edge cases", () => {
    test("falls back to site defaults when title, description, and images are omitted", () => {
      const result = createSubject();

      expect(getTitle(result.meta)).toEqual({
        title: "Example | Example",
      });
      expect(getMetaByName(result.meta, "description")).toEqual({
        content: "A full-stack TanStack Start + Hono + Drizzle starter template.",
        name: "description",
      });
      expect(getMetaByProperty(result.meta, "og:image")).toEqual({
        content: "https://example.com/tanstack-dashboard.png",
        property: "og:image",
      });
      expect(getMetaByName(result.meta, "twitter:image")).toEqual({
        content: "https://example.com/tanstack-dashboard.png",
        name: "twitter:image",
      });
    });

    test("treats an empty images array as a request to use default images", () => {
      const result = createSubject({
        images: [],
        title: "Pricing",
      });

      expect(getMetaByProperty(result.meta, "og:image")).toEqual({
        content: "https://example.com/tanstack-dashboard.png",
        property: "og:image",
      });
    });

    test("omits description tags entirely when neither a route nor site description exists", () => {
      const result = generateTanStackStartSeo({
        site: {
          baseUrl: "https://example.com",
          defaultTitle: "Minimal",
        },
        title: "Minimal",
      });

      expect(getMetaByName(result.meta, "description")).toBeUndefined();
      expect(getMetaByProperty(result.meta, "og:description")).toBeUndefined();
      expect(getMetaByName(result.meta, "twitter:description")).toBeUndefined();
    });

    test("supports title templates without a %s placeholder by appending them consistently", () => {
      const result = generateTanStackStartSeo({
        site: {
          baseUrl: "https://example.com",
          defaultTitle: "Example",
          titleTemplate: "| Example",
        },
        title: "Account",
      });

      expect(getTitle(result.meta)).toEqual({
        title: "Account | Example",
      });
      expect(getMetaByProperty(result.meta, "og:title")).toEqual({
        content: "Account | Example",
        property: "og:title",
      });
    });
  });

  describe("regression-prone SEO cases", () => {
    test("adds document meta only when explicitly requested at the root", () => {
      const withDocumentMeta = createSubject({
        includeDocumentMeta: true,
      });
      const withoutDocumentMeta = createSubject({
        includeDocumentMeta: false,
      });

      expect(withDocumentMeta.meta).toEqual(
        expect.arrayContaining([
          { charSet: "utf-8" },
          {
            content: "width=device-width, initial-scale=1",
            name: "viewport",
          },
          {
            content: "Example",
            name: "application-name",
          },
          {
            content: "on",
            httpEquiv: "x-dns-prefetch-control",
          },
        ]),
      );
      expect(withoutDocumentMeta.meta).not.toEqual(
        expect.arrayContaining([
          { charSet: "utf-8" },
          {
            content: "width=device-width, initial-scale=1",
            name: "viewport",
          },
        ]),
      );
    });

    test("still emits og:locale even when alternates are not fully configured", () => {
      const result = createSubject({
        alternates: {
          canonicalPath: "/pricing",
          locale: "es",
        },
      });

      expect(result.links).toEqual([
        {
          href: "https://example.com/es/pricing",
          rel: "canonical",
        },
      ]);
      expect(getMetaByProperty(result.meta, "og:locale")).toEqual({
        content: "es",
        property: "og:locale",
      });
    });
  });

  describe("contract invariants", () => {
    test("never returns undefined entries in meta, links, or scripts arrays", () => {
      const result = createLocalizedSubject({
        alternates: {
          canonicalPath: "/pricing/",
          locale: "ar",
        },
        includeDocumentMeta: true,
        robots: {
          follow: false,
          index: false,
        },
        scripts: [{ children: "{}", type: "application/ld+json" }],
      });

      expect(result.meta?.every(Boolean)).toBe(true);
      expect(result.links?.every(Boolean)).toBe(true);
      expect(result.scripts?.every(Boolean)).toBe(true);
    });

    test("keeps document title, og:title, and twitter:title aligned for every title scenario", () => {
      const cases = [
        {
          expected: "Example | Example",
          name: "default title with template",
          title: undefined,
        },
        {
          expected: "Pricing | Example",
          name: "custom title with template",
          title: "Pricing",
        },
      ];

      for (const testCase of cases) {
        const result = createSubject({
          title: testCase.title,
        });

        expect(getTitle(result.meta)?.title).toBe(testCase.expected);
        expect(getMetaByProperty(result.meta, "og:title")).toEqual({
          content: testCase.expected,
          property: "og:title",
        });
        expect(getMetaByName(result.meta, "twitter:title")).toEqual({
          content: testCase.expected,
          name: "twitter:title",
        });
      }
    });
  });
});

// 16tools addition: a static site serves `<path>/index.html`, so canonical URLs keep the slash.
describe("trailingSlash: always", () => {
  const site = { ...baseSite, trailingSlash: "always" } satisfies TanStackStartSeoSite;

  test("canonical and hreflang paths end with a slash", () => {
    const head = generateTanStackStartSeo({
      site,
      alternates: {
        baseLocale: BASE_LOCALE,
        canonicalPath: "/tools/word-counter",
        locale: "hi",
        locales: LOCALES,
      },
    });
    expect(head.links).toEqual([
      { rel: "canonical", href: "https://example.com/hi/tools/word-counter/" },
      { rel: "alternate", hrefLang: "en", href: "https://example.com/tools/word-counter/" },
      { rel: "alternate", hrefLang: "es", href: "https://example.com/es/tools/word-counter/" },
      { rel: "alternate", hrefLang: "hi", href: "https://example.com/hi/tools/word-counter/" },
      { rel: "alternate", hrefLang: "ar", href: "https://example.com/ar/tools/word-counter/" },
      { rel: "alternate", hrefLang: "x-default", href: "https://example.com/tools/word-counter/" },
    ]);
  });

  test("the root stays `/` and a localized root is `/<locale>/`", () => {
    const head = generateTanStackStartSeo({
      site,
      alternates: { baseLocale: BASE_LOCALE, canonicalPath: "/", locale: "es", locales: LOCALES },
    });
    expect(head.links?.[0]).toEqual({ rel: "canonical", href: "https://example.com/es/" });
    expect(head.links?.at(-1)).toEqual({
      rel: "alternate",
      hrefLang: "x-default",
      href: "https://example.com/",
    });
  });
});
