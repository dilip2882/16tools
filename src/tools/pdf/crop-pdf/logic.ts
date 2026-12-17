import {
  checkLength,
  checkPageSize,
  displayedSize,
  insetBox,
  readGeometry,
  setCropBox,
  toPoints,
  unrotateSides,
  type Box,
  type LengthUnit,
  type PageGeometry,
  type Sides,
} from '@/engines/pdf-page-geometry';
import { openPdf, parsePageRanges, pdfFileName, savePdf } from '@/engines/pdf-pages';
import { ToolError } from '@/lib/errors';
import type { Options } from './options';
import { s } from './strings';

/** The longest side, in pixels, a page is rendered at to look for content. */
export const SCAN_SIDE = 1000;

/** The smallest crop box side, in points, a page may be left with. */
export const MIN_CROP_SIDE = 3;

export interface Size {
  width: number;
  height: number;
}

/** A rectangle on the shown page, in points, from its bottom-left corner. */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The four sides of a page as it is shown, in points. */
export function sidesInPoints(
  values: Pick<Options, 'unit' | 'top' | 'right' | 'bottom' | 'left'>,
): Sides {
  return {
    top: toPoints(checkLength(values.top, s.top), values.unit),
    right: toPoints(checkLength(values.right, s.right), values.unit),
    bottom: toPoints(checkLength(values.bottom, s.bottom), values.unit),
    left: toPoints(checkLength(values.left, s.left), values.unit),
  };
}

/** A length in points, as the number shown in the chosen unit. */
export function unitFromPoints(points: number, unit: LengthUnit): number {
  const per = toPoints(1, unit);
  return Math.round((points / per) * 100) / 100;
}

/** A number in the chosen unit, in points. */
export function pointsFromUnit(value: number, unit: LengthUnit): number {
  return toPoints(value, unit);
}

/** The sides of a page the shown rectangle leaves out, in points. */
export function sidesFromRect(rect: CropRect, shown: Size): Sides {
  return {
    top: Math.max(0, shown.height - (rect.y + rect.height)),
    right: Math.max(0, shown.width - (rect.x + rect.width)),
    bottom: Math.max(0, rect.y),
    left: Math.max(0, rect.x),
  };
}

/** The rectangle on the shown page that the four sides leave in, in points. */
export function rectFromSides(sides: Sides, shown: Size): CropRect {
  return {
    x: sides.left,
    y: sides.bottom,
    width: shown.width - sides.left - sides.right,
    height: shown.height - sides.top - sides.bottom,
  };
}

/** The render scale that makes a page's longer side SCAN_SIDE pixels. */
export function scanScale(shown: Size): number {
  return SCAN_SIDE / Math.max(shown.width, shown.height);
}

/** Pixel rows and columns that hold content: left and top inclusive, right and bottom exclusive. */
export interface PixelBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The smallest rectangle holding every pixel that is not blank, in an RGBA
 * image drawn over white. A pixel is blank when each of its colour channels is
 * within `tolerance` of 255. Null when the whole image is blank.
 */
export function contentBounds(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance: number,
): PixelBounds | null {
  if (pixels.length < width * height * 4) throw new RangeError('Too few pixels for the size.');
  const floor = 255 - Math.max(0, Math.min(255, tolerance));
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width * 4;
    let first = -1;
    let last = -1;
    for (let x = 0; x < width; x += 1) {
      const at = row + x * 4;
      if (pixels[at]! < floor || pixels[at + 1]! < floor || pixels[at + 2]! < floor) {
        if (first < 0) first = x;
        last = x;
      }
    }
    if (first < 0) continue;
    if (top === height) top = y;
    bottom = y;
    if (first < left) left = first;
    if (last > right) right = last;
  }
  return bottom < 0 ? null : { left, top, right: right + 1, bottom: bottom + 1 };
}

const NO_TRIM: Sides = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Turns content bounds found in a render of `pixelWidth` × `pixelHeight` into
 * amounts to trim from each side of a page shown `shownWidth` × `shownHeight`
 * points, keeping `padding` points of space. A blank page is not trimmed.
 */
export function trimsFromBounds(
  bounds: PixelBounds | null,
  pixels: Size,
  shown: Size,
  padding: number,
): Sides {
  if (!bounds) return { ...NO_TRIM };
  const fx = shown.width / pixels.width;
  const fy = shown.height / pixels.height;
  const keep = (amount: number) => Math.max(0, amount - padding);
  return {
    left: keep(bounds.left * fx),
    right: keep((pixels.width - bounds.right) * fx),
    top: keep(bounds.top * fy),
    bottom: keep((pixels.height - bounds.bottom) * fy),
  };
}

/** The padding to keep around detected content, in points. */
export function paddingPoints(options: Pick<Options, 'padding' | 'unit'>): number {
  return toPoints(checkLength(options.padding, s.padding), options.unit);
}

/** The new crop box of one page, from amounts seen on screen. */
export function planCrop(geometry: PageGeometry, trims: Sides, pageNumber: number): Box {
  const box = insetBox(geometry.visible, unrotateSides(trims, geometry.rotation));
  const refuse = () =>
    new ToolError(s.leavesNothing(pageNumber), { detail: s.leavesNothingDetail });
  if (!box) throw refuse();
  try {
    checkPageSize(displayedSize(box, geometry.rotation));
  } catch {
    throw refuse();
  }
  return box;
}

/** The crop box of one page from a rectangle drawn on its shown page. */
export function planRectCrop(
  geometry: PageGeometry,
  rect: CropRect,
  pageNumber: number,
): Box {
  const shown = displayedSize(geometry.visible, geometry.rotation);
  return planCrop(geometry, sidesFromRect(rect, shown), pageNumber);
}

/** The one-based pages a crop applies to, ascending and without repeats. */
export function cropPages(
  scope: Options['scope'],
  pages: string,
  pageCount: number,
): number[] {
  if (scope === 'all') {
    return Array.from({ length: pageCount }, (_unused, index) => index + 1);
  }
  if (pages.trim() === '') throw new ToolError(s.enterPages);
  const selected = parsePageRanges(pages, pageCount, { allowDuplicates: true });
  return [...new Set(selected.map((index) => index + 1))].toSorted((a, b) => a - b);
}

export interface CropRequest {
  /** Sides to trim, seen on the shown page, in points. */
  sides: Sides;
  /** One-based pages to crop. */
  pages: readonly number[];
}

/**
 * Sets the crop box of the chosen pages. Viewers and printers show only the
 * cropped area; the content outside stays in the file, hidden, and nothing is
 * redrawn. Pages left out keep their own crop box.
 */
export async function cropPdf(
  data: Uint8Array | ArrayBuffer,
  fileName: string,
  request: CropRequest,
  hooks: { signal?: AbortSignal } = {},
): Promise<{ name: string; data: Uint8Array<ArrayBuffer>; pages: number; cropped: number }> {
  const document = await openPdf(data);
  hooks.signal?.throwIfAborted();
  const pages = document.getPages();
  const { sides } = request;
  checkLength(sides.top, s.top);
  checkLength(sides.right, s.right);
  checkLength(sides.bottom, s.bottom);
  checkLength(sides.left, s.left);
  if (!(sides.top + sides.right + sides.bottom + sides.left > 0)) {
    throw new ToolError(s.nothingToCrop);
  }
  const chosen = new Set<number>();
  for (const number of request.pages) {
    if (!Number.isInteger(number) || number < 1 || number > pages.length) {
      throw new ToolError(s.noSuchPage(number, pages.length));
    }
    chosen.add(number);
  }
  if (chosen.size === 0) throw new ToolError(s.enterPages);
  for (const [index, page] of pages.entries()) {
    if (!chosen.has(index + 1)) continue;
    hooks.signal?.throwIfAborted();
    await setCropBox(page, planCrop(readGeometry(page), sides, index + 1));
  }
  return {
    name: pdfFileName(fileName, s.suffix),
    data: await savePdf(document),
    pages: pages.length,
    cropped: chosen.size,
  };
}
