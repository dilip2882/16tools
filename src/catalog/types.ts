import type { CategoryId } from "#/content/categories";

/** One row of the generated catalogue (`kit.json`): what listings and search need, nothing more. */
export interface ToolEntry {
  slug: string;
  category: CategoryId;
  title: string;
  description: string;
  keywords: readonly string[];
  /** `category/slug` of the tool whose code runs: its own, or a preset's host. */
  host: string;
}
