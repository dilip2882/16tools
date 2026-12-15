import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetCanvasTrust } from '@/lib/files';
import { s } from '@/strings/files';
import { canvasCodec } from './codec';

// What the canvas check does where fingerprinting protection replaces canvas pixels with noise
// (Firefox's resistFingerprinting, Tor Browser): firefox-desktop-x2.
class AlteredOffscreenCanvas {
  width: number;
  height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  getContext(kind: string) {
    if (kind !== '2d') return null;
    return {
      createImageData: (width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
        width,
        height,
      }),
      putImageData: () => undefined,
      getImageData: (_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4).fill(255),
        width,
        height,
      }),
    };
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetCanvasTrust();
});

describe('canvasCodec', () => {
  it('refuses to read or write pixels the browser is altering, so the image is kept as it was', async () => {
    vi.stubGlobal('OffscreenCanvas', AlteredOffscreenCanvas);
    await expect(canvasCodec.decodeJpeg(new Uint8Array([0xff, 0xd8, 0xff]))).rejects.toThrow(
      s.canvasAltered,
    );
    await expect(
      canvasCodec.encodeJpeg({ width: 1, height: 1, data: new Uint8ClampedArray(4) }, 0.8),
    ).rejects.toThrow(s.canvasAltered);
  });
});
