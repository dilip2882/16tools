import type { ResolvedTool } from "#/lib/tool";
import type { TanStackStartSeoScriptTag } from "#/seo/tanstack-start/types";
import { SITE } from "#/site";

interface Crumb {
  name: string;
  path: `/${string}`;
}

interface WebApplicationNode {
  "@type": "WebApplication";
  "@id": string;
  name: string;
  description: string;
  url: string;
  applicationCategory: "UtilitiesApplication";
  operatingSystem: "Any";
  isAccessibleForFree: true;
  offers: { "@type": "Offer"; price: "0"; priceCurrency: "USD" };
}

interface BreadcrumbNode {
  "@type": "BreadcrumbList";
  itemListElement: { "@type": "ListItem"; position: number; name: string; item: string }[];
}

interface FaqNode {
  "@type": "FAQPage";
  mainEntity: {
    "@type": "Question";
    name: string;
    acceptedAnswer: { "@type": "Answer"; text: string };
  }[];
}

interface WebSiteNode {
  "@type": "WebSite";
  "@id": string;
  name: string;
  url: string;
  description: string;
  inLanguage: string;
  potentialAction: {
    "@type": "SearchAction";
    target: { "@type": "EntryPoint"; urlTemplate: string };
    "query-input": "required name=search_term_string";
  };
}

interface CollectionPageNode {
  "@type": "CollectionPage";
  "@id": string;
  name: string;
  description: string;
  url: string;
  isPartOf: { "@id": string };
  mainEntity: {
    "@type": "ItemList";
    numberOfItems: number;
    itemListElement: { "@type": "ListItem"; position: number; url: string; name: string }[];
  };
}

interface ListingItem {
  name: string;
  path: `/${string}`;
}

interface StructuredData {
  "@context": "https://schema.org";
  "@graph": (WebApplicationNode | BreadcrumbNode | FaqNode | WebSiteNode | CollectionPageNode)[];
}

/** A page that lists other pages: its name, address and copy, and the pages in the order shown. */
export interface Listing {
  name: string;
  description: string;
  path: `/${string}`;
  items: readonly ListingItem[];
}

const WEBSITE_ID = `${SITE.origin}/#website`;

/** `<` is escaped so text from a tool's copy can never close the script element early. */
function scriptTag(data: StructuredData): TanStackStartSeoScriptTag {
  return {
    type: "application/ld+json",
    children: JSON.stringify(data).replaceAll("<", String.raw`\u003c`),
  };
}

function breadcrumb(crumbs: readonly Crumb[]): BreadcrumbNode {
  return {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: `${SITE.origin}${crumb.path}`,
    })),
  };
}

/** A tool page: the free web app itself, where it sits, and its questions and answers. */
export function toolJsonLd(
  tool: ResolvedTool,
  crumbs: readonly Crumb[],
): TanStackStartSeoScriptTag {
  const url = `${SITE.origin}/tools/${tool.slug}/`;
  const graph: StructuredData["@graph"] = [
    {
      "@type": "WebApplication",
      "@id": `${url}#app`,
      name: tool.title,
      description: tool.description,
      url,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    breadcrumb(crumbs),
  ];
  if (tool.faq.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: tool.faq.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    });
  }
  return scriptTag({ "@context": "https://schema.org", "@graph": graph });
}

/** The home page: the site itself, with the all-tools search as its search action. */
export function websiteJsonLd(description: string, locale: string): TanStackStartSeoScriptTag {
  return scriptTag({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        name: SITE.name,
        url: `${SITE.origin}/`,
        description,
        inLanguage: locale,
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${SITE.origin}/tools/?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  });
}

/** A category (its tools) or the all-tools page (the categories): a collection, and where it sits. */
export function listingJsonLd(
  listing: Listing,
  crumbs: readonly Crumb[],
): TanStackStartSeoScriptTag {
  const url = `${SITE.origin}${listing.path}`;
  return scriptTag({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#page`,
        name: listing.name,
        description: listing.description,
        url,
        isPartOf: { "@id": WEBSITE_ID },
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: listing.items.length,
          itemListElement: listing.items.map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            url: `${SITE.origin}${item.path}`,
            name: item.name,
          })),
        },
      },
      breadcrumb(crumbs),
    ],
  });
}
