import { TOOLS, liveCategories, type LiveCategory, type ToolEntry } from "./index";
import { categoryShelf, popularTools } from "./popular";

export interface HomeShelf {
  category: LiveCategory;
  tools: ToolEntry[];
}

export interface HomeData {
  categories: LiveCategory[];
  total: number;
  popular: ToolEntry[];
  shelves: HomeShelf[];
}

/** Everything the home page lists, prerendered: no client fetch for any of it. */
export function homeData(): HomeData {
  const categories = liveCategories();
  return {
    categories,
    total: TOOLS.length,
    popular: popularTools(),
    shelves: categories.map((category) => ({ category, tools: categoryShelf(category.id) })),
  };
}
