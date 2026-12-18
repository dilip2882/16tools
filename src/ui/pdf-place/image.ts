/**
 * Pure placement helpers for tools that place something on a bitmap.
 *
 * Stage coordinates are the ones `geometry.ts` uses: pixels of the picture,
 * origin at the bottom-left, y pointing up. A picture's own pixels have their
 * origin at the top-left, y pointing down; the helpers here convert between
 * the two and between a box and the position/offset fields a tool shows.
 */
import { anchorToRect, type Anchor, type Point, type Rect, type Size } from "./geometry";

export const IMAGE_POSITIONS = [
  "top-left",
  "top",
  "top-right",
  "left",
  "center",
  "right",
  "bottom-left",
  "bottom",
  "bottom-right",
] as const;

export type ImagePosition = (typeof IMAGE_POSITIONS)[number];

const ANCHOR_OF_POSITION: Readonly<Record<ImagePosition, Anchor>> = {
  "top-left": "top-left",
  top: "top-center",
  "top-right": "top-right",
  left: "middle-left",
  center: "center",
  right: "middle-right",
  "bottom-left": "bottom-left",
  bottom: "bottom-center",
  "bottom-right": "bottom-right",
};

const FRACTION_OF_POSITION: Readonly<Record<ImagePosition, Point>> = {
  "top-left": { x: 0, y: 0 },
  top: { x: 0.5, y: 0 },
  "top-right": { x: 1, y: 0 },
  left: { x: 0, y: 0.5 },
  center: { x: 0.5, y: 0.5 },
  right: { x: 1, y: 0.5 },
  "bottom-left": { x: 0, y: 1 },
  bottom: { x: 0.5, y: 1 },
  "bottom-right": { x: 1, y: 1 },
};

export interface BoxPlacement {
  position: ImagePosition;
  /** Shares of the picture's width and height from the anchored slot. */
  offsetX: number;
  offsetY: number;
}

export function anchorOfPosition(position: ImagePosition): Anchor {
  return ANCHOR_OF_POSITION[position];
}

export function positionOfAnchor(anchor: Anchor): ImagePosition {
  switch (anchor) {
    case "top-left":
      return "top-left";
    case "top-center":
      return "top";
    case "top-right":
      return "top-right";
    case "middle-left":
      return "left";
    case "center":
      return "center";
    case "middle-right":
      return "right";
    case "bottom-left":
      return "bottom-left";
    case "bottom-center":
      return "bottom";
    case "bottom-right":
      return "bottom-right";
  }
}

/** A picture-pixel rectangle (top-left origin, y down) as a stage rectangle. */
export function imageToStage(rect: Rect, area: Size): Rect {
  return { x: rect.x, y: area.height - rect.y - rect.height, width: rect.width, height: rect.height };
}

/** A stage rectangle (bottom-left origin, y up) as a picture-pixel rectangle. */
export function stageToImage(rect: Rect, area: Size): Rect {
  return { x: rect.x, y: area.height - rect.y - rect.height, width: rect.width, height: rect.height };
}

/** The nearest of the nine positions to a stage rectangle. */
export function nearestImagePosition(rect: Rect, area: Size): ImagePosition {
  const size = { width: rect.width, height: rect.height };
  let best: ImagePosition = "center";
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const position of IMAGE_POSITIONS) {
    const slot = anchorToRect(area, size, anchorOfPosition(position), 0);
    const distance = (slot.x - rect.x) ** 2 + (slot.y - rect.y) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = position;
    }
  }
  return best;
}

/** The stage rectangle of a `size` box at a position plus offsets, in shares of the picture. */
export function positionedRect(
  area: Size,
  size: Size,
  position: ImagePosition,
  offsetX: number,
  offsetY: number,
): Rect {
  const fraction = FRACTION_OF_POSITION[position];
  const left = fraction.x * (area.width - size.width) + (area.width * offsetX) / 100;
  const top = fraction.y * (area.height - size.height) + (area.height * offsetY) / 100;
  return {
    x: left,
    y: area.height - top - size.height,
    width: size.width,
    height: size.height,
  };
}

/** The position and offsets that put a `size` box with its top-left at `topLeft`. */
export function placementFromBox(area: Size, size: Size, topLeft: Point): BoxPlacement {
  const rect: Rect = {
    x: topLeft.x,
    y: area.height - topLeft.y - size.height,
    width: size.width,
    height: size.height,
  };
  const position = nearestImagePosition(rect, area);
  const fraction = FRACTION_OF_POSITION[position];
  return {
    position,
    offsetX:
      area.width > 0
        ? ((topLeft.x - fraction.x * (area.width - size.width)) / area.width) * 100
        : 0,
    offsetY:
      area.height > 0
        ? ((topLeft.y - fraction.y * (area.height - size.height)) / area.height) * 100
        : 0,
  };
}

/** The position and offsets of a stage rectangle. */
export function placementOfRect(rect: Rect, area: Size): BoxPlacement {
  return placementFromBox(
    area,
    { width: rect.width, height: rect.height },
    { x: rect.x, y: area.height - rect.y - rect.height },
  );
}

function clampPercent(value: number): number {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 50;
}

/** A box at a horizontal and vertical share (0 to 100) of the room around it. */
export function fractionalRect(area: Size, size: Size, xPercent: number, yPercent: number): Rect {
  const x = clampPercent(xPercent);
  const y = clampPercent(yPercent);
  const left = (Math.max(0, area.width - size.width) * x) / 100;
  const top = (Math.max(0, area.height - size.height) * y) / 100;
  return {
    x: left,
    y: area.height - top - size.height,
    width: size.width,
    height: size.height,
  };
}

/** The horizontal and vertical shares (0 to 100) that put a `size` box at `topLeft`. */
export function fractionsForTopLeft(area: Size, size: Size, topLeft: Point): Point {
  const roomX = area.width - size.width;
  const roomY = area.height - size.height;
  return {
    x: roomX > 0 ? clampPercent((topLeft.x / roomX) * 100) : 50,
    y: roomY > 0 ? clampPercent((topLeft.y / roomY) * 100) : 50,
  };
}

/** The shares of a stage rectangle, measured on the room around its own size. */
export function fractionsOfRect(rect: Rect, area: Size): Point {
  return fractionsForTopLeft(
    area,
    { width: rect.width, height: rect.height },
    { x: rect.x, y: area.height - rect.y - rect.height },
  );
}

/** The scale factor a resize asked for: the axis that moved more, relatively. */
export function resizeFactor(next: Size, previous: Size): number {
  const rw = previous.width > 0 ? next.width / previous.width : 1;
  const rh = previous.height > 0 ? next.height / previous.height : 1;
  if (!Number.isFinite(rw) || !Number.isFinite(rh)) return 1;
  return Math.abs(rw - 1) >= Math.abs(rh - 1) ? rw : rh;
}
