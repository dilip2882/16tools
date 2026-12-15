/**
 * Reads what the EPUB is made from: each page's lines, the bookmarks and the
 * document's title, author and language. pdf.js parses in its own worker; this
 * side asks for one page at a time, so the page stays responsive and Cancel
 * works between pages.
 *
 * The pdf-text engine's `extractPdfText` returns only the title and the runs;
 * the bookmarks, author and language are read here through the same pdf.js
 * helper.
 */
import { layoutLines, toRuns } from '@/engines/pdf-text';
import { ToolError } from '@/lib/errors';
import { code } from '@/lib/strings';
import { openPdf, type PDFDocumentProxy } from '@/lib/vendor/pdfjs';
import { MAX_PAGES, destinationTarget, type OutlineEntry, type PageLines } from './logic';
import { s } from './strings';
import { isNumber, isObject, isString } from '@/lib/guards';

export interface PdfBook {
  pageCount: number;
  title: string | null;
  author: string | null;
  language: string | null;
  pages: PageLines[];
  outline: OutlineEntry[];
}

const MAX_BOOKMARKS = 5000;
const MAX_DEPTH = 3;


type PdfInfo = Awaited<ReturnType<PDFDocumentProxy['getMetadata']>>['info'];
type OutlineNodes = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>;

function infoText(info: PdfInfo | undefined, key: string): string | null {
  if (!isObject(info)) return null;
  const value = info[key];
  return isString(value) && value.trim() !== '' ? value.trim() : null;
}

async function readOutline(pdf: PDFDocumentProxy, signal?: AbortSignal): Promise<OutlineEntry[]> {
  let tree: OutlineNodes | null;
  try {
    tree = await pdf.getOutline();
  } catch {
    return [];
  }
  const entries: OutlineEntry[] = [];
  const walk = async (nodes: OutlineNodes | null, depth: number): Promise<void> => {
    if (!Array.isArray(nodes) || depth >= MAX_DEPTH) return;
    for (const node of nodes) {
      if (entries.length >= MAX_BOOKMARKS) return;
      signal?.throwIfAborted();
      if (!isObject(node)) continue;
      try {
        const dest =
          isString(node.dest) ? await pdf.getDestination(node.dest) : node.dest;
        const target = destinationTarget(dest);
        if (target && isString(node.title)) {
          const ref = target.ref;
          let page = NaN;
          if (isNumber(ref)) page = ref + 1;
          else if (isObject(ref) && 'num' in ref && 'gen' in ref) {
            const { num, gen } = ref;
            const index =
              isNumber(num) && isNumber(gen)
                ? await pdf.getPageIndex({ num, gen })
                : NaN;
            page = index + 1;
          }
          entries.push({ title: node.title, page, top: target.top, depth });
        }
      } catch {
        // A bookmark that points nowhere is skipped, not fatal.
      }
      await walk(node.items, depth + 1);
    }
  };
  await walk(tree, 0);
  return entries;
}

/** Opens the PDF and reads it page by page. The buffer is handed to pdf.js. */
export async function readPdfBook(
  data: Uint8Array,
  options: { signal?: AbortSignal; onPage?: (done: number, total: number) => void } = {},
): Promise<PdfBook> {
  const { signal, onPage } = options;
  const pdf = await openPdf(data);
  try {
    signal?.throwIfAborted();
    if (pdf.numPages > MAX_PAGES) throw new ToolError(s.tooManyPages(MAX_PAGES));
    let info: PdfInfo | undefined;
    try {
      info = (await pdf.getMetadata()).info;
    } catch {
      // A damaged information dictionary should not cost the text.
    }
    const outline = await readOutline(pdf, signal);
    const pages: PageLines[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      signal?.throwIfAborted();
      onPage?.(number - 1, pdf.numPages);
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      pages.push({ number, lines: layoutLines(toRuns(content.items)) });
      page.cleanup();
    }
    signal?.throwIfAborted();
    return {
      pageCount: pdf.numPages,
      title: infoText(info, code`Title`),
      author: infoText(info, code`Author`),
      language: infoText(info, code`Language`),
      pages,
      outline,
    };
  } finally {
    await pdf.loadingTask.destroy();
  }
}
