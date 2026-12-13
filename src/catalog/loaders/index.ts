import type { ComponentType } from "react";

import type { CategoryId } from "#/content/categories";
import type { ToolMeta } from "#/lib/tool";

/** One category's lazy tool chunks and metas, keyed by their `/src/tools/...` path. */
export interface CategoryLoaders {
  tools: Record<string, () => Promise<{ default: ComponentType }>>;
  metas: Record<string, () => Promise<ToolMeta>>;
}

// A glob over every tool puts all 845 paths and their dependency lists into one chunk that every
// tool page loads. Split by category, a page loads only its own category's map.
const CATEGORIES: Record<CategoryId, () => Promise<{ loaders: CategoryLoaders }>> = {
  pdf: () => import("./pdf"),
  image: () => import("./image"),
  media: () => import("./media"),
  code: () => import("./code"),
  data: () => import("./data"),
  text: () => import("./text"),
  design: () => import("./design"),
  calc: () => import("./calc"),
  security: () => import("./security"),
  business: () => import("./business"),
  social: () => import("./social"),
  files: () => import("./files"),
};

function isCategoryId(id: string): id is CategoryId {
  return Object.hasOwn(CATEGORIES, id);
}

async function categoryOf(id: string): Promise<CategoryLoaders | undefined> {
  const category = id.slice(0, id.indexOf("/"));
  return isCategoryId(category) ? (await CATEGORIES[category]()).loaders : undefined;
}

/** The meta of tool `category/slug`, or undefined when there is no such tool. */
export async function loadMeta(id: string): Promise<ToolMeta | undefined> {
  const load = (await categoryOf(id))?.metas[`/src/tools/${id}/meta.ts`];
  return load ? load() : undefined;
}

/** The component of tool `category/slug`. Rejects when there is no such tool. */
export async function loadToolComponent(id: string): Promise<{ default: ComponentType }> {
  const load = (await categoryOf(id))?.tools[`/src/tools/${id}/Tool.tsx`];
  if (!load) throw new Error(`No tool "${id}"`);
  return load();
}
