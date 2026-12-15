/**
 * Which tools open a file (or pasted text), best first.
 *
 * The tool list comes from /src/catalog/file-routes.json and the kind table from file-kinds; both
 * are loaded only inside the lazy launcher chunk. Relevance is the main signal (it was set per
 * tool for finding a tool from a file); a small bonus breaks ties in favour of a closer accept
 * match and of a tool taking every given kind. Pure and framework-free.
 */
import { kindById, matchesToken, type FileKind } from './file-kinds';
import { kindOfFile, type RouteTool } from './file-routes';
import type { Incoming } from './file-inbox';

const RELEVANCE_SCALE = 10;
const FULL_COVERAGE_BONUS = 5;

export interface RankedTool {
  tool: RouteTool;
  score: number;
}

function specificity(token: string, kind: FileKind): number {
  if (token === '*') return 0;
  if (token === kind.id) return 3;
  if (token.endsWith('/*') || token === 'image:raster') return 2;
  return 1;
}

/** The best score among a tool's accept tokens for this kind, or -1 when none matches. */
function matchScore(tool: RouteTool, kind: FileKind): number {
  let best = -1;
  for (const token of tool.accepts) {
    if (!matchesToken(token, kind)) continue;
    const score = specificity(token, kind);
    if (score > best) best = score;
  }
  return best;
}

/** What pasted text looks like: JSON when it parses as JSON, plain text otherwise. */
export function kindOfText(text: string): FileKind | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      JSON.parse(trimmed);
      return kindById('application/json') ?? null;
    } catch {
      return kindById('text/plain') ?? null;
    }
  }
  return kindById('text/plain') ?? null;
}

export function rankKinds(kinds: readonly FileKind[], tools: readonly RouteTool[]): RouteTool[] {
  if (kinds.length === 0) return [];
  const ranked: RankedTool[] = [];
  for (const tool of tools) {
    let matched = 0;
    let best = 0;
    for (const kind of kinds) {
      const score = matchScore(tool, kind);
      if (score < 0) continue;
      matched += 1;
      if (score > best) best = score;
    }
    if (matched === 0) continue;
    const coverage = matched === kinds.length ? FULL_COVERAGE_BONUS : 0;
    ranked.push({ tool, score: tool.relevance * RELEVANCE_SCALE + coverage + best });
  }
  return ranked
    .toSorted(
      (left, right) =>
        right.score - left.score || left.tool.title.localeCompare(right.tool.title, 'en'),
    )
    .map((entry) => entry.tool);
}

/** The tools that open what was dropped, picked or pasted, best first. */
export function rankIncoming(incoming: Incoming, tools: readonly RouteTool[]): RouteTool[] {
  if (incoming.files.length > 0) {
    const kinds: FileKind[] = [];
    for (const file of incoming.files) {
      const kind = kindOfFile(file);
      if (kind) kinds.push(kind);
    }
    if (kinds.length > 0) return rankKinds(kinds, tools);
  }
  if (incoming.text !== '') {
    const kind = kindOfText(incoming.text);
    if (kind) return rankKinds([kind], tools);
  }
  return [];
}
