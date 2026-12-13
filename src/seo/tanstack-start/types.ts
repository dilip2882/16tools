export type TanStackStartSeoMetaTag =
  | { title: string }
  | { charSet: string }
  | { content: string; httpEquiv: string }
  | { content: string; name: string }
  | { content: string; property: string };

export interface TanStackStartSeoLinkTag {
  as?: string;
  crossOrigin?: "" | "anonymous" | "use-credentials";
  href: string;
  hrefLang?: string;
  rel: string;
  /** `icon`/`apple-touch-icon`: the pixel dimensions a browser or iOS needs to choose a file. */
  sizes?: string;
  type?: string;
}

export interface TanStackStartSeoScriptTag {
  children: string;
  type: "application/ld+json";
}

export interface TanStackStartSeoHead {
  links?: TanStackStartSeoLinkTag[];
  meta?: TanStackStartSeoMetaTag[];
  scripts?: TanStackStartSeoScriptTag[];
}

export interface TanStackStartSeoImage {
  alt?: string;
  height?: number;
  type?:
    | "image/apng"
    | "image/avif"
    | "image/gif"
    | "image/jpeg"
    | "image/png"
    | "image/svg+xml"
    | "image/webp";
  url: string;
  width?: number;
}

export interface TanStackStartSeoRobots {
  follow?: boolean;
  index?: boolean;
  maxImagePreview?: "large" | "none" | "standard";
  noarchive?: boolean;
  noimageindex?: boolean;
  nosnippet?: boolean;
}

export interface TanStackStartSeoSite {
  applicationName?: string;
  baseUrl: string;
  defaultDescription?: string;
  defaultImages?: TanStackStartSeoImage[];
  defaultKeywords?: readonly string[];
  defaultTitle: string;
  defaultTwitterCard?: "app" | "player" | "summary" | "summary_large_image";
  siteName?: string;
  titleTemplate?: string;
  /** How canonical and hreflang paths end. Default `never`; a static `<path>/index.html` site uses `always`. */
  trailingSlash?: "always" | "never";
  twitterCreator?: string;
  twitterSite?: string;
}

/**
 * Locale inputs for canonical and alternate links. The package never imports a
 * locale registry: the consuming app passes its own `locales` and `baseLocale`
 * (the base locale is unprefixed, the others are prefixed).
 */
export interface TanStackStartSeoAlternates {
  baseLocale?: string;
  canonicalPath: `/${string}`;
  locale?: string;
  locales?: readonly string[];
}

/** Open Graph article times, emitted only on an `article` page. Values are ISO 8601 strings. */
export interface TanStackStartSeoArticle {
  /** When the article was first published; `article:published_time`. */
  publishedTime?: string;
  /** When the article was last meaningfully changed; `article:modified_time`. */
  modifiedTime?: string;
}

export interface GenerateTanStackStartSeoParams {
  alternates?: TanStackStartSeoAlternates;
  article?: TanStackStartSeoArticle;
  description?: string;
  images?: TanStackStartSeoImage[];
  includeDocumentMeta?: boolean;
  keywords?: readonly string[];
  openGraphType?: "article" | "profile" | "website";
  robots?: TanStackStartSeoRobots;
  scripts?: TanStackStartSeoScriptTag[];
  site: TanStackStartSeoSite;
  title?: string;
}
