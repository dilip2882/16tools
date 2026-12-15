import { describe, expect, test } from "vitest";

import { CATEGORY_IDS } from "#/content/categories";

import { findTool } from "./index";
import { CATEGORY_PICKS, POPULAR, categoryShelf, popularTools } from "./popular";

describe("popular picks", () => {
  test("every popular slug is a tool", () => {
    expect(POPULAR.filter((slug) => !findTool(slug))).toEqual([]);
    expect(popularTools()).toHaveLength(POPULAR.length);
  });

  test("every category pick is a tool of that category", () => {
    for (const id of CATEGORY_IDS) {
      const wrong = CATEGORY_PICKS[id].filter((slug) => findTool(slug)?.category !== id);
      expect(wrong, id).toEqual([]);
    }
  });

  test("a shelf leads with the picks, has no duplicates and holds ten", () => {
    for (const id of CATEGORY_IDS) {
      const shelf = categoryShelf(id).map((tool) => tool.slug);
      expect(shelf.slice(0, CATEGORY_PICKS[id].length)).toEqual(CATEGORY_PICKS[id]);
      expect(new Set(shelf).size).toBe(shelf.length);
      expect(shelf).toHaveLength(10);
    }
  });
});
