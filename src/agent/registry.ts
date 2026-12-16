import { TOOLS } from "@/catalog";
import type { ToolEntry } from "@/catalog/types";
import type { CategoryId } from "@/content/categories";
import type { Fields } from "@/lib/fields";
import { createSearcher, type KindWords, type SearchDoc, type Searcher } from "@/lib/search";
import type { ToolAccepts, ToolProduces } from "@/lib/tool";

import { loadToolFields } from "./options-loaders";
import { fieldsToJsonSchema, type FlatJsonSchema } from "./schema";

const MAX_DESCRIPTION = 400;

/** Any host tool meta or catalogue row can be described. */
export interface DescribableTool {
  slug: string;
  category: CategoryId;
  title: string;
  description: string;
  accepts?: ToolAccepts;
  produces?: ToolProduces;
}

export interface ToolDescriptor {
  name: string;
  slug: string;
  title: string;
  description: string;
  category: CategoryId;
}

export interface ToolSearchResult {
  name: string;
  title: string;
  description: string;
}

export interface SearchToolsOptions {
  limit?: number;
  kinds?: readonly KindWords[];
}

export interface LoadedToolSchema {
  fields: Fields;
  schema: FlatJsonSchema;
}

interface AgentSearchDoc extends SearchDoc {
  name: string;
  slug: string;
}

function hostId(entry: ToolEntry): string {
  return `${entry.category}/${entry.slug}`;
}

function isHostEntry(entry: ToolEntry): boolean {
  return entry.host === hostId(entry);
}

/** Stable snake_case model tool name derived from the pinned tool slug. */
export function toolName(slug: string): string {
  const name = slug.replaceAll("-", "_");
  // A couple of slugs start with a digit (8d-audio-converter); double underscore keeps them
  // valid and cannot collide with a kebab slug's single-underscore mapping.
  return /^[a-z]/.test(name) ? name : `tool__${name}`;
}

function readableToken(token: string): string {
  if (token === "*") return "any file";
  if (token === "textual") return "text files";
  if (token === "image:raster") return "raster images";
  if (token.endsWith("/*")) return `${token.slice(0, -2)} files`;
  return token;
}

function fileSummary(meta: DescribableTool): string {
  const parts: string[] = [];
  const accepts = meta.accepts;
  if (accepts) {
    if (accepts.kinds.length > 0) {
      parts.push(`Accepts ${accepts.kinds.map(readableToken).join(", ")}.`);
    } else if ((accepts.text ?? []).length > 0) {
      parts.push("Takes pasted text.");
    }
  }
  const produces = meta.produces?.kinds ?? [];
  if (produces.length > 0) {
    parts.push(`Produces ${produces.map(readableToken).join(", ")}.`);
  }
  return parts.join(" ");
}

function fitDescription(text: string): string {
  if (text.length <= MAX_DESCRIPTION) return text;
  return `${text.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…`;
}

/** Model-facing descriptor for one host tool (presets are folded into their host). */
export function describeTool(meta: DescribableTool): ToolDescriptor {
  const description = fitDescription(`${meta.description.trim()} ${fileSummary(meta)}`.trim());
  return {
    name: toolName(meta.slug),
    slug: meta.slug,
    title: meta.title,
    description,
    category: meta.category,
  };
}

function buildSearchDocs(): AgentSearchDoc[] {
  const presetTerms = new Map<string, string[]>();
  for (const entry of TOOLS) {
    if (isHostEntry(entry)) continue;
    const terms = presetTerms.get(entry.host) ?? [];
    terms.push(entry.title, ...entry.keywords);
    presetTerms.set(entry.host, terms);
  }
  const docs: AgentSearchDoc[] = [];
  for (const entry of TOOLS) {
    if (!isHostEntry(entry)) continue;
    const id = hostId(entry);
    docs.push({
      id,
      name: toolName(entry.slug),
      slug: entry.slug,
      title: entry.title,
      description: entry.description,
      keywords: [...entry.keywords, ...(presetTerms.get(id) ?? [])],
    });
  }
  return docs;
}

const SEARCH_DOCS = buildSearchDocs();
let cachedSearcher:
  | { kinds: readonly KindWords[] | undefined; searcher: Searcher<AgentSearchDoc> }
  | undefined;

function searcherFor(kinds?: readonly KindWords[]): Searcher<AgentSearchDoc> {
  if (cachedSearcher && cachedSearcher.kinds === kinds) return cachedSearcher.searcher;
  const searcher = createSearcher(SEARCH_DOCS, [], { kinds: kinds ?? [] });
  cachedSearcher = { kinds, searcher };
  return searcher;
}

/** Searches host tools with the site's search index; preset keywords fold into their host. */
export function searchTools(query: string, options: SearchToolsOptions = {}): ToolSearchResult[] {
  const limit = options.limit ?? 8;
  const hits = searcherFor(options.kinds).answer(query).hits;
  const results: ToolSearchResult[] = [];
  for (const hit of hits.slice(0, limit)) {
    results.push({
      name: hit.doc.name,
      title: hit.doc.title,
      description: hit.doc.description,
    });
  }
  return results;
}

const HOST_BY_SLUG = new Map<string, ToolEntry>();
const HOST_BY_NAME = new Map<string, ToolEntry>();
for (const entry of TOOLS) {
  if (!isHostEntry(entry)) continue;
  HOST_BY_SLUG.set(entry.slug, entry);
  HOST_BY_NAME.set(toolName(entry.slug), entry);
}

/** Resolves a model-facing tool name (or its slug) to its host tool descriptor. */
export function findHostTool(nameOrSlug: string): ToolDescriptor | null {
  const entry = HOST_BY_NAME.get(nameOrSlug) ?? HOST_BY_SLUG.get(nameOrSlug);
  return entry ? describeTool(entry) : null;
}

/** Lazily loads a host tool's option fields and generated flat schema; null when it has none. */
export async function loadToolSchema(slug: string): Promise<LoadedToolSchema | null> {
  const entry = HOST_BY_SLUG.get(slug);
  if (!entry) return null;
  const fields = await loadToolFields(hostId(entry));
  if (!fields) return null;
  return { fields, schema: fieldsToJsonSchema(fields) };
}
