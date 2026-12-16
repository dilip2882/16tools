import type * as PdfJs from 'pdfjs-dist';
import { loadPdfJs, type PDFPageProxy } from '@/lib/vendor/pdfjs';
import { isNumber } from '@/lib/guards';
import { findRules, placeRuns, type Matrix, type PlacedRun, type Rule } from './geometry';

/** One page's text and rules in display space (see geometry.ts). */
export interface PageLayout {
  /** One-based. */
  number: number;
  /** As shown, in points, rotation applied. */
  width: number;
  height: number;
  /** The page's own /Rotate, in degrees. */
  rotation: number;
  runs: PlacedRun[];
  rules: Rule[];
  /** Images the page paints. */
  images: number;
  /** The page drew too many paths to read them all; `rules` holds those read. */
  truncated: boolean;
}

/**
 * Reads where a page's text and straight lines are, as the page is shown. The
 * text comes from `getTextContent`, the lines from the operator list (with
 * annotations left out). Both are computed in pdf.js's own worker.
 */
export async function readPageLayout(
  page: PDFPageProxy,
  options: {
    signal?: AbortSignal;
    loadPdfJs?: () => Promise<Pick<typeof PdfJs, 'AnnotationMode' | 'OPS'>>;
  } = {},
): Promise<PageLayout> {
  const load = options.loadPdfJs ?? loadPdfJs;
  const pdfjs = await load();
  options.signal?.throwIfAborted();
  const viewport = page.getViewport({ scale: 1 });
  const [a, b, c, d, e, f] = viewport.transform;
  if (!isNumber(a) || !isNumber(b) || !isNumber(c) || !isNumber(d) || !isNumber(e) || !isNumber(f)) {
    throw new Error('pdf.js returned an invalid viewport transform');
  }
  const transform: Matrix = [a, b, c, d, e, f];
  const content = await page.getTextContent();
  options.signal?.throwIfAborted();
  const list = await page.getOperatorList({ annotationMode: pdfjs.AnnotationMode.DISABLE });
  options.signal?.throwIfAborted();
  const view = { width: viewport.width, height: viewport.height, transform };
  const found = findRules(list.fnArray, list.argsArray, pdfjs.OPS, view);
  return {
    number: page.pageNumber,
    width: viewport.width,
    height: viewport.height,
    rotation: page.rotate,
    runs: placeRuns(content.items, transform),
    rules: found.rules,
    images: found.images,
    truncated: found.truncated,
  };
}
