import { describe, expect, it } from "vitest";

import { listingJsonLd, websiteJsonLd } from "#/seo/json-ld";
import { SITE } from "#/site";

interface Parsed {
  "@graph": unknown[];
}

function parse(children: string | undefined): Parsed {
  const value: Parsed = JSON.parse(children ?? "{}");
  return value;
}

describe("websiteJsonLd", () => {
  it("names the site and searches the all-tools page", () => {
    const tag = websiteJsonLd("Free tools.", "en");
    expect(tag.type).toBe("application/ld+json");
    expect(parse(tag.children)).toMatchObject({
      "@graph": [
        {
          "@type": "WebSite",
          url: `${SITE.origin}/`,
          inLanguage: "en",
          potentialAction: {
            target: { urlTemplate: `${SITE.origin}/tools/?q={search_term_string}` },
          },
        },
      ],
    });
  });
});

describe("listingJsonLd", () => {
  const tag = listingJsonLd(
    {
      name: "PDF tools",
      description: "Work on PDFs </script> safely.",
      path: "/pdf/",
      items: [
        { name: "Merge PDF", path: "/tools/merge-pdf/" },
        { name: "Split PDF", path: "/tools/split-pdf/" },
      ],
    },
    [
      { name: "Home", path: "/" },
      { name: "PDF", path: "/pdf/" },
    ],
  );

  it("lists every tool in order with absolute urls", () => {
    expect(parse(tag.children)).toMatchObject({
      "@graph": [
        {
          "@type": "CollectionPage",
          url: `${SITE.origin}/pdf/`,
          mainEntity: {
            numberOfItems: 2,
            itemListElement: [
              { position: 1, url: `${SITE.origin}/tools/merge-pdf/`, name: "Merge PDF" },
              { position: 2, url: `${SITE.origin}/tools/split-pdf/`, name: "Split PDF" },
            ],
          },
        },
        { "@type": "BreadcrumbList" },
      ],
    });
  });

  it("never lets copy close the script element", () => {
    expect(tag.children).not.toContain("</script>");
  });
});
