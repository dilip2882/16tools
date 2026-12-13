import { categories, isCategoryId, type Category, type CategoryId } from "#/content/categories";

import raw from "./kit.json" with { type: "json" };
import type { ToolEntry } from "./types";

// The JSON's `category` is a plain string to TypeScript; narrow it once, here.
export const TOOLS: readonly ToolEntry[] = raw.flatMap((row) =>
  isCategoryId(row.category) ? [{ ...row, category: row.category }] : [],
);

const bySlug = new Map(TOOLS.map((tool) => [tool.slug, tool]));

export function findTool(slug: string): ToolEntry | undefined {
  return bySlug.get(slug);
}

export function toolsIn(category: CategoryId): ToolEntry[] {
  return TOOLS.filter((tool) => tool.category === category);
}

export interface LiveCategory extends Category {
  count: number;
}

/** Categories with at least one tool, in catalogue order: an empty category gets no page. */
export function liveCategories(): LiveCategory[] {
  return categories.flatMap((category) => {
    const count = toolsIn(category.id).length;
    return count > 0 ? [{ ...category, count }] : [];
  });
}

export function findLiveCategory(id: string): LiveCategory | undefined {
  return liveCategories().find((category) => category.id === id);
}

export type { ToolEntry } from "./types";
