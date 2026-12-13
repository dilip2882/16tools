import type { CategoryId } from "#/content/categories";
import type { ToolFaq, ToolLimits } from "#/lib/tool";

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

/** The per-tool page copy in the generated `kit-copy.json`, keyed by slug. */
export interface ToolCopy {
  description: string;
  intro: string;
  howItWorks: string[];
  faq: ToolFaq[];
  limits: ToolLimits | null;
}
