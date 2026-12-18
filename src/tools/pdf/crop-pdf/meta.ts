import { defineTool } from '@/lib/tool';

export default defineTool({
  slug: 'crop-pdf',
  category: 'pdf',
  title: 'Crop PDF',
  description:
    'Drag a crop box on a PDF page to trim its margins or cut it to size, or fit the box to the content automatically, without redrawing it.',
  intro:
    'Open a PDF and its page is drawn on the screen. Drag the crop box to move it, pull a corner or edge handle to resize it, and its edges snap to the page; the top, right, bottom and left fields stay in step with what you draw, in millimetres, inches or points. Choose whether the crop applies to every page or only the pages you type.\n\nFit this page to content looks for where the text and pictures are on the page and sets the box around them, keeping the space you ask for. Fit every page to its content does the same on every page of every PDF you add: with Same crop on every page on, each side is trimmed only by what is blank on all pages; turn it off to crop every page to its own content. The page on screen previews the box before you crop. Add up to 20 PDFs and the same settings are applied to each; several files come back together as a zip. Cropping sets the area viewers and printers show: nothing is redrawn, so text stays selectable and sharp. The cut-off parts are hidden, not deleted, so do not use cropping to remove anything private.',
  keywords: [
    'trim margins',
    'remove white space',
    'remove borders',
    'auto crop',
    'cut pdf',
    'crop box',
    'e-reader',
    'shrink margins',
    'crop pdf pages',
  ],
  related: [
    'pdf/add-pdf-margins',
    'pdf/resize-pdf-pages',
    'pdf/rotate-pdf',
    'pdf/pdf-to-images',
    'pdf/split-pdf',
    'pdf/redact-pdf',
  ],
  flags: { heavy: true },
  howItWorks: [
    'Each PDF is opened in your browser; nothing is uploaded. The current page is drawn with the site’s own copy of pdf.js.',
    'Drag the crop box or type the four sides in the inspector. Edges snap to the page, and the arrow keys nudge the box. Pages stored turned are shown turned, so the sides are read as you see them.',
    'Fit this page to content draws the page at about 1000 pixels on its longer side and finds the smallest rectangle holding everything that is not white, then keeps the space you asked for around it.',
    'Fit every page to its content examines every page the same way. With Same crop on every page on, each side is trimmed only by what is blank on every page; off, each page uses its own bounds. The box for the page on screen updates to show the result.',
    'The crop is written as the crop box of each chosen page. The rest of the file is kept as it was, and text stays selectable. Several PDFs are cropped one after another and come back together as a zip.',
  ],
  faq: [
    {
      q: 'Can I drag a box to choose the crop?',
      a: 'Yes. Drag the box or its edges across the page, or type exact distances in the inspector. Edges snap to the page edges and centre, and Fit this page to content finds the edges for you. Choose All pages or type a page range such as 1-3, 5 to apply the same crop to several pages.',
    },
    {
      q: 'Is the cropped-off part deleted?',
      a: 'No. Like cropping in most PDF software, it is hidden but stays in the file, and some programs can show it again. To get rid of something sensitive, use a redaction tool instead.',
    },
    {
      q: 'Why are some pages cropped less than I expected?',
      a: 'With Same crop on every page on, each side is trimmed only by what is blank on all pages, so one wide page holds the others back. Switch it off to crop every page to its own content. Grey scanner backgrounds count as content until you raise the blank tolerance.',
    },
    {
      q: 'How precise is the automatic crop?',
      a: 'Pages are examined at about 1000 pixels on their longer side, so an edge can be off by a fraction of a millimetre on A4. The space you keep around the content (3 mm by default) absorbs that.',
    },
    {
      q: 'Can I crop several PDFs at once?',
      a: 'Yes, add up to 20 PDFs. They are listed at the top; click any one to show it on the page. The crop you set, or Fit every page to its content, is applied to every file. When more than one file is cropped, they come back together as a zip.',
    },
    {
      q: 'Are there limits?',
      a: 'Each PDF can be up to 500 MB, with up to 20 files at once. Password-protected PDFs are refused with a message. Printer trim and bleed boxes are removed from cropped pages, since they no longer match.',
    },
  ],
  accepts: {
    kinds: ['application/pdf'],
    action: 'Crop',
    intent: 'edit',
    relevance: 45,
    demoteWhen: ['encrypted'],
  },
  produces: { kinds: ['application/pdf'] },
  limits: { maxInputBytes: 500 * 1024 * 1024, warnBytes: 100 * 1024 * 1024, maxFiles: 20 },
});
