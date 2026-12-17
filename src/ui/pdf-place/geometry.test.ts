import { describe, expect, it } from "vitest";
import {
  anchorToRect,
  clampRect,
  clampRectToPage,
  denormalizeRect,
  describeRect,
  displayedSize,
  marginForRect,
  moveRect,
  neighborAnchor,
  normalizeRect,
  normalizeRotation,
  pageToScreenPoint,
  pageToViewPoint,
  rectFromSpec,
  resizeRect,
  screenToPagePoint,
  screenToViewPoint,
  snapRect,
  snapToAnchor,
  viewToPagePoint,
  viewToScreenPoint,
  type PageBox,
} from "./geometry";

const box = (rotation: number, x = 10, y = 20, width = 600, height = 800): PageBox => ({
  x,
  y,
  width,
  height,
  rotation,
});

describe("normalizeRotation and displayedSize", () => {
  it("normalises any angle to a quarter turn", () => {
    expect(normalizeRotation(0)).toBe(0);
    expect(normalizeRotation(90)).toBe(90);
    expect(normalizeRotation(180)).toBe(180);
    expect(normalizeRotation(270)).toBe(270);
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(Number.NaN)).toBe(0);
  });

  it("swaps width and height on a turned page", () => {
    expect(displayedSize(box(0))).toEqual({ width: 600, height: 800 });
    expect(displayedSize(box(90))).toEqual({ width: 800, height: 600 });
    expect(displayedSize(box(180))).toEqual({ width: 600, height: 800 });
    expect(displayedSize(box(270))).toEqual({ width: 800, height: 600 });
  });
});

describe("screen to PDF point conversion", () => {
  const view = { width: 300, height: 400 };

  it("maps the corners and back on an upright page", () => {
    const shown = { width: 600, height: 800 };
    expect(screenToViewPoint({ x: 0, y: 0 }, view, shown)).toEqual({ x: 0, y: 800 });
    expect(screenToViewPoint({ x: 300, y: 400 }, view, shown)).toEqual({ x: 600, y: 0 });
    expect(viewToScreenPoint({ x: 0, y: 800 }, view, shown)).toEqual({ x: 0, y: 0 });
    expect(viewToScreenPoint({ x: 600, y: 0 }, view, shown)).toEqual({ x: 300, y: 400 });
  });

  it("maps screen corners into page space for every rotation", () => {
    // Top-left of the page element and bottom-right of the page element, in page coordinates.
    expect(screenToPagePoint({ x: 0, y: 0 }, { width: 400, height: 300 }, box(0))).toEqual({
      x: 10,
      y: 820,
    });
    expect(screenToPagePoint({ x: 400, y: 300 }, { width: 400, height: 300 }, box(0))).toEqual({
      x: 610,
      y: 20,
    });
    expect(screenToPagePoint({ x: 0, y: 0 }, { width: 400, height: 300 }, box(90))).toEqual({
      x: 10,
      y: 20,
    });
    expect(screenToPagePoint({ x: 400, y: 300 }, { width: 400, height: 300 }, box(90))).toEqual({
      x: 610,
      y: 820,
    });
    expect(screenToPagePoint({ x: 0, y: 0 }, { width: 400, height: 300 }, box(180))).toEqual({
      x: 610,
      y: 20,
    });
    expect(screenToPagePoint({ x: 400, y: 300 }, { width: 400, height: 300 }, box(180))).toEqual({
      x: 10,
      y: 820,
    });
    expect(screenToPagePoint({ x: 0, y: 0 }, { width: 400, height: 300 }, box(270))).toEqual({
      x: 610,
      y: 820,
    });
    expect(screenToPagePoint({ x: 400, y: 300 }, { width: 400, height: 300 }, box(270))).toEqual({
      x: 10,
      y: 20,
    });
  });

  it("round-trips points for every rotation and crop offset", () => {
    for (const rotation of [0, 90, 180, 270]) {
      const frame = box(rotation, 37, -12, 512, 721);
      const shown = displayedSize(frame);
      const viewForPage = { width: shown.width * 0.75, height: shown.height * 0.75 };
      const pagePoint = { x: 123.5, y: 234.25 };
      const screen = pageToScreenPoint(pagePoint, viewForPage, frame);
      const back = screenToPagePoint(screen, viewForPage, frame);
      expect(back.x).toBeCloseTo(pagePoint.x, 6);
      expect(back.y).toBeCloseTo(pagePoint.y, 6);
    }
  });

  it("round-trips view points with rotation 0, 90, 180 and 270", () => {
    for (const rotation of [0, 90, 180, 270]) {
      const frame = box(rotation);
      const viewPoint = { x: 123, y: 456 };
      const pagePoint = viewToPagePoint(viewPoint, frame);
      const back = pageToViewPoint(pagePoint, frame);
      expect(back.x).toBeCloseTo(viewPoint.x, 6);
      expect(back.y).toBeCloseTo(viewPoint.y, 6);
    }
  });
});

describe("clamping", () => {
  it("keeps a rect inside the page without squeezing it when it fits", () => {
    const area = { width: 600, height: 800 };
    expect(clampRect({ x: -50, y: 900, width: 100, height: 50 }, area)).toEqual({
      x: 0,
      y: 750,
      width: 100,
      height: 50,
    });
    expect(clampRect({ x: 10, y: 10, width: 900, height: 50 }, area)).toEqual({
      x: 0,
      y: 10,
      width: 600,
      height: 50,
    });
  });

  it("respects a minimum size and clamps inside a rotated crop box", () => {
    const area = { width: 600, height: 800 };
    expect(clampRect({ x: 2, y: 2, width: 0.2, height: 0.2 }, area, { width: 10, height: 10 })).toEqual({
      x: 2,
      y: 2,
      width: 10,
      height: 10,
    });
    const rotated = box(90, 5, 6, 600, 800);
    expect(clampRectToPage({ x: -20, y: -20, width: 100, height: 100 }, rotated)).toEqual({
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    });
    expect(clampRectToPage({ x: 760, y: 560, width: 100, height: 100 }, rotated)).toEqual({
      x: 700,
      y: 500,
      width: 100,
      height: 100,
    });
  });

  it("moves a rect and stops at the page edge", () => {
    const area = { width: 600, height: 800 };
    expect(moveRect({ x: 100, y: 100, width: 50, height: 50 }, -500, 1000, area)).toEqual({
      x: 0,
      y: 750,
      width: 50,
      height: 50,
    });
  });
});

describe("anchor and margin", () => {
  const area = { width: 600, height: 800 };
  const size = { width: 120, height: 60 };

  it("places a box at each anchor with a margin", () => {
    expect(anchorToRect(area, size, "top-left", 10)).toEqual({ x: 10, y: 730, width: 120, height: 60 });
    expect(anchorToRect(area, size, "top-center", 10)).toEqual({ x: 240, y: 730, width: 120, height: 60 });
    expect(anchorToRect(area, size, "top-right", 10)).toEqual({ x: 470, y: 730, width: 120, height: 60 });
    expect(anchorToRect(area, size, "middle-left", 10)).toEqual({ x: 10, y: 370, width: 120, height: 60 });
    expect(anchorToRect(area, size, "center", 10)).toEqual({ x: 240, y: 370, width: 120, height: 60 });
    expect(anchorToRect(area, size, "middle-right", 10)).toEqual({ x: 470, y: 370, width: 120, height: 60 });
    expect(anchorToRect(area, size, "bottom-left", 10)).toEqual({ x: 10, y: 10, width: 120, height: 60 });
    expect(anchorToRect(area, size, "bottom-center", 10)).toEqual({ x: 240, y: 10, width: 120, height: 60 });
    expect(anchorToRect(area, size, "bottom-right", 10)).toEqual({ x: 470, y: 10, width: 120, height: 60 });
  });

  it("measures the nearest named edge and round-trips anchor specs", () => {
    expect(marginForRect({ x: 470, y: 10, width: 120, height: 60 }, area, "bottom-right")).toBe(10);
    expect(marginForRect({ x: 470, y: 10, width: 120, height: 60 }, area, "top-right")).toBe(10);
    expect(marginForRect({ x: 300, y: 300, width: 120, height: 60 }, area, "center")).toBe(0);

    const arbitrary = { x: 333, y: 600, width: 120, height: 60 };
    const spec = describeRect(arbitrary, area);
    expect(spec.anchor).toBe("top-center");
    expect(rectFromSpec(spec, area, size)).toEqual(arbitrary);

    const bottomRight = { x: 470, y: 10, width: 120, height: 60 };
    const described = describeRect(bottomRight, area);
    expect(described).toEqual({ anchor: "bottom-right", margin: 10, offsetX: 0, offsetY: 0 });
    expect(rectFromSpec(described, area, size)).toEqual(bottomRight);

    const offSlot = { x: 450, y: 25, width: 120, height: 60 };
    const offSpec = describeRect(offSlot, area);
    expect(offSpec.anchor).toBe("bottom-right");
    expect(offSpec.margin).toBe(25);
    expect(offSpec.offsetX).toBeCloseTo(-5, 6);
    expect(offSpec.offsetY).toBe(0);
    expect(rectFromSpec(offSpec, area, size)).toEqual(offSlot);
  });
});

describe("snapping", () => {
  const area = { width: 600, height: 800 };

  it("snaps a near-corner drag to the anchor slot", () => {
    const rect = { x: 5, y: 3, width: 120, height: 60 };
    const snapped = snapRect(rect, area, { scale: 1, thresholdPx: 8, margin: 0 });
    expect(snapped.anchor).toBe("bottom-left");
    expect(snapped.rect).toEqual({ x: 0, y: 0, width: 120, height: 60 });
    expect(snapped.guideX).toBe(0);
    expect(snapped.guideY).toBe(0);
  });

  it("leaves a far position alone, and converts the threshold from screen pixels", () => {
    const middle = { x: 200, y: 200, width: 120, height: 60 };
    const free = snapRect(middle, area, { scale: 1, thresholdPx: 8 });
    expect(free.anchor).toBeNull();
    expect(free.rect).toEqual(middle);
    expect(free.guideX).toBeNull();
    expect(free.guideY).toBeNull();

    // 12 points at half a CSS pixel per point is 6 px: inside the 8 px threshold.
    const near = { x: 12, y: 200, width: 120, height: 60 };
    const zoomedOut = snapRect(near, area, { scale: 0.5, thresholdPx: 8 });
    expect(zoomedOut.rect.x).toBe(0);
    expect(zoomedOut.guideX).toBe(0);
    expect(zoomedOut.guideY).toBeNull();
  });

  it("snaps to the centre slot with a centre guide and respects the margin", () => {
    const centred = { x: 243, y: 363, width: 120, height: 60 };
    const snap = snapRect(centred, area, { scale: 1, thresholdPx: 8, margin: 10 });
    expect(snap.rect.x).toBe(240);
    expect(snap.rect.y).toBe(370);
    expect(snap.anchor).toBe("center");
    expect(snap.guideX).toBe(300);
    expect(snap.guideY).toBe(400);

    const corner = snapRect({ x: 13, y: 11, width: 120, height: 60 }, area, {
      scale: 1,
      thresholdPx: 8,
      margin: 10,
    });
    expect(corner.anchor).toBe("bottom-left");
    expect(corner.rect.x).toBe(10);
    expect(corner.rect.y).toBe(10);
  });

  it("only snaps to the allowed anchors", () => {
    const edges = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"] as const;
    const middle = snapRect({ x: 242, y: 365, width: 120, height: 60 }, area, {
      scale: 1,
      thresholdPx: 12,
      anchors: edges,
    });
    expect(middle.anchor).toBeNull();
    expect(middle.rect.y).not.toBe(370);
  });

  it("snaps directly to the nearest anchor for anchor-only placement", () => {
    const size = { width: 80, height: 20 };
    const topRight = snapToAnchor({ x: 500, y: 760, width: 80, height: 20 }, area);
    expect(topRight.anchor).toBe("top-right");
    expect(topRight.margin).toBeCloseTo(20, 6);
    expect(topRight.rect).toEqual(anchorToRect(area, size, "top-right", 20));
    const atCentre = snapToAnchor({ x: 250, y: 390, width: 80, height: 20 }, area, undefined, 30);
    expect(atCentre.anchor).toBe("center");
    expect(atCentre.margin).toBe(30);
    expect(atCentre.rect).toEqual(anchorToRect(area, size, "center", 30));
  });
});

describe("resizeRect", () => {
  const area = { width: 600, height: 800 };

  it("resizes from a corner while the opposite corner stays put", () => {
    const start = { x: 100, y: 100, width: 100, height: 50 };
    expect(resizeRect(start, "se", 20, -10, area)).toEqual({
      x: 100,
      y: 90,
      width: 120,
      height: 60,
    });
    expect(resizeRect(start, "nw", -20, 10, area)).toEqual({
      x: 80,
      y: 100,
      width: 120,
      height: 60,
    });
    expect(resizeRect(start, "ne", 20, 10, area)).toEqual({
      x: 100,
      y: 100,
      width: 120,
      height: 60,
    });
    expect(resizeRect(start, "sw", -20, -10, area)).toEqual({
      x: 80,
      y: 90,
      width: 120,
      height: 60,
    });
  });

  it("stops at the page edge and the minimum size", () => {
    const start = { x: 500, y: 700, width: 100, height: 50 };
    expect(resizeRect(start, "se", 200, -1000, area)).toEqual({
      x: 500,
      y: 0,
      width: 100,
      height: 750,
    });
    const tiny = resizeRect(start, "se", -500, 500, area, { min: { width: 20, height: 10 } });
    expect(tiny).toEqual({ x: 500, y: 740, width: 20, height: 10 });
  });

  it("keeps the aspect ratio when asked", () => {
    const start = { x: 100, y: 100, width: 100, height: 50 };
    const resized = resizeRect(start, "se", 40, 0, area, { keepRatio: true, ratio: 2 });
    expect(resized.width).toBeCloseTo(140, 6);
    expect(resized.height).toBeCloseTo(70, 6);
    expect(resized.x).toBe(100);
    expect(resized.y).toBeCloseTo(80, 6);
    const fromWest = resizeRect(start, "nw", -40, 0, area, { keepRatio: true, ratio: 2 });
    expect(fromWest.width).toBeCloseTo(140, 6);
    expect(fromWest.height).toBeCloseTo(70, 6);
    expect(fromWest.x + fromWest.width).toBeCloseTo(200, 6);
    expect(fromWest.y).toBeCloseTo(100, 6);
  });

  it("resizes from the middle of a side, keeping the opposite side fixed", () => {
    const start = { x: 100, y: 100, width: 100, height: 50 };
    expect(resizeRect(start, "e", 20, 0, area)).toEqual({
      x: 100,
      y: 100,
      width: 120,
      height: 50,
    });
    expect(resizeRect(start, "w", -20, 0, area)).toEqual({
      x: 80,
      y: 100,
      width: 120,
      height: 50,
    });
    expect(resizeRect(start, "n", 0, 10, area)).toEqual({
      x: 100,
      y: 100,
      width: 100,
      height: 60,
    });
    expect(resizeRect(start, "s", 0, -10, area)).toEqual({
      x: 100,
      y: 90,
      width: 100,
      height: 60,
    });
  });

  it("stops an edge at the page edge and keeps the ratio when asked", () => {
    const start = { x: 100, y: 100, width: 100, height: 50 };
    expect(resizeRect(start, "e", 900, 0, area)).toEqual({
      x: 100,
      y: 100,
      width: 500,
      height: 50,
    });
    expect(resizeRect(start, "s", 0, -500, area)).toEqual({
      x: 100,
      y: 0,
      width: 100,
      height: 150,
    });
    expect(resizeRect(start, "e", 40, 0, area, { keepRatio: true, ratio: 2 })).toEqual({
      x: 100,
      y: 100,
      width: 140,
      height: 70,
    });
  });
});

describe("neighborAnchor", () => {
  it("steps between allowed anchors in each direction", () => {
    expect(neighborAnchor("bottom-right", "left")).toBe("bottom-center");
    expect(neighborAnchor("bottom-center", "left")).toBe("bottom-left");
    expect(neighborAnchor("bottom-center", "right")).toBe("bottom-right");
    expect(neighborAnchor("bottom-right", "up")).toBe("middle-right");
    expect(neighborAnchor("middle-right", "up")).toBe("top-right");
    expect(neighborAnchor("top-right", "up")).toBeNull();
    expect(neighborAnchor("bottom-right", "down")).toBeNull();
    expect(neighborAnchor("center", "right")).toBe("middle-right");
    expect(neighborAnchor("center", "up")).toBe("top-center");
    const edgeOnly = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"] as const;
    expect(neighborAnchor("bottom-center", "up", edgeOnly)).toBe("top-center");
    expect(neighborAnchor("top-center", "down", edgeOnly)).toBe("bottom-center");
    expect(neighborAnchor("bottom-center", "left", edgeOnly)).toBe("bottom-left");
  });
});

describe("normalized rects", () => {
  it("round-trips fractions of the page", () => {
    const area = { width: 600, height: 800 };
    const rect = { x: 60, y: 80, width: 120, height: 160 };
    const norm = normalizeRect(rect, area);
    expect(norm).toEqual({ x: 0.1, y: 0.1, width: 0.2, height: 0.2 });
    expect(denormalizeRect(norm, area)).toEqual(rect);
  });
});
