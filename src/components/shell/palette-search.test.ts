import { describe, expect, test } from "vite-plus/test";

import { scoreTool, searchTools, type SearchableTool } from "./palette-search";

const tools: SearchableTool[] = [
  {
    title: "Word Counter",
    description: "Count words and characters in your text",
    keywords: ["length", "frequency", "writing"],
    category: "text",
  },
  {
    title: "Compress Image",
    description: "Shrink JPG, PNG and WebP files without visible loss",
    keywords: ["optimize", "jpg", "photo", "size"],
    category: "image",
  },
  {
    title: "Merge PDF",
    description: "Combine PDF files and reorder pages",
    keywords: ["join", "combine", "concatenate"],
    category: "pdf",
  },
  {
    title: "JSON Formatter",
    description: "Format, validate and beautify JSON data",
    keywords: ["pretty", "minify", "validate"],
    category: "code",
  },
];

describe("searchTools", () => {
  test("an empty or whitespace query returns nothing", () => {
    expect(searchTools(tools, "")).toEqual([]);
    expect(searchTools(tools, "   ")).toEqual([]);
  });

  test("matches title, description and keywords, case-insensitively", () => {
    expect(searchTools(tools, "WORD").map((tool) => tool.title)).toEqual(["Word Counter"]);
    expect(searchTools(tools, "shrink").map((tool) => tool.title)).toEqual(["Compress Image"]);
    expect(searchTools(tools, "OPTIMIZE").map((tool) => tool.title)).toEqual(["Compress Image"]);
    expect(searchTools(tools, "join").map((tool) => tool.title)).toEqual(["Merge PDF"]);
  });

  test("title matches rank ahead of description-only matches", () => {
    const ranked: SearchableTool[] = [
      {
        title: "Unrelated Name",
        description: "Mentions the query phrase here",
        keywords: [],
        category: "text",
      },
      {
        title: "Query Tool",
        description: "Something else entirely",
        keywords: [],
        category: "code",
      },
    ];
    const result = searchTools(ranked, "query");
    expect(result.map((tool) => tool.title)).toEqual(["Query Tool", "Unrelated Name"]);
  });

  test("a title substring outranks a keyword match", () => {
    const result = searchTools(tools, "pdf");
    expect(result[0]?.title).toBe("Merge PDF");
  });

  test("limits the number of results, keeping catalogue order on ties", () => {
    const many: SearchableTool[] = Array.from({ length: 25 }, (_, index) => ({
      title: `Matching Tool ${index + 1}`,
      description: "x",
      keywords: [],
      category: "text",
    }));
    const result = searchTools(many, "matching");
    expect(result).toHaveLength(20);
    expect(result[0]?.title).toBe("Matching Tool 1");
    expect(result[19]?.title).toBe("Matching Tool 20");
  });

  test("only returns tools that match", () => {
    expect(searchTools(tools, "zzzz-no-match")).toEqual([]);
  });
});

describe("scoreTool", () => {
  const tool: SearchableTool = {
    title: "Word Counter",
    description: "Count words and characters",
    keywords: ["length"],
    category: "text",
  };

  test("exact, prefix and substring title matches score in descending order", () => {
    expect(scoreTool(tool, "word counter")).toBe(100);
    expect(scoreTool(tool, "word")).toBe(90);
    expect(scoreTool(tool, "counter")).toBe(80);
  });

  test("keyword and description matches score below title matches", () => {
    expect(scoreTool(tool, "length")).toBe(70);
    expect(scoreTool(tool, "characters")).toBe(30);
  });

  test("no match or empty query scores zero", () => {
    expect(scoreTool(tool, "nonexistent")).toBe(0);
    expect(scoreTool(tool, "")).toBe(0);
  });
});
