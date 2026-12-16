import { acceptList } from "#/lib/file-kinds";
import { resolveTool, toolId, type ResolvedTool } from "#/lib/tool";
import type { ToolRuntime } from "#/ui/tool-runtime";

import { TOOLS, findLiveCategory, findTool, toolsIn, type LiveCategory } from "./index";
import { loadMeta } from "./loaders";
import measured from "./tool-heights.json";
import type { ToolEntry } from "./types";

const RELATED_LIMIT = 6;

export interface ToolPageData {
  tool: ResolvedTool;
  runtime: ToolRuntime;
  category: LiveCategory;
  related: ToolEntry[];
  /** First-render height in px at 390 and 1280 px wide, for the loading placeholder. */
  size?: readonly [narrow: number, wide: number];
}

// Written by `node scripts/browser-check.mjs heights` from the built site.
const SIZES = new Map(Object.entries(measured));

/** What a tool page hands its tool: plain data from meta.ts, file kinds already expanded. */
function toolRuntime(tool: ResolvedTool): ToolRuntime {
  const kinds = tool.accepts?.kinds ?? [];
  const runtime: ToolRuntime = { id: toolId(tool), title: tool.title, host: tool.host };
  if (tool.preset) runtime.initialValues = tool.preset.values;
  if (kinds.length > 0) {
    const files: NonNullable<ToolRuntime["files"]> = {
      accept: acceptList(kinds),
      minFiles: tool.accepts?.minFiles ?? 1,
    };
    if (tool.accepts?.maxFiles !== undefined) files.maxFiles = tool.accepts.maxFiles;
    runtime.files = files;
  }
  if (tool.limits) runtime.limits = tool.limits;
  return runtime;
}

/** The tool's own picks first, then the rest of its category, never itself. */
function relatedTo(tool: ResolvedTool): ToolEntry[] {
  const byId = new Map(TOOLS.map((entry) => [`${entry.category}/${entry.slug}`, entry]));
  const picked = new Map<string, ToolEntry>();
  const offer = (id: string) => {
    const entry = byId.get(id);
    if (entry && entry.slug !== tool.slug && picked.size < RELATED_LIMIT) {
      picked.set(entry.slug, entry);
    }
  };
  if (tool.preset) offer(tool.host);
  for (const id of tool.related) offer(id);
  for (const entry of toolsIn(tool.category)) offer(`${entry.category}/${entry.slug}`);
  return [...picked.values()];
}

export async function loadToolPage(slug: string): Promise<ToolPageData | undefined> {
  const entry = findTool(slug);
  const category = entry && findLiveCategory(entry.category);
  const meta = entry && (await loadMeta(`${entry.category}/${entry.slug}`));
  if (!meta || !category) return undefined;
  const tool = resolveTool(meta, meta.preset ? await loadMeta(meta.preset.of) : undefined);
  const data: ToolPageData = {
    tool,
    runtime: toolRuntime(tool),
    category,
    related: relatedTo(tool),
  };
  const [narrow, wide] = SIZES.get(slug) ?? [];
  if (narrow !== undefined && wide !== undefined) data.size = [narrow, wide];
  return data;
}
