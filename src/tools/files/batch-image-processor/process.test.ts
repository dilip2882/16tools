import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToolError } from '@/lib/errors';
import type { PipelineOptions } from './logic';
import { processImage } from './process';

// Chrome on Android opens an 8160 × 6120 photo at 5100 × 3825 and says nothing (android-chrome-01).
const decoded = { width: 5100, height: 3825 };

/** A JPEG SOF0 header declaring 8160 × 6120, enough for the engine to read the picture's real size. */
function jpegHeader(width: number, height: number): Uint8Array<ArrayBuffer> {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
  ]);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const keepSize: PipelineOptions = {
  resize: 'none',
  width: 0,
  height: 0,
  longest: 0,
  percent: 100,
  upscale: false,
  format: 'jpeg',
  quality: 82,
};

describe('processImage', () => {
  it('refuses to save a photo this device opened smaller as if it were the original', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ ...decoded, close: () => undefined })),
    );
    const file = new File([jpegHeader(8160, 6120)], 'big.jpg', { type: 'image/jpeg' });
    const result = processImage(file, keepSize);
    await expect(result).rejects.toBeInstanceOf(ToolError);
    await expect(result).rejects.toThrow(/8,160 × 6,120 pixel picture only at 5,100 × 3,825/);
  });
});
