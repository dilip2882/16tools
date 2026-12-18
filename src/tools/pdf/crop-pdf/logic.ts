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
import { uniqueNames } from '@/lib/files';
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

export interface ManualCrop {
  kind: 'manual';
  /** Sides to trim, seen on the shown page, in points. */
  sides: Sides;
  scope: Options['scope'];
  pages: string;
}

export interface AutoCrop {
  kind: 'auto';
  /** Trim every page by what is blank on all of them instead of each page's own bounds. */
  same: boolean;
  /** One entry per page, from a scan of each page; null for a blank page. */
  found: readonly (Sides | null)[];
}

export type CropRequest = ManualCrop | AutoCrop;

export interface CropHooks {
  signal?: AbortSignal;
}

export interface CropOutput {
  name: string;
  data: Uint8Array<ArrayBuffer>;
  pages: number;
  cropped: number;
}

export interface BatchPlan {
  /** The output name for each input file, in order and unique within the batch. */
  names: string[];
  /** More than one output is offered as one zip archive. */
  zipped: boolean;
  zipName: string;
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

/** What one page's content scan found: nothing, or its bounds and the sizes they were measured in. */
export interface PageScan {
  bounds: PixelBounds | null;
  pixels: Size;
  shown: Size;
}

/** The trims each scanned page calls for, keeping `padding` points around its content. */
export function trimsForScans(scans: readonly PageScan[], padding: number): (Sides | null)[] {
  return scans.map((scan) =>
    scan.bounds ? trimsFromBounds(scan.bounds, scan.pixels, scan.shown, padding) : null,
  );
}

/**
 * One crop for every page: on each side, only what is blank on all pages. The
 * blank pages (null) do not count. Null when every page is blank.
 */
export function commonTrims(trims: readonly (Sides | null)[]): Sides | null {
  const found = trims.filter((sides): sides is Sides => sides !== null);
  if (found.length === 0) return null;
  return {
    top: Math.min(...found.map((sides) => sides.top)),
    right: Math.min(...found.map((sides) => sides.right)),
    bottom: Math.min(...found.map((sides) => sides.bottom)),
    left: Math.min(...found.map((sides) => sides.left)),
  };
}

/** Each page's own trims, or the common crop when `same` is on. Blank pages get no trim. */
export function trimsForPages(found: readonly (Sides | null)[], same: boolean): Sides[] {
  if (same) {
    const sides = commonTrims(found) ?? NO_TRIM;
    return found.map(() => ({ ...sides }));
  }
  return found.map((sides) => (sides ? { ...sides } : { ...NO_TRIM }));
}

/** What to trim from each page for "To the content"; refuses a blank document or a count mismatch. */
export function pageTrims(
  found: readonly (Sides | null)[],
  same: boolean,
  pageCount: number,
): Sides[] {
  if (found.length !== pageCount) throw new ToolError(s.wrongCount);
  if (found.every((sides) => sides === null)) {
    throw new ToolError(s.allBlank, { detail: s.allBlankDetail });
  }
  return trimsForPages(found, same);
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

/** How a batch of PDFs comes back: one name per file, zipped when there is more than one. */
export function planBatch(fileNames: readonly string[]): BatchPlan {
  const names = uniqueNames(fileNames.map((name) => pdfFileName(name, s.suffix)));
  return { names, zipped: names.length > 1, zipName: s.zipName };
}

/**
 * Sets the crop boxes. Viewers and printers show only the cropped area; the
 * content outside stays in the file, hidden, and nothing is redrawn. Pages
 * left out keep their own crop box.
 */
export async function cropPdf(
  data: Uint8Array | ArrayBuffer,
  fileName: string,
  request: CropRequest,
  hooks: CropHooks = {},
): Promise<CropOutput> {
  const document = await openPdf(data);
  hooks.signal?.throwIfAborted();
  const pages = document.getPages();
  let cropped = 0;
  if (request.kind === 'manual') {
    const { sides, scope, pages: selection } = request;
    checkLength(sides.top, s.top);
    checkLength(sides.right, s.right);
    checkLength(sides.bottom, s.bottom);
    checkLength(sides.left, s.left);
    if (!(sides.top + sides.right + sides.bottom + sides.left > 0)) {
      throw new ToolError(s.nothingToCrop);
    }
    const chosen = new Set(cropPages(scope, selection, pages.length));
    for (const [index, page] of pages.entries()) {
      if (!chosen.has(index + 1)) continue;
      hooks.signal?.throwIfAborted();
      await setCropBox(page, planCrop(readGeometry(page), sides, index + 1));
      cropped += 1;
    }
  } else {
    const trims = pageTrims(request.found, request.same, pages.length);
    for (const [index, page] of pages.entries()) {
      hooks.signal?.throwIfAborted();
      const sides = trims[index] ?? NO_TRIM;
      if (sides.top + sides.right + sides.bottom + sides.left === 0) continue;
      await setCropBox(page, planCrop(readGeometry(page), sides, index + 1));
      cropped += 1;
    }
  }
  return {
    name: pdfFileName(fileName, s.suffix),
    data: await savePdf(document),
    pages: pages.length,
    cropped,
  };
}
