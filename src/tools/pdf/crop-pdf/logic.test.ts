import { PDFDocument, degrees } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  commonTrims,
  contentBounds,
  cropPages,
  cropPdf,
  paddingPoints,
  pageTrims,
  planBatch,
  planCrop,
  planRectCrop,
  pointsFromUnit,
  rectFromSides,
  scanScale,
  sidesFromRect,
  sidesInPoints,
  trimsForPages,
  trimsForScans,
  trimsFromBounds,
  unitFromPoints,
} from './logic';
import type { Options } from './options';

const options = (overrides: Partial<Options> = {}): Options => ({
  unit: 'mm',
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  scope: 'all',
  pages: '1',
  padding: 3,
  same: true,
  tolerance: 16,
  ...overrides,
});

const zero = { top: 0, right: 0, bottom: 0, left: 0 };
const sides = { top: 10, right: 20, bottom: 30, left: 40 };

/** A white RGBA image with the given pixels set to a colour. */
function image(width: number, height: number, ink: [number, number, number[]][] = []) {
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [x, y, rgb] of ink) pixels.set([...rgb, 255], (y * width + x) * 4);
  return pixels;
}

const geometry = (rotation = 0, x = 0, y = 0) => {
  const box = { x, y, width: 200, height: 100 };
  return { media: box, visible: box, rotation };
};

async function makePdf(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 100]);
  pdf.addPage([200, 100]).setRotation(degrees(90));
  pdf.setTitle('Ελληνικά');
  return pdf.save();
}

describe('unit conversion', () => {
  it('converts the typed sides to points', () => {
    expect(sidesInPoints(options({ unit: 'pt', ...sides }))).toEqual(sides);
    expect(sidesInPoints(options({ unit: 'in', top: 1, right: 0, bottom: 0, left: 0 }))).toEqual({
      ...zero,
      top: 72,
    });
    expect(sidesInPoints(options({ unit: 'mm', top: 25.4, right: 0, bottom: 0, left: 0 })).top).toBeCloseTo(
      72,
      10,
    );
  });

  it('refuses negatives and non-numbers', () => {
    expect(() => sidesInPoints(options({ top: -2 }))).toThrow('Top cannot be negative.');
    expect(() => sidesInPoints(options({ right: Number.NaN }))).toThrow(
      'Right must be a number.',
    );
    expect(() => paddingPoints(options({ padding: -1 }))).toThrow(
      'Space to keep around the content cannot be negative.',
    );
    expect(paddingPoints(options({ unit: 'mm', padding: 25.4 }))).toBeCloseTo(72, 10);
  });

  it('round-trips a value between points and the shown unit', () => {
    expect(pointsFromUnit(10, 'mm')).toBeCloseTo(28.346456, 5);
    expect(unitFromPoints(72, 'in')).toBe(1);
    expect(unitFromPoints(72, 'pt')).toBe(72);
    expect(unitFromPoints(10, 'mm')).toBe(3.53);
  });
});

describe('sides and rects on the shown page', () => {
  const shown = { width: 200, height: 100 };

  it('reads the sides a drawn rectangle leaves out', () => {
    const rect = { x: 20, y: 10, width: 140, height: 60 };
    expect(sidesFromRect(rect, shown)).toEqual({ top: 30, right: 40, bottom: 10, left: 20 });
  });

  it('rebuilds the drawn rectangle from its sides', () => {
    expect(rectFromSides({ top: 30, right: 40, bottom: 10, left: 20 }, shown)).toEqual({
      x: 20,
      y: 10,
      width: 140,
      height: 60,
    });
    for (const rect of [
      { x: 0, y: 0, width: 200, height: 100 },
      { x: 37.5, y: 12.25, width: 91.5, height: 41.75 },
    ]) {
      expect(rectFromSides(sidesFromRect(rect, shown), shown)).toEqual(rect);
    }
  });

  it('never reports a negative side for a rectangle on the page edge', () => {
    expect(
      sidesFromRect({ x: 0, y: 0, width: 200, height: 100 }, shown),
    ).toEqual({ ...zero });
  });
});

describe('geometry to PDF box', () => {
  it('keeps the drawn rectangle on an upright page, inside an offset crop box', () => {
    expect(
      planRectCrop(geometry(0, 10, 20), { x: 20, y: 10, width: 140, height: 60 }, 1),
    ).toEqual({ x: 30, y: 30, width: 140, height: 60 });
  });

  it('maps the drawn rectangle back through each quarter turn', () => {
    // Turned 90: the shown page is 100 × 200; its top is the page's own left edge.
    expect(
      planRectCrop(geometry(90), { x: 5, y: 15, width: 70, height: 150 }, 1),
    ).toEqual({ x: 35, y: 5, width: 150, height: 70 });
    expect(
      planRectCrop(geometry(180), { x: 5, y: 15, width: 70, height: 50 }, 1),
    ).toEqual({ x: 125, y: 35, width: 70, height: 50 });
    expect(
      planRectCrop(geometry(270), { x: 5, y: 15, width: 70, height: 150 }, 1),
    ).toEqual({ x: 15, y: 25, width: 150, height: 70 });
  });

  it('reads sides as seen on a turned page', () => {
    expect(planCrop(geometry(90), { ...zero, top: 50 }, 1)).toEqual({
      x: 50,
      y: 0,
      width: 150,
      height: 100,
    });
    expect(planCrop(geometry(270), { ...zero, top: 50 }, 1)).toEqual({
      x: 0,
      y: 0,
      width: 150,
      height: 100,
    });
  });

  it('refuses a crop that leaves nothing or almost nothing, naming the page', () => {
    expect(() => planCrop(geometry(), { ...zero, top: 60, bottom: 40 }, 7)).toThrow(
      'Cropping page 7 by that much would leave nothing.',
    );
    expect(() => planCrop(geometry(), { ...zero, left: 199 }, 2)).toThrow(
      'Cropping page 2 by that much would leave nothing.',
    );
  });
});

describe('scanScale and contentBounds', () => {
  it('makes the longer side 1000 pixels', () => {
    expect(scanScale({ width: 500, height: 250 })).toBe(2);
    expect(scanScale({ width: 612, height: 792 }) * 792).toBeCloseTo(1000, 10);
  });

  it('finds the rectangle around every non-blank pixel', () => {
    const pixels = image(10, 8, [
      [2, 3, [0, 0, 0]],
      [7, 5, [200, 30, 30]],
    ]);
    expect(contentBounds(pixels, 10, 8, 16)).toEqual({ left: 2, top: 3, right: 8, bottom: 6 });
  });

  it('includes the first and last row and column', () => {
    const pixels = image(4, 3, [
      [0, 0, [0, 0, 0]],
      [3, 2, [0, 0, 0]],
    ]);
    expect(contentBounds(pixels, 4, 3, 0)).toEqual({ left: 0, top: 0, right: 4, bottom: 3 });
  });

  it('treats near-white as blank within the tolerance', () => {
    const pixels = image(5, 5, [
      [1, 1, [250, 250, 250]],
      [3, 3, [0, 0, 0]],
    ]);
    expect(contentBounds(pixels, 5, 5, 16)).toEqual({ left: 3, top: 3, right: 4, bottom: 4 });
    expect(contentBounds(pixels, 5, 5, 0)).toEqual({ left: 1, top: 1, right: 4, bottom: 4 });
  });

  it('notices a single coloured channel', () => {
    expect(contentBounds(image(3, 3, [[1, 1, [255, 255, 0]]]), 3, 3, 16)).toEqual({
      left: 1,
      top: 1,
      right: 2,
      bottom: 2,
    });
  });

  it('returns null for a blank page, and refuses a short buffer', () => {
    expect(contentBounds(image(20, 20), 20, 20, 16)).toBeNull();
    expect(() => contentBounds(new Uint8ClampedArray(3), 1, 1, 0)).toThrow(RangeError);
  });
});

describe('trimsFromBounds', () => {
  const pixels = { width: 100, height: 50 };
  const shown = { width: 200, height: 100 };

  it('converts pixel margins to points, less the padding', () => {
    const bounds = { left: 10, top: 5, right: 90, bottom: 40 };
    expect(trimsFromBounds(bounds, pixels, shown, 0)).toEqual({
      left: 20,
      right: 20,
      top: 10,
      bottom: 20,
    });
    expect(trimsFromBounds(bounds, pixels, shown, 15)).toEqual({
      left: 5,
      right: 5,
      top: 0,
      bottom: 5,
    });
  });

  it('never trims a blank page or a negative amount', () => {
    expect(trimsFromBounds(null, pixels, shown, 0)).toEqual(zero);
    expect(trimsFromBounds({ left: 0, top: 0, right: 100, bottom: 50 }, pixels, shown, 3)).toEqual(
      zero,
    );
  });
});

describe('trimsForScans', () => {
  it('turns each scanned page into trims, leaving blank pages null', () => {
    const pixels = { width: 100, height: 50 };
    const shown = { width: 200, height: 100 };
    expect(
      trimsForScans(
        [
          { bounds: { left: 10, top: 5, right: 90, bottom: 40 }, pixels, shown },
          { bounds: null, pixels, shown },
        ],
        15,
      ),
    ).toEqual([{ left: 5, right: 5, top: 0, bottom: 5 }, null]);
  });
});

describe('commonTrims', () => {
  it('keeps on each side only what is blank on every page, ignoring blank pages', () => {
    expect(
      commonTrims([
        { top: 10, right: 5, bottom: 30, left: 8 },
        null,
        { top: 4, right: 9, bottom: 40, left: 8 },
      ]),
    ).toEqual({ top: 4, right: 5, bottom: 30, left: 8 });
    expect(commonTrims([null, null])).toBeNull();
    expect(commonTrims([])).toBeNull();
  });
});

describe('pageTrims', () => {
  const found = [sides, null, { top: 1, right: 2, bottom: 3, left: 4 }];

  it('crops each page to its own content when same is off', () => {
    expect(trimsForPages(found, false)).toEqual([sides, zero, { top: 1, right: 2, bottom: 3, left: 4 }]);
    expect(pageTrims(found, false, 3)).toEqual([
      sides,
      zero,
      { top: 1, right: 2, bottom: 3, left: 4 },
    ]);
  });

  it('uses the common crop on every page when same is on', () => {
    const common = { top: 1, right: 2, bottom: 3, left: 4 };
    expect(trimsForPages(found, true)).toEqual([common, common, common]);
    expect(trimsForPages([null, sides], true)).toEqual([sides, sides]);
    expect(pageTrims(found, true, 3)).toEqual([common, common, common]);
  });

  it('refuses an all-blank document or a count mismatch', () => {
    expect(() => pageTrims([null, null], true, 2)).toThrow(
      'No content was found on any page, so there is nothing to crop to.',
    );
    expect(() => pageTrims([sides], false, 2)).toThrow(
      'The detected content does not match the pages of this PDF.',
    );
    expect(() => pageTrims([sides, null], true, 1)).toThrow('does not match');
  });
});

describe('cropPages', () => {
  it('selects every page or the pages typed, once each in page order', () => {
    expect(cropPages('all', '', 3)).toEqual([1, 2, 3]);
    expect(cropPages('selected', '1, 3', 3)).toEqual([1, 3]);
    expect(cropPages('selected', '3, 1, 3', 3)).toEqual([1, 3]);
    expect(cropPages('selected', 'last', 4)).toEqual([4]);
  });

  it('refuses an empty selection and pages past the end', () => {
    expect(() => cropPages('selected', '  ', 2)).toThrow('Enter the pages to crop.');
    expect(() => cropPages('selected', '4', 2)).toThrow();
  });
});

describe('planBatch', () => {
  it('plans one unique output per file and zips when more than one', () => {
    expect(planBatch(['Plan.pdf', 'Notes.PDF'])).toEqual({
      names: ['Plan-cropped.pdf', 'Notes-cropped.pdf'],
      zipped: true,
      zipName: 'cropped-pdfs.zip',
    });
    expect(planBatch(['Plan.pdf'])).toEqual({
      names: ['Plan-cropped.pdf'],
      zipped: false,
      zipName: 'cropped-pdfs.zip',
    });
  });

  it('keeps duplicate input names apart in the zip and handles an empty list', () => {
    expect(planBatch(['a.pdf', 'a.pdf']).names).toEqual(['a-cropped.pdf', 'a-cropped (2).pdf']);
    expect(planBatch([])).toEqual({ names: [], zipped: false, zipName: 'cropped-pdfs.zip' });
    const twenty = Array.from({ length: 20 }, (_unused, index) => `file-${index + 1}.pdf`);
    expect(planBatch(twenty).names).toHaveLength(20);
    expect(planBatch(twenty).zipped).toBe(true);
  });
});

describe('cropPdf', () => {
  it('sets the crop box on the chosen page and leaves the rest alone', async () => {
    const output = await cropPdf(await makePdf(), 'Plan.pdf', {
      kind: 'manual',
      sides,
      scope: 'selected',
      pages: '1',
    });
    expect(output.name).toBe('Plan-cropped.pdf');
    expect(output).toMatchObject({ pages: 2, cropped: 1 });
    const document = await PDFDocument.load(output.data);
    expect(document.getTitle()).toBe('Ελληνικά');
    const first = document.getPage(0);
    expect(first.getCropBox()).toEqual({ x: 40, y: 30, width: 140, height: 60 });
    expect(first.getMediaBox()).toEqual({ x: 0, y: 0, width: 200, height: 100 });
    const second = document.getPage(1);
    expect(second.getCropBox()).toEqual({ x: 0, y: 0, width: 200, height: 100 });
    expect(second.getRotation().angle).toBe(90);
  });

  it('reads the sides as seen on a turned page and keeps its rotation', async () => {
    const output = await cropPdf(await makePdf(), 'a.pdf', {
      kind: 'manual',
      sides,
      scope: 'all',
      pages: '',
    });
    const document = await PDFDocument.load(output.data);
    const turned = document.getPage(1);
    expect(turned.getRotation().angle).toBe(90);
    expect(turned.getCropBox()).toEqual({ x: 10, y: 40, width: 160, height: 40 });
    expect(output.cropped).toBe(2);
  });

  it('writes the box that the drawn rectangle describes', async () => {
    const drawn = { x: 20, y: 10, width: 140, height: 60 };
    const shown = { width: 200, height: 100 };
    const output = await cropPdf(await makePdf(), 'a.pdf', {
      kind: 'manual',
      sides: sidesFromRect(drawn, shown),
      scope: 'selected',
      pages: '1',
    });
    const document = await PDFDocument.load(output.data);
    expect(document.getPage(0).getCropBox()).toEqual(drawn);
  });

  it('crops each page to its own content when same is off', async () => {
    const output = await cropPdf(await makePdf(), 'a.pdf', {
      kind: 'auto',
      same: false,
      found: [sides, null],
    });
    expect(output.cropped).toBe(1);
    const document = await PDFDocument.load(output.data);
    expect(document.getPage(0).getCropBox()).toEqual({ x: 40, y: 30, width: 140, height: 60 });
    expect(document.getPage(1).getCropBox()).toEqual({ x: 0, y: 0, width: 200, height: 100 });
  });

  it('uses the common crop on every page when same is on', async () => {
    const output = await cropPdf(await makePdf(), 'a.pdf', {
      kind: 'auto',
      same: true,
      found: [sides, { top: 5, right: 15, bottom: 25, left: 35 }],
    });
    expect(output.cropped).toBe(2);
    const document = await PDFDocument.load(output.data);
    expect(document.getPage(0).getCropBox()).toEqual({ x: 35, y: 25, width: 150, height: 70 });
    // Turned 90: the common screen sides map to the page's own edges.
    expect(document.getPage(1).getCropBox()).toEqual({ x: 5, y: 35, width: 170, height: 50 });
  });

  it('refuses nothing to crop, no pages, a page the document lacks or blank content', async () => {
    const data = await makePdf();
    await expect(
      cropPdf(data, 'a.pdf', { kind: 'manual', sides: zero, scope: 'all', pages: '' }),
    ).rejects.toThrow('Drag the crop box or enter an amount to trim from at least one side.');
    await expect(
      cropPdf(data, 'a.pdf', { kind: 'manual', sides, scope: 'selected', pages: ' ' }),
    ).rejects.toThrow('Enter the pages to crop.');
    await expect(
      cropPdf(data, 'a.pdf', { kind: 'manual', sides, scope: 'selected', pages: '3' }),
    ).rejects.toThrow(/past the end/);
    await expect(
      cropPdf(data, 'a.pdf', {
        kind: 'manual',
        sides: { ...sides, top: -1 },
        scope: 'all',
        pages: '',
      }),
    ).rejects.toThrow('Top cannot be negative.');
    await expect(
      cropPdf(data, 'a.pdf', { kind: 'auto', same: false, found: [null, null] }),
    ).rejects.toThrow('No content was found on any page');
    await expect(
      cropPdf(data, 'a.pdf', { kind: 'auto', same: false, found: [sides] }),
    ).rejects.toThrow('does not match the pages');
  });

  it('stops when cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      cropPdf(
        await makePdf(),
        'a.pdf',
        { kind: 'manual', sides, scope: 'all', pages: '' },
        { signal: controller.signal },
      ),
    ).rejects.toThrow();
  });

  it('refuses a file that is not a PDF', async () => {
    await expect(
      cropPdf(new Uint8Array(0), 'x.pdf', {
        kind: 'manual',
        sides,
        scope: 'all',
        pages: '',
      }),
    ).rejects.toThrow('That file could not be read as a PDF.');
  });
});
