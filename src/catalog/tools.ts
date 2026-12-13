import type { CategoryId, Tool } from "./types";

// The single source of truth for every tool page, category listing, search entry, sitemap URL
// and prerendered route. Copy is our own; see `.agents/rules/catalog.md`.
export const tools: readonly Tool[] = [
  {
    slug: "word-counter",
    name: "Word Counter",
    summary: "Count words, characters, sentences and reading time as you type.",
    category: "text",
    status: "live",
    keywords: ["characters", "reading time"],
  },
];

const bySlug = new Map(tools.map((tool) => [tool.slug, tool]));

export function findTool(slug: string): Tool | undefined {
  return bySlug.get(slug);
}

export function toolsIn(category: CategoryId): Tool[] {
  return tools.filter((tool) => tool.category === category);
}
