import type { Category } from "./types";

export const categories: readonly Category[] = [
  { id: "image", name: "Image", summary: "Convert, compress, resize and edit images." },
  { id: "pdf", name: "PDF", summary: "Merge, split, sign, protect and convert PDFs." },
  { id: "data", name: "Data", summary: "Clean, explore and convert CSV and JSON." },
  {
    id: "developer",
    name: "Developer",
    summary: "Encoders, formatters, generators and references.",
  },
  { id: "text", name: "Text", summary: "Count, clean, convert and compare text." },
  { id: "design", name: "Design", summary: "Colours, gradients, shadows, type and SVG." },
  { id: "files", name: "Files", summary: "ZIP, hashing, inspection and batch renaming." },
  { id: "utilities", name: "Utilities", summary: "Calculators, converters, timers and QR codes." },
  { id: "business", name: "Business", summary: "Invoices, receipts and business calculators." },
  { id: "social", name: "Social", summary: "Images and captions sized for every platform." },
  {
    id: "security",
    name: "Security",
    summary: "Passwords, keys, encryption and metadata removal.",
  },
  { id: "media", name: "Media", summary: "Trim, convert and record audio and video." },
];

const byId: ReadonlyMap<string, Category> = new Map(
  categories.map((category) => [category.id, category]),
);

export function findCategory(id: string): Category | undefined {
  return byId.get(id);
}
