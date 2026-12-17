import { defineTool } from '@/lib/tool';

export default defineTool({
  slug: 'crop-pdf',
  category: 'pdf',
  title: 'Crop PDF',
  description:
    'Drag a crop box on a PDF page to trim its margins or cut it to size, or fit the box to the content automatically, without redrawing it.',
  intro:
    'Open a PDF and its page is drawn on the screen. Drag the crop box to move it, pull a corner or edge handle to resize it, and its edges snap to the page; the top, right, bottom and left fields stay in step with what you draw, in millimetres, inches or points. Choose whether the crop applies to every page or only the pages you type.\n\nFit to content looks for where the text and pictures are on the page and sets the box around them, keeping the space you ask for. Cropping sets the area viewers and printers show: nothing is redrawn, so text stays selectable and sharp. The cut-off parts are hidden, not deleted, so do not use cropping to remove anything private.',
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
    'Fit to content draws the page at about 1000 pixels on its longer side and finds the smallest rectangle holding everything that is not white, then keeps the space you asked for around it.',
    'The crop is written as the crop box of each chosen page. The rest of the file is kept as it was, and text stays selectable.',
  ],
  faq: [
    {
      q: 'Can I drag a box to choose the crop?',
      a: 'Yes. Drag the box or its edges across the page, or type exact distances in the inspector. Edges snap to the page edges and centre, and Fit to content finds the edges for you. Choose All pages or type a page range such as 1-3, 5 to apply the same crop to several pages.',
    },
    {
      q: 'Is the cropped-off part deleted?',
      a: 'No. Like cropping in most PDF software, it is hidden but stays in the file, and some programs can show it again. To get rid of something sensitive, use a redaction tool instead.',
    },
    {
      q: 'Why are some pages cropped less than I expected?',
      a: 'The same four distances are applied to every page you chose, measured as you see each page. If pages have different sizes or turns, the crop box is mapped to each page’s own edges. Fit to content looks at the page on screen, so run it on each page you want to fit separately.',
    },
    {
      q: 'How precise is the automatic crop?',
      a: 'Pages are examined at about 1000 pixels on their longer side, so an edge can be off by a fraction of a millimetre on A4. The space you keep around the content (3 mm by default) absorbs that.',
    },
    {
      q: 'Are there limits?',
      a: 'Each PDF can be up to 500 MB, one file at a time. Password-protected PDFs are refused with a message. Printer trim and bleed boxes are removed from cropped pages, since they no longer match.',
    },
  ],
  accepts: {
    kinds: ['application/pdf'],
    maxFiles: 1,
    action: 'Crop',
    intent: 'edit',
    relevance: 45,
    demoteWhen: ['encrypted'],
  },
  produces: { kinds: ['application/pdf'] },
  limits: { maxInputBytes: 500 * 1024 * 1024, warnBytes: 100 * 1024 * 1024 },
});
