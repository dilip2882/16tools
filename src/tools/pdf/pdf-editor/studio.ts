import type { Size } from "#/engines/page-marks";
import {
  addSource,
  duplicateEntries,
  emptyPages,
  insertBlank,
  livePages,
  moveBefore,
  planPages,
  removeEntries,
  type PageList,
  type PlannedPage,
} from "#/engines/pdf-pages";
import { toPoints } from "#/engines/pdf-page-geometry";
import { FIT_WIDEST, stageWidth, type Annotation, type Zoom } from "./logic";
import type { Options } from "./tool-options";

/** The one source id the studio gives its working document when it is organised. */
export const DOC_SOURCE = "doc";

export interface CropSides {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function documentList(pageCount: number): PageList {
  return addSource(emptyPages(), DOC_SOURCE, Math.max(0, Math.trunc(pageCount)));
}

function pageId(list: PageList, page: number): string | null {
  return livePages(list)[page - 1]?.id ?? null;
}

/** The identity plan: every page of the file in its present order, unturned. */
export function identityPlan(pageCount: number): PlannedPage[] {
  return planPages(livePages(documentList(pageCount)));
}

/** Plan with a blank page inserted right after `afterPage` (1-based). */
export function insertBlankPlan(
  pageCount: number,
  afterPage: number,
  size: Size,
): PlannedPage[] {
  const list = documentList(pageCount);
  const before = pageId(list, afterPage + 1);
  const next = insertBlank(list, before, size);
  return planPages(livePages(next));
}

export function deletePagePlan(pageCount: number, page: number): PlannedPage[] {
  const list = documentList(pageCount);
  const id = pageId(list, page);
  if (!id) return identityPlan(pageCount);
  return planPages(livePages(removeEntries(list, [id])));
}

export function deletePagesPlan(pageCount: number, pages: readonly number[]): PlannedPage[] {
  const list = documentList(pageCount);
  const ids = pages.flatMap((page) => {
    const id = pageId(list, page);
    return id === null ? [] : [id];
  });
  return planPages(livePages(removeEntries(list, ids)));
}

export function duplicatePagePlan(pageCount: number, page: number): PlannedPage[] {
  const list = documentList(pageCount);
  const id = pageId(list, page);
  if (!id) return identityPlan(pageCount);
  return planPages(livePages(duplicateEntries(list, [id])));
}

/** Plan with the page at `from` moved to position `to` (both 1-based). */
export function movePagePlan(pageCount: number, from: number, to: number): PlannedPage[] {
  const list = documentList(pageCount);
  const id = pageId(list, from);
  if (!id) return identityPlan(pageCount);
  let before: string | null;
  if (to <= 1) before = pageId(list, 1);
  else if (to >= pageCount) before = null;
  else before = pageId(list, to < from ? to : to + 1);
  return planPages(livePages(moveBefore(list, [id], before)));
}

/** Applies a page-number map to annotations; null drops the annotation. */
export function remapAnnotations(
  annotations: readonly Annotation[],
  map: (page: number) => number | null,
): Annotation[] {
  return annotations.flatMap((item) => {
    const next = map(item.page);
    return next === null || next < 1 ? [] : [{ ...item, page: next }];
  });
}

export function insertBlankAnnotations(
  annotations: readonly Annotation[],
  afterPage: number,
): Annotation[] {
  return remapAnnotations(annotations, (page) => (page > afterPage ? page + 1 : page));
}

export function deletePageAnnotations(
  annotations: readonly Annotation[],
  page: number,
): Annotation[] {
  return remapAnnotations(annotations, (at) => {
    if (at === page) return null;
    return at > page ? at - 1 : at;
  });
}

export function deletePagesAnnotations(
  annotations: readonly Annotation[],
  pages: readonly number[],
): Annotation[] {
  const removed = new Set(pages);
  if (removed.size === 0) return [...annotations];
  return remapAnnotations(annotations, (page) => {
    if (removed.has(page)) return null;
    let shift = 0;
    for (const gone of removed) {
      if (gone < page) shift += 1;
    }
    return page - shift;
  });
}

function movedPage(page: number, from: number, to: number): number {
  if (page === from) return to;
  if (from < to) return page > from && page <= to ? page - 1 : page;
  return page >= to && page < from ? page + 1 : page;
}

export function movePageAnnotations(
  annotations: readonly Annotation[],
  from: number,
  to: number,
): Annotation[] {
  if (from === to) return [...annotations];
  return remapAnnotations(annotations, (page) => movedPage(page, from, to));
}

export function swapPageAnnotations(
  annotations: readonly Annotation[],
  a: number,
  b: number,
): Annotation[] {
  return remapAnnotations(annotations, (page) => {
    if (page === a) return b;
    if (page === b) return a;
    return page;
  });
}

/** How many page-level changes an organised list holds compared with the file it came from. */
export function organizeChangeCount(list: PageList): number {
  const live = livePages(list);
  let changed = list.pages.length - live.length;
  for (const [index, page] of live.entries()) {
    const identity =
      page.source !== null && page.pageIndex === index && page.rotation === 0;
    if (!identity) changed += 1;
  }
  return changed;
}

export function cropSidesToPoints(sides: CropSides): CropSides {
  return {
    top: toPoints(sides.top, "mm"),
    right: toPoints(sides.right, "mm"),
    bottom: toPoints(sides.bottom, "mm"),
    left: toPoints(sides.left, "mm"),
  };
}

/** Width in CSS pixels of a page at the chosen zoom, including fit-page. */
export function pageWidth(
  zoom: Zoom | "page",
  shown: Size,
  roomWidth: number,
  roomHeight: number,
): number {
  if (zoom !== "page") return stageWidth(zoom, shown, roomWidth);
  const width = Math.min(roomWidth, FIT_WIDEST);
  if (!(shown.width > 0 && shown.height > 0) || !(roomHeight > 0)) return Math.max(1, width);
  return Math.max(1, Math.min(width, (roomHeight * shown.width) / shown.height));
}

export interface ToolShortcut {
  tool: Options["tool"];
  shape?: Options["shape"];
}

const TOOL_KEYS = {
  v: { tool: "select" },
  t: { tool: "text" },
  h: { tool: "highlight" },
  u: { tool: "underline" },
  s: { tool: "strikethrough" },
  p: { tool: "draw" },
  r: { tool: "shape", shape: "rect" },
  o: { tool: "shape", shape: "ellipse" },
  l: { tool: "shape", shape: "line" },
  a: { tool: "shape", shape: "arrow" },
  w: { tool: "whiteout" },
} satisfies Record<string, ToolShortcut>;

/** The tool a single letter key picks, in lower case. */
export function shortcutTool(key: string): ToolShortcut | null {
  switch (key) {
    case "v":
      return TOOL_KEYS.v;
    case "t":
      return TOOL_KEYS.t;
    case "h":
      return TOOL_KEYS.h;
    case "u":
      return TOOL_KEYS.u;
    case "s":
      return TOOL_KEYS.s;
    case "p":
      return TOOL_KEYS.p;
    case "r":
      return TOOL_KEYS.r;
    case "o":
      return TOOL_KEYS.o;
    case "l":
      return TOOL_KEYS.l;
    case "a":
      return TOOL_KEYS.a;
    case "w":
      return TOOL_KEYS.w;
    default:
      return null;
  }
}

/** Size of the page in points as a plain pair, for display. */
export function roundedSize(size: Size): Size {
  return {
    width: Math.round(size.width * 10) / 10,
    height: Math.round(size.height * 10) / 10,
  };
}
