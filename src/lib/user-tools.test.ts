// @vitest-environment jsdom
import { beforeEach, describe, expect, test } from "vite-plus/test";

import { storageKey } from "./storage";
import {
  RECENT_LIMIT,
  type SavedTool,
  favoriteTools,
  recentTools,
  recordVisit,
  toggleFavorite,
} from "./user-tools";

function tool(slug: string, title = slug): SavedTool {
  return { slug, category: "pdf", title, description: `${title} does one thing.` };
}

function slugs(list: readonly SavedTool[]): string[] {
  return list.map((item) => item.slug);
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("recent tools", () => {
  test("keeps the last eight, newest first and without duplicates", () => {
    for (const slug of ["a", "b", "c", "d", "e", "f", "g", "h", "i"]) recordVisit(tool(slug));
    expect(slugs(recentTools())).toEqual(["i", "h", "g", "f", "e", "d", "c", "b"]);
    expect(recentTools()).toHaveLength(RECENT_LIMIT);

    recordVisit(tool("d"));
    expect(slugs(recentTools())).toEqual(["d", "i", "h", "g", "f", "e", "c", "b"]);
  });

  test("a visit refreshes the stored copy of a favourite", () => {
    toggleFavorite(tool("merge-pdf", "Merge PDF"));
    recordVisit(tool("merge-pdf", "Merge PDF files"));
    expect(favoriteTools()[0]?.title).toBe("Merge PDF files");
  });
});

describe("favorites", () => {
  test("toggle a tool on and off, newest first", () => {
    expect(favoriteTools()).toEqual([]);
    toggleFavorite(tool("merge-pdf"));
    toggleFavorite(tool("word-counter"));
    expect(slugs(favoriteTools())).toEqual(["word-counter", "merge-pdf"]);
    toggleFavorite(tool("merge-pdf"));
    expect(slugs(favoriteTools())).toEqual(["word-counter"]);
  });
});

describe("corrupted storage", () => {
  test("malformed or foreign values read as empty", () => {
    const key = storageKey("user.tools");
    window.localStorage.setItem(key, "{not json");
    expect(recentTools()).toEqual([]);
    expect(favoriteTools()).toEqual([]);

    window.localStorage.setItem(key, JSON.stringify([1, "merge-pdf"]));
    expect(recentTools()).toEqual([]);

    window.localStorage.setItem(key, JSON.stringify({ recent: ["merge-pdf"], favorites: "x" }));
    expect(recentTools()).toEqual([]);
    expect(favoriteTools()).toEqual([]);
  });

  test("keeps the well-formed entries of a partly damaged list", () => {
    window.localStorage.setItem(
      storageKey("user.tools"),
      JSON.stringify({ recent: [tool("a"), { slug: 3 }, tool("b")], favorites: [] }),
    );
    expect(slugs(recentTools())).toEqual(["a", "b"]);
  });
});
