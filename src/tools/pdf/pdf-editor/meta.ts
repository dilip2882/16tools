import { defineTool } from '@/lib/tool';

export default defineTool({
  slug: 'pdf-editor',
  category: 'pdf',
  title: 'PDF Studio: Edit, Organize & Annotate PDFs',
  description:
    'A browser-only PDF studio: annotate with text, highlights, underlines, shapes and drawings, rotate, crop, reorder, insert or merge pages, add headers, watermarks and metadata, then export a copy without uploading.',
  intro:
    'Open a PDF in one workbench and do the everyday page jobs without switching tools. In Edit mode, type text anywhere on a page, highlight, underline or strike through lines, draw with a pen, add rectangles, ellipses, lines, arrows and whiteout boxes, and edit or restyle anything you placed. The toolbar, menus and keyboard shortcuts cover undo and redo, zoom, page navigation and the active tool; a thumbnail column and an inspector keep page size, rotation and crop controls beside the page.\n\nSwitch to Organize mode to see the whole document as a thumbnail grid. Drag pages to reorder them, select several at once, rotate, duplicate, delete or insert blank pages, then return to editing or export the result. The Document section adds headers, footers and page numbers, a text watermark, or writes the title, author and date properties straight into the file. Every operation runs in your browser with pdf-lib and pdf.js: nothing is uploaded, and the original file is never changed.',
  keywords: [
    'pdf editor',
    'annotate pdf',
    'write on pdf',
    'type on pdf',
    'add text to pdf',
    'highlight pdf',
    'draw on pdf',
    'mark up pdf',
    'pdf markup',
    'whiteout pdf',
    'add shapes to pdf',
    'add arrow to pdf',
    'fill pdf without fields',
    'pdf annotator',
    'correct pdf',
  ],
  related: [
    'pdf/redact-pdf',
    'pdf/sign-pdf',
    'pdf/compare-pdfs',
    'pdf/fill-pdf-form',
    'pdf/watermark-pdf',
    'pdf/add-image-to-pdf',
    'pdf/pdf-page-organizer',
    'pdf/rasterize-pdf',
  ],
  flags: { heavy: true, needsWorker: true },
  howItWorks: [
    'Pages are drawn by the site’s bundled pdf.js so you can scroll through the document and see each edit where it sits. The file is read from your device; nothing is sent anywhere.',
    'Annotate in Edit mode: text, highlights, underlines, strikethroughs, freehand drawings, shapes, arrows and whiteout boxes are stored as fractions of their page, so they line up at every zoom and survive rotation.',
    'Page commands rotate, crop, insert, duplicate, delete, move and merge pages through the same lossless page engine used by the page organizer. Organize mode is a thumbnail grid for dragging pages into a new order.',
    'Header, footer, page-number and watermark dialogs reuse the site’s overlay engine; the properties dialog reads and writes standard PDF metadata. Export writes each change in a background worker: text with Helvetica, Times or Courier, shapes as vector paths, and untouched pages kept as they were.',
  ],
  faq: [
    {
      q: 'Can I change the text that is already in the PDF?',
      a: 'Not directly. A PDF stores its text as positioned glyphs rather than as editable paragraphs, so this studio does not rewrite it. To correct something, cover it with a whiteout box and type the new text on top, or add a free text box anywhere on the page. You can edit the words of text boxes you add later from the inspector or by double-clicking them.',
    },
    {
      q: 'Can I reorder pages and add pages from another PDF?',
      a: 'Yes. Use Organize mode to drag pages into a new order, select several pages, duplicate or delete them, and insert a blank page. File → Add pages from PDF appends every page of another PDF to the end of the current document, in either mode.',
    },
    {
      q: 'Can I add page numbers, a watermark or change the title and author?',
      a: 'Yes. The Document section in the inspector opens small dialogs for headers, footers and page numbers (with {page} and {pages} placeholders), a text watermark, and the standard PDF title, author, subject, keywords and date properties. Each dialog rewrites the working copy in your browser.',
    },
    {
      q: 'Can I crop a page?',
      a: 'Yes. Type the inset for each edge in millimetres in the Page section and apply it to the current page or to every page. Cropping sets each page’s visible crop box; what lies outside it stays in the file, hidden, as with most PDF trim tools.',
    },
    {
      q: 'Does whiteout remove what it covers?',
      a: 'No. A whiteout box is a cover: the text under it is still inside the file and can be copied, searched or uncovered by anyone who removes the box. To take information out of a document for good, use the Redact PDF tool, which rebuilds the page without it.',
    },
    {
      q: 'Does my document get uploaded?',
      a: 'No. The PDF and the edited copy stay in this browser tab. The file is read from your device and written back to it; nothing is sent to a server.',
    },
    {
      q: 'Which fonts and characters can I type?',
      a: 'Helvetica, Times and Courier, regular or bold, from 8 to 72 points. They cover Western European text and common punctuation, and are written as real, selectable text. Anything else (other scripts, symbols such as ✓, emoji) is placed as a small picture drawn with a font on your device, and the tool says so when you save.',
    },
    {
      q: 'Can it edit a password-protected PDF?',
      a: 'It opens one with its password, but a protected file cannot be written into. The edited copy is then saved as page pictures at 200 DPI with your edits on top and without the password, so its original text can no longer be selected. To keep the text, remove the protection first with the Unlock PDF tool.',
    },
    {
      q: 'What are the limits?',
      a: 'PDFs up to 200 MB, up to 2,000 edits in one document and 5,000 characters in one text box. Saving a copy rewrites the file, so a certificate-based digital signature already in it no longer verifies in the copy; the tool tells you when that applies. The original file is never changed.',
    },
  ],
  accepts: {
    kinds: ['application/pdf'],
    maxFiles: 1,
    action: 'Edit',
    intent: 'edit',
    relevance: 78,
  },
  produces: { kinds: ['application/pdf'] },
  limits: { maxInputBytes: 200 * 1024 * 1024, warnBytes: 50 * 1024 * 1024 },
});
