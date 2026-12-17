/**
 * Pure geometry for placing one box on a displayed PDF page.
 *
 * A `Rect` lives in PDF points on the displayed (rotated) page, with its
 * origin at the bottom-left corner and y pointing up. Screen pixels are CSS
 * pixels from the top-left corner of the page element. Page space is the
 * page's own unrotated user space, inside its crop box.
 */

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Rotation = 0 | 90 | 180 | 270;

/** A page's crop box in its own coordinates, plus its clockwise rotation. */
export interface PageBox {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export const ANCHORS = [
  "top-left",
  "top-center",
  "top-right",
  "middle-left",
  "center",
  "middle-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;

export type Anchor = (typeof ANCHORS)[number];

export type Corner = "nw" | "ne" | "se" | "sw";

export type EdgeHandle = "n" | "e" | "s" | "w";

/** A corner or the middle of a side of a rectangle. */
export type Handle = Corner | EdgeHandle;

export const CORNER_HANDLES: readonly Corner[] = ["nw", "ne", "se", "sw"];

export const EDGE_HANDLES: readonly EdgeHandle[] = ["n", "e", "s", "w"];

export const ALL_HANDLES: readonly Handle[] = [
  "nw",
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
];

export type NudgeDirection = "left" | "right" | "up" | "down";

type Vertical = "top" | "middle" | "bottom";
type Horizontal = "left" | "center" | "right";

const HORIZONTAL_ORDER: Readonly<Record<Horizontal, number>> = { left: 0, center: 1, right: 2 };
const VERTICAL_ORDER: Readonly<Record<Vertical, number>> = { bottom: 0, middle: 1, top: 2 };

const ANCHOR_PARTS: Readonly<Record<Vertical, Readonly<Record<Horizontal, Anchor>>>> = {
  top: { left: "top-left", center: "top-center", right: "top-right" },
  middle: { left: "middle-left", center: "center", right: "middle-right" },
  bottom: { left: "bottom-left", center: "bottom-center", right: "bottom-right" },
};

export interface AnchorSpec {
  anchor: Anchor;
  /** Distance from the named edges, in points. */
  margin: number;
  /** How far the box actually sits from that anchored slot, in points. */
  offsetX: number;
  offsetY: number;
}

export interface SnapAnchorResult {
  rect: Rect;
  anchor: Anchor;
  margin: number;
}

export interface SnapResult {
  rect: Rect;
  /** Set when both axes snapped to an allowed anchor position. */
  anchor: Anchor | null;
  /** Vertical guide line in displayed-page points, when x snapped. */
  guideX: number | null;
  /** Horizontal guide line in displayed-page points, when y snapped. */
  guideY: number | null;
}

export interface SnapOptions {
  /** CSS pixels per PDF point. */
  scale: number;
  /** Largest distance in CSS pixels that still snaps. Default 8. */
  thresholdPx?: number;
  /** Distance from the named edges for the anchor slots, in points. Default 0. */
  margin?: number;
  anchors?: readonly Anchor[];
}

function clampNumber(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(low, high));
}

/** Any angle as 0, 90, 180 or 270. */
export function normalizeRotation(angle: number): Rotation {
  if (!Number.isFinite(angle)) return 0;
  const turns = Math.round(angle / 90);
  const mod = ((turns % 4) + 4) % 4;
  if (mod === 1) return 90;
  if (mod === 2) return 180;
  if (mod === 3) return 270;
  return 0;
}

/** Width and height of a page as displayed, after its rotation. */
export function displayedSize(box: PageBox): Size {
  const rotation = normalizeRotation(box.rotation);
  return rotation === 90 || rotation === 270
    ? { width: box.height, height: box.width }
    : { width: box.width, height: box.height };
}

/** A point on the displayed (rotated) page in the page's own coordinates. */
export function viewToPagePoint(point: Point, box: PageBox): Point {
  const rotation = normalizeRotation(box.rotation);
  switch (rotation) {
    case 0:
      return { x: box.x + point.x, y: box.y + point.y };
    case 90:
      return { x: box.x + box.width - point.y, y: box.y + point.x };
    case 180:
      return { x: box.x + box.width - point.x, y: box.y + box.height - point.y };
    case 270:
      return { x: box.x + point.y, y: box.y + box.height - point.x };
  }
}

/** A point in the page's own coordinates on the displayed (rotated) page. */
export function pageToViewPoint(point: Point, box: PageBox): Point {
  const rotation = normalizeRotation(box.rotation);
  switch (rotation) {
    case 0:
      return { x: point.x - box.x, y: point.y - box.y };
    case 90:
      return { x: point.y - box.y, y: box.x + box.width - point.x };
    case 180:
      return { x: box.x + box.width - point.x, y: box.y + box.height - point.y };
    case 270:
      return { x: box.y + box.height - point.y, y: point.x - box.x };
  }
}

/** CSS pixels from the top-left of the page element to displayed-page points. */
export function screenToViewPoint(point: Point, view: Size, shown: Size): Point {
  if (!(view.width > 0 && view.height > 0)) return { x: 0, y: shown.height };
  return {
    x: (point.x / view.width) * shown.width,
    y: shown.height - (point.y / view.height) * shown.height,
  };
}

/** Displayed-page points (bottom-left origin) to CSS pixels from the top-left. */
export function viewToScreenPoint(point: Point, view: Size, shown: Size): Point {
  if (!(shown.width > 0 && shown.height > 0)) return { x: 0, y: 0 };
  return {
    x: (point.x / shown.width) * view.width,
    y: ((shown.height - point.y) / shown.height) * view.height,
  };
}

/** CSS pixels on the page element to the page's own PDF coordinates. */
export function screenToPagePoint(point: Point, view: Size, box: PageBox): Point {
  return viewToPagePoint(screenToViewPoint(point, view, displayedSize(box)), box);
}

/** The page's own PDF coordinates to CSS pixels on the page element. */
export function pageToScreenPoint(point: Point, view: Size, box: PageBox): Point {
  return viewToScreenPoint(pageToViewPoint(point, box), view, displayedSize(box));
}

/** Keeps a rectangle inside `area`, between `min` and the area's size. */
export function clampRect(rect: Rect, area: Size, min: Partial<Size> = {}): Rect {
  const minWidth = Math.min(Math.max(min.width ?? 0, 0), area.width);
  const minHeight = Math.min(Math.max(min.height ?? 0, 0), area.height);
  const width = clampNumber(rect.width, minWidth, area.width);
  const height = clampNumber(rect.height, minHeight, area.height);
  return {
    x: clampNumber(rect.x, 0, area.width - width),
    y: clampNumber(rect.y, 0, area.height - height),
    width,
    height,
  };
}

/** Keeps a rectangle inside a page's displayed crop box. */
export function clampRectToPage(rect: Rect, box: PageBox, min: Partial<Size> = {}): Rect {
  return clampRect(rect, displayedSize(box), min);
}

/** Moves a rectangle, stopped at the page edges; its size is kept. */
export function moveRect(rect: Rect, dx: number, dy: number, area: Size): Rect {
  return clampRect(
    {
      x: rect.x + (Number.isFinite(dx) ? dx : 0),
      y: rect.y + (Number.isFinite(dy) ? dy : 0),
      width: rect.width,
      height: rect.height,
    },
    area,
  );
}

export interface ResizeOptions {
  /** Hold width / height to `ratio`. */
  keepRatio?: boolean;
  /** Width over height, in the page's points. */
  ratio?: number;
  min?: Partial<Size>;
}

/** Resizes a rectangle by one corner or side, keeping the opposite side fixed. */
export function resizeRect(
  rect: Rect,
  handle: Handle,
  dx: number,
  dy: number,
  area: Size,
  options: ResizeOptions = {},
): Rect {
  const minWidth = Math.min(Math.max(options.min?.width ?? 1, 0), area.width);
  const minHeight = Math.min(Math.max(options.min?.height ?? 1, 0), area.height);
  const startLeft = clampNumber(rect.x, 0, area.width);
  const startRight = clampNumber(rect.x + rect.width, 0, area.width);
  const startBottom = clampNumber(rect.y, 0, area.height);
  const startTop = clampNumber(rect.y + rect.height, 0, area.height);
  const west = handle === "nw" || handle === "sw" || handle === "w";
  const east = handle === "ne" || handle === "se" || handle === "e";
  const south = handle === "sw" || handle === "se" || handle === "s";
  const north = handle === "nw" || handle === "ne" || handle === "n";
  const moveX = Number.isFinite(dx) ? dx : 0;
  const moveY = Number.isFinite(dy) ? dy : 0;

  let left = startLeft;
  let right = startRight;
  let bottom = startBottom;
  let top = startTop;

  const ratio = options.ratio;
  if (options.keepRatio === true && ratio !== undefined && ratio > 0 && Number.isFinite(ratio)) {
    const sideways = west || east;
    const upright = north || south;
    const askedWidth = Math.max(1, right - left + (west ? -moveX : east ? moveX : 0));
    const askedHeight = Math.max(1, top - bottom + (south ? -moveY : north ? moveY : 0));
    const roomWidth = west ? right : area.width - left;
    const roomHeight = south ? top : area.height - bottom;
    const most = Math.min(roomWidth, roomHeight * ratio);
    const least = Math.min(Math.max(minWidth, minHeight * ratio), most);
    const wanted =
      sideways && upright
        ? Math.max(askedWidth, askedHeight * ratio)
        : sideways
          ? askedWidth
          : askedHeight * ratio;
    const width = most > 0 ? clampNumber(wanted, least, most) : 0;
    const height = width / ratio;
    if (west) left = right - width;
    else right = left + width;
    if (south) bottom = top - height;
    else top = bottom + height;
  } else {
    if (west) left = clampNumber(left + moveX, 0, right - minWidth);
    if (east) right = clampNumber(right + moveX, left + minWidth, area.width);
    if (south) bottom = clampNumber(bottom + moveY, 0, top - minHeight);
    if (north) top = clampNumber(top + moveY, bottom + minHeight, area.height);
  }

  return { x: left, y: bottom, width: right - left, height: top - bottom };
}

interface AnchorParts {
  vertical: Vertical;
  horizontal: Horizontal;
}

function anchorParts(anchor: Anchor): AnchorParts {
  if (anchor === "center") return { vertical: "middle", horizontal: "center" };
  const dash = anchor.indexOf("-");
  const verticalWord = anchor.slice(0, dash);
  const horizontalWord = anchor.slice(dash + 1);
  const vertical: Vertical =
    verticalWord === "top" ? "top" : verticalWord === "bottom" ? "bottom" : "middle";
  const horizontal: Horizontal =
    horizontalWord === "left" ? "left" : horizontalWord === "right" ? "right" : "center";
  return { vertical, horizontal };
}

function anchorFrom(vertical: Vertical, horizontal: Horizontal): Anchor {
  return ANCHOR_PARTS[vertical][horizontal];
}

/** The rectangle an anchor and margin give a box of `size` on `area`. */
export function anchorToRect(area: Size, size: Size, anchor: Anchor, margin: number): Rect {
  const parts = anchorParts(anchor);
  const x =
    parts.horizontal === "left"
      ? margin
      : parts.horizontal === "right"
        ? area.width - margin - size.width
        : (area.width - size.width) / 2;
  const y =
    parts.vertical === "bottom"
      ? margin
      : parts.vertical === "top"
        ? area.height - margin - size.height
        : (area.height - size.height) / 2;
  return { x, y, width: size.width, height: size.height };
}

/** The distance from the edges an anchor names, taking the nearer one on a corner. */
export function marginForRect(rect: Rect, area: Size, anchor: Anchor): number {
  const parts = anchorParts(anchor);
  const horizontal =
    parts.horizontal === "left"
      ? rect.x
      : parts.horizontal === "right"
        ? area.width - rect.x - rect.width
        : undefined;
  const vertical =
    parts.vertical === "bottom"
      ? rect.y
      : parts.vertical === "top"
        ? area.height - rect.y - rect.height
        : undefined;
  if (horizontal !== undefined && vertical !== undefined) {
    return Math.max(0, Math.min(horizontal, vertical));
  }
  if (horizontal !== undefined) return Math.max(0, horizontal);
  if (vertical !== undefined) return Math.max(0, vertical);
  return 0;
}

/** The nearest anchor to a rectangle, and the offsets from its anchored slot. */
export function describeRect(rect: Rect, area: Size): AnchorSpec {
  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;
  const horizontal: Horizontal =
    centerX < area.width / 3 ? "left" : centerX > (area.width * 2) / 3 ? "right" : "center";
  const vertical: Vertical =
    centerY < area.height / 3 ? "bottom" : centerY > (area.height * 2) / 3 ? "top" : "middle";
  const anchor = anchorFrom(vertical, horizontal);
  const margin = marginForRect(rect, area, anchor);
  const base = anchorToRect(area, { width: rect.width, height: rect.height }, anchor, margin);
  return {
    anchor,
    margin,
    offsetX: rect.x - base.x,
    offsetY: rect.y - base.y,
  };
}

/** Rebuilds a rectangle from an anchor, margin and offsets, kept inside the page. */
export function rectFromSpec(spec: AnchorSpec, area: Size, size: Size): Rect {
  const base = anchorToRect(area, size, spec.anchor, spec.margin);
  return clampRect(
    {
      x: base.x + spec.offsetX,
      y: base.y + spec.offsetY,
      width: size.width,
      height: size.height,
    },
    area,
  );
}

/** Snaps a rectangle to an anchor slot chosen by which third of the page it sits in. */
export function snapToAnchor(
  rect: Rect,
  area: Size,
  anchors: readonly Anchor[] = ANCHORS,
  currentMargin = 0,
): SnapAnchorResult {
  const size = { width: rect.width, height: rect.height };
  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;
  const zoneHorizontal: Horizontal =
    centerX < area.width / 3 ? "left" : centerX > (area.width * 2) / 3 ? "right" : "center";
  const zoneVertical: Vertical =
    centerY < area.height / 3 ? "bottom" : centerY > (area.height * 2) / 3 ? "top" : "middle";
  const allowedHorizontal = horizontalKinds(anchors);
  const allowedVertical = verticalKinds(anchors);

  let horizontal = zoneHorizontal;
  if (!allowedHorizontal.has(horizontal)) {
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const kind of allowedHorizontal) {
      const slotCenter =
        kind === "left"
          ? rect.width / 2
          : kind === "right"
            ? area.width - rect.width / 2
            : area.width / 2;
      const distance = Math.abs(centerX - slotCenter);
      if (distance < bestDistance) {
        bestDistance = distance;
        horizontal = kind;
      }
    }
  }

  let vertical = zoneVertical;
  if (!allowedVertical.has(vertical)) {
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const kind of allowedVertical) {
      const slotCenter =
        kind === "bottom"
          ? rect.height / 2
          : kind === "top"
            ? area.height - rect.height / 2
            : area.height / 2;
      const distance = Math.abs(centerY - slotCenter);
      if (distance < bestDistance) {
        bestDistance = distance;
        vertical = kind;
      }
    }
  }

  const anchor = anchorFrom(vertical, horizontal);
  if (anchors.includes(anchor)) {
    const margin = anchor === "center" ? currentMargin : marginForRect(rect, area, anchor);
    return { rect: clampRect(anchorToRect(area, size, anchor, margin), area), anchor, margin };
  }

  let best: SnapAnchorResult | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const option of anchors) {
    const margin = option === "center" ? currentMargin : marginForRect(rect, area, option);
    const candidate = clampRect(anchorToRect(area, size, option, margin), area);
    const distance = Math.hypot(candidate.x - rect.x, candidate.y - rect.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { rect: candidate, anchor: option, margin };
    }
  }
  return best ?? { rect: clampRect(rect, area), anchor, margin: currentMargin };
}

function horizontalKinds(anchors: readonly Anchor[]): Set<Horizontal> {
  const kinds = new Set<Horizontal>();
  for (const anchor of anchors) kinds.add(anchorParts(anchor).horizontal);
  return kinds;
}

function verticalKinds(anchors: readonly Anchor[]): Set<Vertical> {
  const kinds = new Set<Vertical>();
  for (const anchor of anchors) kinds.add(anchorParts(anchor).vertical);
  return kinds;
}

/** Snaps each axis independently to an anchor slot within `thresholdPx` screen pixels. */
export function snapRect(rect: Rect, area: Size, options: SnapOptions): SnapResult {
  const scale = options.scale > 0 ? options.scale : 1;
  const maxDelta = (options.thresholdPx ?? 8) / scale;
  const margin = options.margin ?? 0;
  const anchors = options.anchors ?? ANCHORS;
  const horizontalOptions = horizontalKinds(anchors);
  const verticalOptions = verticalKinds(anchors);

  const xSlots: { horizontal: Horizontal; target: number; guide: number; delta: number }[] = [
    { horizontal: "left", target: margin, guide: margin, delta: Math.abs(margin - rect.x) },
    {
      horizontal: "center",
      target: (area.width - rect.width) / 2,
      guide: area.width / 2,
      delta: Math.abs((area.width - rect.width) / 2 - rect.x),
    },
    {
      horizontal: "right",
      target: area.width - margin - rect.width,
      guide: area.width - margin,
      delta: Math.abs(area.width - margin - rect.width - rect.x),
    },
  ];
  const ySlots: { vertical: Vertical; target: number; guide: number; delta: number }[] = [
    { vertical: "bottom", target: margin, guide: margin, delta: Math.abs(margin - rect.y) },
    {
      vertical: "middle",
      target: (area.height - rect.height) / 2,
      guide: area.height / 2,
      delta: Math.abs((area.height - rect.height) / 2 - rect.y),
    },
    {
      vertical: "top",
      target: area.height - margin - rect.height,
      guide: area.height - margin,
      delta: Math.abs(area.height - margin - rect.height - rect.y),
    },
  ];
  let bestX: (typeof xSlots)[number] | null = null;
  for (const slot of xSlots) {
    if (!horizontalOptions.has(slot.horizontal) || slot.delta > maxDelta) continue;
    if (!bestX || slot.delta < bestX.delta) bestX = slot;
  }
  let bestY: (typeof ySlots)[number] | null = null;
  for (const slot of ySlots) {
    if (!verticalOptions.has(slot.vertical) || slot.delta > maxDelta) continue;
    if (!bestY || slot.delta < bestY.delta) bestY = slot;
  }

  let anchor: Anchor | null = null;
  if (bestX && bestY) {
    const combined = anchorFrom(bestY.vertical, bestX.horizontal);
    if (anchors.includes(combined)) anchor = combined;
  }
  const snapped = clampRect(
    {
      x: bestX ? bestX.target : rect.x,
      y: bestY ? bestY.target : rect.y,
      width: rect.width,
      height: rect.height,
    },
    area,
  );
  return {
    rect: snapped,
    anchor,
    guideX: bestX ? bestX.guide : null,
    guideY: bestY ? bestY.guide : null,
  };
}

/** The next allowed anchor one step left, right, up or down from `anchor`. */
export function neighborAnchor(
  anchor: Anchor,
  direction: NudgeDirection,
  anchors: readonly Anchor[] = ANCHORS,
): Anchor | null {
  const from = anchorParts(anchor);
  if (direction === "left" || direction === "right") {
    const here = HORIZONTAL_ORDER[from.horizontal];
    let best: Anchor | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const option of anchors) {
      const parts = anchorParts(option);
      if (parts.vertical !== from.vertical) continue;
      const there = HORIZONTAL_ORDER[parts.horizontal];
      const delta = direction === "left" ? here - there : there - here;
      if (delta > 0 && delta < bestDistance) {
        bestDistance = delta;
        best = option;
      }
    }
    return best;
  }
  const here = VERTICAL_ORDER[from.vertical];
  let best: Anchor | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const option of anchors) {
    const parts = anchorParts(option);
    if (parts.horizontal !== from.horizontal) continue;
    const there = VERTICAL_ORDER[parts.vertical];
    const delta = direction === "up" ? there - here : here - there;
    if (delta > 0 && delta < bestDistance) {
      bestDistance = delta;
      best = option;
    }
  }
  return best;
}

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A rectangle as fractions of an area, origin bottom-left. */
export function normalizeRect(rect: Rect, area: Size): NormalizedRect {
  return {
    x: rect.x / area.width,
    y: rect.y / area.height,
    width: rect.width / area.width,
    height: rect.height / area.height,
  };
}

/** A normalized rectangle back in points on an area of `area` size. */
export function denormalizeRect(rect: NormalizedRect, area: Size): Rect {
  return {
    x: rect.x * area.width,
    y: rect.y * area.height,
    width: rect.width * area.width,
    height: rect.height * area.height,
  };
}
