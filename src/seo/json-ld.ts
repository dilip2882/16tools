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

interface StructuredData {
  "@context": "https://schema.org";
  "@graph": (WebApplicationNode | BreadcrumbNode | FaqNode)[];
}

/** `<` is escaped so text from a tool's copy can never close the script element early. */
function scriptTag(data: StructuredData): TanStackStartSeoScriptTag {
  return {
    type: "application/ld+json",
    children: JSON.stringify(data).replaceAll("<", String.raw`<`),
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
