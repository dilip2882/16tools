/**
 * Pure parsing and filtering for the `/tools/?q=` directory search.
 *
 * The site is static: `/tools/` is prerendered without a query, and the filter
 * runs in the browser after hydration. The route reads the raw location search
 * string and passes it here; nothing here touches the router, `window` or the
 * catalogue JSON, so it stays out of the shared tool-page chunk.
 */

export interface ToolSearch {
  /** Trimmed query; absent when the URL has no usable `q`. */
  q?: string;
}

export interface SearchableTool {
  title: string;
  description: string;
  keywords: readonly string[];
}

/** Reads and trims the `q` param from a location search string (`?q=word`). */
export function parseToolSearch(searchStr: string): ToolSearch {
  const q = (new URLSearchParams(searchStr).get("q") ?? "").trim();
  return q ? { q } : {};
}

/** Case-insensitive match on title, description and keywords; an empty query returns every tool. */
export function filterToolsByQuery<T extends SearchableTool>(
  tools: readonly T[],
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  if (q === "") return [...tools];
  return tools.filter((tool) => {
    if (tool.title.toLowerCase().includes(q)) return true;
    if (tool.description.toLowerCase().includes(q)) return true;
    return tool.keywords.some((keyword) => keyword.toLowerCase().includes(q));
  });
}
