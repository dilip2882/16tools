import { expect, test } from "vite-plus/test";

import { TOOLS } from "#/catalog";
import type { ToolMeta } from "#/lib/tool";

import { llmsFullTxt, llmsTxt, toolMarkdown } from "./llms";

const ORIGIN = "https://example.test";

const metas = import.meta.glob<ToolMeta>("/src/tools/*/*/meta.ts", {
  eager: true,
  import: "default",
});

const metaBySlug = new Map(Object.values(metas).map((meta) => [meta.slug, meta]));

test("llms.txt starts with the site name and summary, as llmstxt.org requires", () => {
  const text = llmsTxt(ORIGIN, "16tools");

  expect(text.startsWith("# 16tools\n\n> ")).toBe(true);
});

test("llms.txt links every tool page exactly once", () => {
  const text = llmsTxt(ORIGIN, "16tools");

  for (const tool of TOOLS) {
    expect(text.split(`](${ORIGIN}/tools/${tool.slug}/)`)).toHaveLength(2);
  }
});

test("llms-full.txt and toolMarkdown start with a level-1 heading", () => {
  expect(llmsFullTxt(ORIGIN, "16tools").startsWith("# ")).toBe(true);
  for (const tool of TOOLS) {
    expect(toolMarkdown(ORIGIN, tool).startsWith("# ")).toBe(true);
  }
});

test("llms-full.txt contains every tool exactly once", () => {
  const text = llmsFullTxt(ORIGIN, "16tools");

  for (const tool of TOOLS) {
    expect(text.split(`](${ORIGIN}/tools/${tool.slug}/)`)).toHaveLength(2);
  }
});

test("toolMarkdown includes the tool's FAQ questions", () => {
  for (const tool of TOOLS) {
    const meta = metaBySlug.get(tool.slug);
    expect(meta).toBeDefined();
    if (!meta) continue;

    const text = toolMarkdown(ORIGIN, tool);
    for (const item of meta.faq) {
      expect(text).toContain(item.q);
    }
  }
});
