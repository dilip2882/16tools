/** The flagship tools a category page shows first, in order. A slug not in the category is skipped. */
export const FEATURED: ReadonlyMap<string, readonly string[]> = new Map([
  ["pdf", ["pdf-editor", "merge-pdf", "compress-pdf"]],
  ["image", ["photo-editor", "remove-background", "image-compressor"]],
  ["media", ["speech-to-text", "video-converter", "audio-to-mp3"]],
  ["code", ["json-formatter"]],
  ["text", ["word-counter"]],
  ["social", ["social-image-maker", "qr-code-generator"]],
  ["security", ["password-generator"]],
]);

/** The category's featured tools, in their listed order, from its own tool list. */
export function featuredIn<T extends { slug: string }>(category: string, tools: readonly T[]): T[] {
  const bySlug = new Map(tools.map((tool) => [tool.slug, tool]));
  return (FEATURED.get(category) ?? []).flatMap((slug) => {
    const tool = bySlug.get(slug);
    return tool ? [tool] : [];
  });
}
