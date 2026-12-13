export const CATEGORY_IDS = [
  "image",
  "pdf",
  "data",
  "developer",
  "text",
  "design",
  "files",
  "utilities",
  "business",
  "social",
  "security",
  "media",
] as const;

export type CategoryId = (typeof CATEGORY_IDS)[number];

export interface Category {
  id: CategoryId;
  name: string;
  summary: string;
}

/** `planned` tools get a catalogue entry and a page; `live` tools also ship a widget in `src/tools/<slug>/`. */
export type ToolStatus = "planned" | "live";

export interface Tool {
  slug: string;
  name: string;
  summary: string;
  category: CategoryId;
  status: ToolStatus;
  keywords?: readonly string[];
}
