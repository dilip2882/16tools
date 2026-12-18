import { ToolError } from '@/lib/errors';
import { openPdf, type PDFDocumentProxy } from '@/lib/vendor/pdfjs';
import { drawPage, releaseCanvas } from '@/ui/pdf-stage';
import { contentBounds, scanScale, type PageScan } from './logic';
import { s } from './strings';

export interface ScanOptions {
  tolerance: number;
  signal?: AbortSignal;
  onPage?: (page: number, total: number) => void;
}

/** Renders every page of an open PDF small and records where its content lies. */
export async function scanOpenPdf(
  pdf: PDFDocumentProxy,
  options: ScanOptions,
): Promise<PageScan[]> {
  const { tolerance, signal, onPage } = options;
  const scans: PageScan[] = [];
  const total = pdf.numPages;
  for (let number = 1; number <= total; number += 1) {
    signal?.throwIfAborted();
    onPage?.(number, total);
    const { canvas, shown } = await drawPage(
      pdf,
      number,
      (size) => {
        const scale = scanScale(size);
        return {
          width: Math.max(1, Math.floor(size.width * scale)),
          height: Math.max(1, Math.floor(size.height * scale)),
        };
      },
      signal,
    );
    try {
      signal?.throwIfAborted();
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new ToolError(s.noCanvas);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      scans.push({
        bounds: contentBounds(pixels.data, canvas.width, canvas.height, tolerance),
        pixels: { width: canvas.width, height: canvas.height },
        shown,
      });
    } finally {
      releaseCanvas(canvas);
    }
  }
  return scans;
}

/** Opens PDF bytes with pdf.js, scans every page, and lets go of the reader. */
export async function scanPdfBytes(
  data: Uint8Array,
  options: ScanOptions,
): Promise<PageScan[]> {
  options.signal?.throwIfAborted();
  // pdf.js takes ownership of the buffer it is given, so it gets a copy.
  const pdf = await openPdf(data.slice());
  try {
    return await scanOpenPdf(pdf, options);
  } finally {
    await pdf.loadingTask.destroy();
  }
}
