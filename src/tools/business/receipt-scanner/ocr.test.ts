// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { readReceipt } from './ocr';

/*
 * The photo is drawn on a canvas before it is read. A phone (Safari above all) counts
 * a canvas's pixels against a small budget until it is collected, so twenty photos in
 * a row can exhaust it: each canvas must be freed as soon as its picture is encoded.
 */

const canvases: HTMLCanvasElement[] = [];
let failEncode = false;

const deps = {
  decodeBitmap: vi.fn(async () => ({ width: 4000, height: 3000, close: vi.fn() })),
  renderScaled: (_source: CanvasImageSource, width: number, height: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvases.push(canvas);
    return canvas;
  },
  canvasToBlob: vi.fn(async () => {
    if (failEncode) throw new Error('encode failed');
    return new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
  }),
  createOcrWorker: vi.fn(async () => ({
    recognize: vi.fn(async () => ({ data: { text: 'TOTAL 1.00', confidence: 90 } })),
    terminate: vi.fn(async () => ({ jobId: '' })),
  })),
};

beforeEach(() => {
  canvases.length = 0;
  failEncode = false;
});

const photo = () => new File([new Uint8Array([0])], 'r.jpg', { type: 'image/jpeg' });

it('frees the canvas the photo was drawn on once it is encoded', async () => {
  const result = await readReceipt(photo(), new AbortController().signal, () => undefined, deps);
  expect(result.text).toBe('TOTAL 1.00');
  expect(canvases).toHaveLength(1);
  // releaseCanvas (src/lib/files-canvas.ts) frees a canvas by shrinking it to 0 × 0.
  expect(canvases[0]?.width).toBe(0);
  expect(canvases[0]?.height).toBe(0);
});

it('frees the canvas when encoding fails too', async () => {
  failEncode = true;
  await expect(
    readReceipt(photo(), new AbortController().signal, () => undefined, deps),
  ).rejects.toThrow();
  // releaseCanvas (src/lib/files-canvas.ts) frees a canvas by shrinking it to 0 × 0.
  expect(canvases[0]?.width).toBe(0);
  expect(canvases[0]?.height).toBe(0);
});
