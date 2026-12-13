export interface SearchableTool {
  title: string;
  description: string;
  keywords: readonly string[];
  category: string;
}

const normalize = (value: string): string => value.toLowerCase().trim();

function fieldScore(
  value: string,
  query: string,
  exact: number,
  prefix: number,
  includes: number,
): number {
  const normalized = normalize(value);
  if (normalized === query) return exact;
  if (normalized.startsWith(query)) return prefix;
  if (normalized.includes(query)) return includes;
  return 0;
}

/** Higher is a better match; 0 means no match. Title beats keyword beats description. */
export function scoreTool(tool: SearchableTool, rawQuery: string): number {
  const query = normalize(rawQuery);
  if (!query) return 0;

  const title = fieldScore(tool.title, query, 100, 90, 80);
  if (title > 0) return title;

  let keyword = 0;
  for (const word of tool.keywords) {
    const score = fieldScore(word, query, 70, 60, 50);
    if (score > keyword) keyword = score;
  }
  if (keyword > 0) return keyword;

  if (normalize(tool.description).includes(query)) return 30;
  return 0;
}

/** Tools matching the query, best first; an empty query returns nothing. */
export function searchTools<T extends SearchableTool>(
  tools: readonly T[],
  rawQuery: string,
  limit = 20,
): T[] {
  const query = normalize(rawQuery);
  if (!query) return [];

  const matches: { tool: T; index: number; score: number }[] = [];
  for (const [index, tool] of tools.entries()) {
    const score = scoreTool(tool, query);
    if (score > 0) matches.push({ tool, index, score });
  }

  return matches
    .toSorted((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.tool);
}
