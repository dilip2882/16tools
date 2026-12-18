import { describe, expect, it } from "vitest";
import {
  addSource,
  duplicateEntries,
  emptyPages,
  insertBlank,
  livePages,
  moveBefore,
  removeEntries,
} from "#/engines/pdf-pages";
import type { TextNote } from "./logic";
import {
  bumpPageRevisions,
  cropSidesToPoints,
  deletePageAnnotations,
  deletePagePlan,
  deletePagesAnnotations,
  deletePagesPlan,
  DOC_SOURCE,
  documentList,
  duplicatePageAnnotations,
  duplicatePagePlan,
  identityPlan,
  insertBlankAnnotations,
  insertBlankPlan,
  movePageAnnotations,
  movePagePlan,
  organizeChangeCount,
  pageWidth,
  remapAnnotations,
  rotationsOf,
  shortcutTool,
  swapPageAnnotations,
} from "./studio";

function note(id: string, page: number): TextNote {
  return {
    id,
    page,
    kind: "text",
    text: id,
    face: "sans",
    size: 12,
    bold: false,
    color: "#111111",
    auto: true,
    mark: { x: 0.1, y: 0.1, width: 0.2, height: 0.1 },
  };
}

describe("document page lists", () => {
  it("makes an identity plan for every page", () => {
    expect(identityPlan(3)).toEqual([
      { source: DOC_SOURCE, pageIndex: 0, turn: 0 },
      { source: DOC_SOURCE, pageIndex: 1, turn: 0 },
      { source: DOC_SOURCE, pageIndex: 2, turn: 0 },
    ]);
  });

  it("inserts a blank page after the chosen page", () => {
    const plan = insertBlankPlan(2, 1, { width: 612, height: 792 });
    expect(plan).toHaveLength(3);
    expect(plan[1]).toEqual({ blank: { width: 612, height: 792 } });
    expect(plan[2]).toEqual({ source: DOC_SOURCE, pageIndex: 1, turn: 0 });
  });

  it("appends a blank page after the last page", () => {
    const plan = insertBlankPlan(2, 2, { width: 595, height: 842 });
    expect(plan).toHaveLength(3);
    expect(plan[2]).toEqual({ blank: { width: 595, height: 842 } });
  });

  it("deletes a page", () => {
    expect(deletePagePlan(3, 2)).toEqual([
      { source: DOC_SOURCE, pageIndex: 0, turn: 0 },
      { source: DOC_SOURCE, pageIndex: 2, turn: 0 },
    ]);
  });

  it("duplicates a page right after itself", () => {
    expect(duplicatePagePlan(2, 1)).toEqual([
      { source: DOC_SOURCE, pageIndex: 0, turn: 0 },
      { source: DOC_SOURCE, pageIndex: 0, turn: 0 },
      { source: DOC_SOURCE, pageIndex: 1, turn: 0 },
    ]);
  });

  it("moves a page up and down", () => {
    expect(movePagePlan(3, 3, 1)).toEqual([
      { source: DOC_SOURCE, pageIndex: 2, turn: 0 },
      { source: DOC_SOURCE, pageIndex: 0, turn: 0 },
      { source: DOC_SOURCE, pageIndex: 1, turn: 0 },
    ]);
    expect(movePagePlan(3, 1, 2)).toEqual([
      { source: DOC_SOURCE, pageIndex: 1, turn: 0 },
      { source: DOC_SOURCE, pageIndex: 0, turn: 0 },
      { source: DOC_SOURCE, pageIndex: 2, turn: 0 },
    ]);
  });

  it("deletes several pages in one plan", () => {
    expect(deletePagesPlan(4, [1, 3])).toEqual([
      { source: DOC_SOURCE, pageIndex: 1, turn: 0 },
      { source: DOC_SOURCE, pageIndex: 3, turn: 0 },
    ]);
  });
});

describe("annotation page remapping", () => {
  const list = [note("a", 1), note("b", 2), note("c", 3)];

  it("shifts later pages down after a blank page is inserted", () => {
    expect(insertBlankAnnotations(list, 1).map((item) => [item.id, item.page])).toEqual([
      ["a", 1],
      ["b", 3],
      ["c", 4],
    ]);
  });

  it("drops annotations on a deleted page and shifts the rest", () => {
    expect(deletePageAnnotations(list, 2).map((item) => [item.id, item.page])).toEqual([
      ["a", 1],
      ["c", 2],
    ]);
  });

  it("swaps annotations of two pages", () => {
    expect(swapPageAnnotations(list, 1, 3).map((item) => [item.id, item.page])).toEqual([
      ["a", 3],
      ["b", 2],
      ["c", 1],
    ]);
  });

  it("drops annotations whose page maps to null", () => {
    expect(remapAnnotations(list, (page) => (page === 3 ? null : page))).toHaveLength(2);
  });

  it("remaps annotations across multi-page deletion and arbitrary moves", () => {
    expect(deletePagesAnnotations(list, [1, 3]).map((item) => [item.id, item.page])).toEqual([
      ["b", 1],
    ]);
    expect(movePageAnnotations(list, 3, 1).map((item) => [item.id, item.page])).toEqual([
      ["a", 2],
      ["b", 3],
      ["c", 1],
    ]);
    expect(movePageAnnotations(list, 1, 3).map((item) => [item.id, item.page])).toEqual([
      ["a", 3],
      ["b", 1],
      ["c", 2],
    ]);
  });
});

describe("organize change count", () => {
  it("is zero for the identity list", () => {
    expect(organizeChangeCount(documentList(3))).toBe(0);
  });

  it("counts rotations, moves, duplicates, blanks and removals", () => {
    let list = documentList(3);
    const id = livePages(list)[0]?.id ?? "";
    list = { ...list, pages: list.pages.map((page) => (page.id === id ? { ...page, rotation: 90 as const } : page)) };
    expect(organizeChangeCount(list)).toBe(1);
    const removed = livePages(list)[1]?.id ?? "";
    expect(organizeChangeCount(removeEntries(list, [removed]))).toBe(3);
    expect(organizeChangeCount(insertBlank(list, null, { width: 612, height: 792 }))).toBe(2);
  });

  it("counts a reordered list", () => {
    const list = documentList(3);
    const ids = livePages(list).map((page) => page.id);
    const first = ids[0] ?? "";
    const last = ids[2] ?? "";
    expect(organizeChangeCount(moveBefore(list, [last], first))).toBe(3);
  });

  it("reuses the engine list helpers consistently", () => {
    const list = emptyPages();
    const withSource = addSource(list, DOC_SOURCE, 2);
    expect(documentList(2).pages).toEqual(withSource.pages);
    const duped = duplicateEntries(withSource, [livePages(withSource)[0]?.id ?? ""]);
    expect(livePages(duped)).toHaveLength(3);
  });
});

describe("crop and zoom helpers", () => {
  it("turns millimetres into points", () => {
    const points = cropSidesToPoints({ top: 10, right: 0, bottom: 25.4, left: 5 });
    expect(points.top).toBeCloseTo(28.346, 2);
    expect(points.bottom).toBeCloseTo(72, 2);
    expect(points.left).toBeCloseTo(14.173, 2);
  });

  it("fits a page to the room height", () => {
    const width = pageWidth("page", { width: 595, height: 842 }, 800, 600);
    expect(width).toBeCloseTo((600 * 595) / 842, 1);
  });

  it("uses the width fit for fit mode", () => {
    expect(pageWidth("fit", { width: 595, height: 842 }, 700, 500)).toBe(700);
  });

  it("uses the printed size at 100 percent", () => {
    expect(pageWidth(100, { width: 612, height: 792 }, 700, 500)).toBeCloseTo(816, 0);
  });
});

describe("shortcutTool", () => {
  it("maps letters to tools and shapes", () => {
    expect(shortcutTool("v")).toEqual({ tool: "select" });
    expect(shortcutTool("t")).toEqual({ tool: "text" });
    expect(shortcutTool("u")).toEqual({ tool: "underline" });
    expect(shortcutTool("r")).toEqual({ tool: "shape", shape: "rect" });
    expect(shortcutTool("a")).toEqual({ tool: "shape", shape: "arrow" });
    expect(shortcutTool("x")).toEqual({ tool: "redact" });
    expect(shortcutTool("q")).toBeNull();
  });
});

describe("thumbnail revisions and rotations", () => {
  it("bumps only the pages whose edits changed", () => {
    const a = note("a", 1);
    const b = note("b", 2);
    const revisions = bumpPageRevisions([a, b], [a, b], []);
    expect(revisions).toEqual([]);
    const moved = { ...b, mark: { ...b.mark, x: 0.4 } };
    const next = bumpPageRevisions([a, b], [a, moved], revisions);
    expect(next[0] ?? 0).toBe(0);
    expect(next[1]).toBe(1);
    const added = bumpPageRevisions([a, moved], [a, moved, note("c", 1)], next);
    expect(added[0]).toBe(1);
    expect(added[1]).toBe(1);
    const same = bumpPageRevisions([a], [a], added);
    expect(same).toBe(added);
  });

  it("maps page rotations by position", () => {
    expect(rotationsOf([{ page: 1, rotation: 0 }, { page: 2, rotation: 90 }])).toEqual([0, 90]);
  });

  it("duplicates a page's edits with fresh ids", () => {
    const list = [note("a", 1), note("b", 2)];
    const copied = duplicatePageAnnotations(list, 1, 5);
    expect(copied.minted).toBe(6);
    expect(copied.annotations.map((item) => [item.id, item.page])).toEqual([
      ["a", 1],
      ["b", 3],
      ["e6", 2],
    ]);
  });
});
