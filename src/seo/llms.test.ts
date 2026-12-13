import { expect, test } from "vite-plus/test";

import { TOOLS } from "#/catalog";

import { llmsTxt } from "./llms";

const ORIGIN = "https://example.test";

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
