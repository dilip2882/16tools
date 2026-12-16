import { openPdf, type PDFDocumentProxy } from '@/lib/vendor/pdfjs';
import { toRuns, type TextRun } from './layout';
import { isObject, isString } from '@/lib/guards';

export interface PdfTextPage {
  /** One-based. */
  number: number;
  runs: TextRun[];
}

export interface PdfText {
  /** The document's own title, if it declares one. */
  title: string | null;
  pages: PdfTextPage[];
}

export interface ExtractOptions {
  signal?: AbortSignal;
  /** Called before each page is read: (pages done, page count). */
  onPage?: (done: number, total: number) => void;
  /** Opens the PDF bytes with pdf.js; tests can pass another pdf.js build. */
  openPdf?: (data: Uint8Array | ArrayBuffer) => Promise<PDFDocumentProxy>;
}

/**
 * Reads the text layer of every page with pdf.js (loaded on first use). The
 * buffer is handed to pdf.js, which takes it over: pass a copy to keep yours.
 * A password-protected or unreadable file is refused by the pdf.js loader with
 * a ToolError. Pages without a text layer come back with no runs.
 */
export async function extractPdfText(
  data: Uint8Array | ArrayBuffer,
  options: ExtractOptions = {},
): Promise<PdfText> {
  const { signal, onPage, openPdf: open = openPdf } = options;
  const pdf = await open(data);
  try {
    signal?.throwIfAborted();
    let title: string | null = null;
    try {
      const info = (await pdf.getMetadata()).info;
      if (isObject(info)) {
        const value = info.Title;
        title = isString(value) && value.trim() !== '' ? value.trim() : null;
      }
    } catch {
      // A damaged information dictionary should not cost the text.
    }
    const pages: PdfTextPage[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      signal?.throwIfAborted();
      onPage?.(number - 1, pdf.numPages);
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      pages.push({ number, runs: toRuns(content.items) });
      page.cleanup();
    }
    signal?.throwIfAborted();
    return { title, pages };
  } finally {
    await pdf.loadingTask.destroy();
  }
}
