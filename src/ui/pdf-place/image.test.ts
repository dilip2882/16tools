import { describe, expect, it } from "vitest";
import {
  fractionalRect,
  fractionsForTopLeft,
  fractionsOfRect,
  imageToStage,
  nearestImagePosition,
  placementFromBox,
  placementOfRect,
  positionOfAnchor,
  positionedRect,
  resizeFactor,
  stageToImage,
  anchorOfPosition,
  IMAGE_POSITIONS,
} from "./image";
import { ANCHORS, anchorToRect } from "./geometry";

const area = { width: 1000, height: 500 };
const size = { width: 200, height: 100 };

describe("picture and stage rectangles", () => {
  it("round-trips between the two origins", () => {
    const top = { x: 120, y: 40, width: 200, height: 100 };
    const stage = imageToStage(top, area);
    expect(stage).toEqual({ x: 120, y: 360, width: 200, height: 100 });
    expect(stageToImage(stage, area)).toEqual(top);
  });
});

describe("image positions", () => {
  it("maps every position to its geometry anchor and back", () => {
    for (const position of IMAGE_POSITIONS) {
      expect(positionOfAnchor(anchorOfPosition(position))).toBe(position);
    }
    for (const anchor of ANCHORS) {
      expect(anchorOfPosition(positionOfAnchor(anchor))).toBe(anchor);
    }
  });

  it("finds the nearest position for a box", () => {
    expect(nearestImagePosition(imageToStage({ x: 0, y: 0, width: 200, height: 100 }, area), area)).toBe(
      "top-left",
    );
    expect(
      nearestImagePosition(imageToStage({ x: 400, y: 200, width: 200, height: 100 }, area), area),
    ).toBe("center");
    expect(
      nearestImagePosition(imageToStage({ x: 800, y: 400, width: 200, height: 100 }, area), area),
    ).toBe("bottom-right");
    expect(
      nearestImagePosition(imageToStage({ x: 400, y: 400, width: 200, height: 100 }, area), area),
    ).toBe("bottom");
  });

  it("places a box by position and offsets, and recovers the placement", () => {
    const box = positionedRect(area, size, "bottom-right", 0, 0);
    expect(box).toEqual({ x: 800, y: 0, width: 200, height: 100 });
    expect(placementOfRect(box, area)).toEqual({ position: "bottom-right", offsetX: 0, offsetY: 0 });

    const moved = positionedRect(area, size, "center", 12.5, -8);
    const back = placementOfRect(moved, area);
    expect(back.position).toBe("center");
    expect(back.offsetX).toBeCloseTo(12.5, 9);
    expect(back.offsetY).toBeCloseTo(-8, 9);
    expect(positionedRect(area, size, back.position, back.offsetX, back.offsetY)).toEqual(moved);
  });

  it("places a box at an arbitrary top-left and preserves it", () => {
    const topLeft = { x: 137, y: 211 };
    const placed = placementFromBox(area, size, topLeft);
    const rect = positionedRect(area, size, placed.position, placed.offsetX, placed.offsetY);
    expect(stageToImage(rect, area).x).toBeCloseTo(topLeft.x, 9);
    expect(stageToImage(rect, area).y).toBeCloseTo(topLeft.y, 9);
  });

  it("keeps exact anchor slots at zero offset", () => {
    for (const position of IMAGE_POSITIONS) {
      const slot = anchorToRect(area, size, anchorOfPosition(position), 0);
      const placed = placementOfRect(slot, area);
      expect(placed.position).toBe(position);
      expect(placed.offsetX).toBeCloseTo(0, 9);
      expect(placed.offsetY).toBeCloseTo(0, 9);
    }
  });
});

describe("fractional placement", () => {
  it("places at 0, 50 and 100 across the room around the box", () => {
    expect(fractionalRect(area, size, 0, 0)).toEqual({ x: 0, y: 400, width: 200, height: 100 });
    expect(fractionalRect(area, size, 50, 50)).toEqual({ x: 400, y: 200, width: 200, height: 100 });
    expect(fractionalRect(area, size, 100, 100)).toEqual({ x: 800, y: 0, width: 200, height: 100 });
  });

  it("recovers the shares of a box and round-trips", () => {
    const box = fractionalRect(area, size, 33, 66);
    expect(fractionsOfRect(box, area)).toEqual({ x: 33, y: 66 });
    const shares = fractionsForTopLeft(area, size, { x: 200, y: 100 });
    expect(shares.x).toBeCloseTo(25, 9);
    expect(shares.y).toBeCloseTo(25, 9);
  });

  it("clamps shares and copes with a box as large as the picture", () => {
    expect(fractionalRect(area, size, -10, 300)).toEqual({ x: 0, y: 0, width: 200, height: 100 });
    expect(fractionsOfRect(fractionalRect(area, { width: 1000, height: 500 }, 20, 80), area)).toEqual({
      x: 50,
      y: 50,
    });
  });
});

describe("resizeFactor", () => {
  it("takes the axis that changed more, relatively", () => {
    expect(resizeFactor({ width: 400, height: 100 }, size)).toBe(2);
    expect(resizeFactor({ width: 200, height: 150 }, size)).toBeCloseTo(1.5, 9);
    expect(resizeFactor({ width: 300, height: 125 }, size)).toBeCloseTo(1.5, 9);
    expect(resizeFactor(size, size)).toBe(1);
  });
});

