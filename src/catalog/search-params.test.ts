import { expect, test } from "vite-plus/test";

import { filterToolsByQuery, parseToolSearch } from "./search-params";

const tools = [
  {
    title: "Compress Image",
    description: "Shrink JPG, PNG and WebP files without visible loss",
    keywords: ["optimize", "jpg", "png", "webp"],
  },
  {
    title: "Merge PDF",
    description: "Combine PDF files and reorder pages",
    keywords: ["combine", "join", "pdf"],
  },
  {
    title: "Word Counter",
    description: "Count words and characters in any text",
    keywords: ["length", "words", "text"],
  },
];

test("parseToolSearch reads and trims q from a search string", () => {
  expect(parseToolSearch("?q=word")).toEqual({ q: "word" });
  expect(parseToolSearch("q=word")).toEqual({ q: "word" });
  expect(parseToolSearch("?q=%20word%20")).toEqual({ q: "word" });
  expect(parseToolSearch("?q=Word")).toEqual({ q: "Word" });
});

test("parseToolSearch omits q when it is missing, empty or only whitespace", () => {
  expect(parseToolSearch("")).toEqual({});
  expect(parseToolSearch("?other=1")).toEqual({});
  expect(parseToolSearch("?q=")).toEqual({});
  expect(parseToolSearch("?q=%20%20")).toEqual({});
});

test("parseToolSearch takes the first q when several are present", () => {
  expect(parseToolSearch("?q=first&q=second")).toEqual({ q: "first" });
});

test("filterToolsByQuery matches the title case-insensitively", () => {
  expect(filterToolsByQuery(tools, "compress").map((tool) => tool.title)).toEqual([
    "Compress Image",
  ]);
  expect(filterToolsByQuery(tools, "MERGE").map((tool) => tool.title)).toEqual(["Merge PDF"]);
});

test("filterToolsByQuery matches the description and keywords", () => {
  expect(filterToolsByQuery(tools, "webp").map((tool) => tool.title)).toEqual(["Compress Image"]);
  expect(filterToolsByQuery(tools, "combine").map((tool) => tool.title)).toEqual(["Merge PDF"]);
  expect(filterToolsByQuery(tools, "characters").map((tool) => tool.title)).toEqual([
    "Word Counter",
  ]);
});

test("filterToolsByQuery trims surrounding whitespace", () => {
  expect(filterToolsByQuery(tools, "  word  ").map((tool) => tool.title)).toEqual(["Word Counter"]);
});

test("an empty or whitespace query returns every tool", () => {
  expect(filterToolsByQuery(tools, "")).toHaveLength(3);
  expect(filterToolsByQuery(tools, "   ")).toHaveLength(3);
});

test("a query matching nothing returns an empty list", () => {
  expect(filterToolsByQuery(tools, "zzzzz")).toEqual([]);
});
