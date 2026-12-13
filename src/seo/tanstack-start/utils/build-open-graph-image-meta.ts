import type { TanStackStartSeoImage, TanStackStartSeoMetaTag } from "#/seo/tanstack-start/types";
import { isDefined } from "#/seo/tanstack-start/utils/is-defined";
import { resolveRelativePathToAbsoluteUrl } from "#/seo/tanstack-start/utils/resolve-relative-path-to-absolute-url";

/** Build the `og:image` family; every image URL is resolved to an absolute URL. */
export function buildOpenGraphImageMeta({
  baseUrl,
  images,
}: {
  baseUrl: string;
  images?: TanStackStartSeoImage[];
}): TanStackStartSeoMetaTag[] {
  if (!images?.length) {
    return [];
  }

  return images.flatMap((image) => {
    const absoluteUrl = resolveRelativePathToAbsoluteUrl(image.url, { baseUrl });

    return [
      {
        content: absoluteUrl,
        property: "og:image",
      },
      image.alt
        ? {
            content: image.alt,
            property: "og:image:alt",
          }
        : undefined,
      image.width
        ? {
            content: `${image.width}`,
            property: "og:image:width",
          }
        : undefined,
      image.height
        ? {
            content: `${image.height}`,
            property: "og:image:height",
          }
        : undefined,
      image.type
        ? {
            content: image.type,
            property: "og:image:type",
          }
        : undefined,
    ].filter(isDefined);
  });
}
