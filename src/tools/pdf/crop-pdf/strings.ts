import { pluralize } from '@/lib/format';
import { defineStrings } from '@/lib/strings';

/** Every word this tool shows. Use them as s.<key>; lint rejects text written anywhere else. */
export const s = defineStrings('pdf/crop-pdf', {
  dropTitle: 'Drop PDFs to crop',
  dropHint: 'or choose files. They are opened in this tab and never uploaded.',
  opening: 'Opening the PDF…',
  lockedPdf: 'This PDF is password protected. Remove its password first.',
  changePdf: 'Change PDF',
  changePdfs: 'Change PDFs',
  addPdfs: 'Add more PDFs',
  filesLabel: 'PDFs to crop',
  fileCount: (count: number) => `${pluralize(count, 'PDF')}`,

  cropTitle: 'Crop box',
  unit: 'Units',
  mm: 'mm',
  inches: 'in',
  points: 'pt',
  top: 'Top',
  right: 'Right',
  bottom: 'Bottom',
  left: 'Left',
  dragHint:
    'Drag the box to move it, or drag a handle to resize it. Its edges snap to the page, and the arrow keys nudge it.',
  cropBoxAria: (width: number, height: number, unit: string) =>
    `Crop box: ${width} by ${height} ${unit}`,

  pagesTitle: 'Pages to crop',
  applyTo: 'Apply to',
  allPages: 'All pages',
  selectedPages: 'Selected pages',
  pages: 'Page range',
  pagesPlaceholder: '1, 3-5, last',
  pagesHelp: 'For example: 1, 3-5, odd, last.',
  enterPages: 'Enter the pages to crop.',

  contentTitle: 'Fit to content',
  padding: 'Space to keep around the content',
  same: 'Same crop on every page',
  sameHelp: 'Trims every page by the same amounts: only what is blank on all of them.',
  tolerance: 'Treat as blank up to',
  toleranceHelp:
    'How far from pure white a pixel can be and still count as blank. Raise it for grey scans.',
  fitToContent: 'Fit this page to content',
  fitEveryPage: 'Fit every page to its content',
  detecting: 'Looking for content…',
  noContentOnPage: 'No content was found on this page. It may be blank.',
  contentFits: 'The content already reaches the page edges, so there is nothing to trim.',
  fitted: 'Crop box set around the content on this page.',
  fittedSame: 'Every page is trimmed by the same amounts: only what is blank on all pages.',
  fittedOwn: 'Every page is fitted to its own content.',
  autoStale: 'Content settings changed. Fit every page again to update the box.',
  allBlank: 'No content was found on any page, so there is nothing to crop to.',
  allBlankDetail: 'Drag the crop box or enter the amounts to trim by hand instead.',
  wrongCount: 'The detected content does not match the pages of this PDF.',
  scanning: (page: number, total: number) => `Finding content on page ${page} of ${total}`,

  action: 'Crop',
  withShortcut: (label: string, keys: string) => `${label} (${keys})`,
  reading: 'Reading the PDF…',
  cropping: 'Cropping pages…',
  done: (pages: number) => `Cropped ${pluralize(pages, 'page')}`,
  doneFiles: (files: number, pages: number) =>
    pages > 0
      ? `Cropped ${pluralize(files, 'PDF')} (${pluralize(pages, 'page')})`
      : `Cropped ${pluralize(files, 'PDF')}`,
  doneDetail: 'Pages left out are unchanged. Text stays selectable and sharp.',
  cropFailed: 'The PDF could not be cropped.',

  nothingToCrop: 'Drag the crop box or enter an amount to trim from at least one side.',
  leavesNothing: (page: number) => `Cropping page ${page} by that much would leave nothing.`,
  leavesNothingDetail: 'Use smaller amounts.',
  noCanvas: 'This browser could not create a drawing surface to look for content.',
  suffix: 'cropped',
  zipName: 'cropped-pdfs.zip',
});
