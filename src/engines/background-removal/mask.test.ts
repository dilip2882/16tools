import { describe, expect, it } from 'vitest';
import {
  applyMaskAlpha,
  compositeOnBackground,
  logitsToMask,
  normalizeImageNet,
  resizeMask,
  sigmoid,
} from './mask';

describe('sigmoid and logitsToMask', () => {
  it('computes a stable sigmoid at both extremes', () => {
    expect(sigmoid(0)).toBe(0.5);
    expect(sigmoid(1000)).toBe(1);
    expect(sigmoid(-1000)).toBe(0);
    expect(sigmoid(2)).toBeCloseTo(0.880797, 5);
  });

  it('turns logits into an 8-bit mask and refuses a short buffer', () => {
    expect(Array.from(logitsToMask(new Float32Array([0, 100, -100, 0]), 2, 2))).toEqual([
      128, 255, 0, 128,
    ]);
    expect(() => logitsToMask(new Float32Array([0]), 2, 2)).toThrow(RangeError);
  });
});

describe('resizeMask', () => {
  it('returns a copy at the same size', () => {
    const mask = new Uint8Array([0, 64, 128, 255]);
    const copy = resizeMask(mask, 2, 2, 2, 2);
    expect(Array.from(copy)).toEqual([0, 64, 128, 255]);
    expect(copy).not.toBe(mask);
  });

  it('bilinearly upscales a 2 × 2 mask to 4 × 4', () => {
    const mask = new Uint8Array([0, 64, 128, 255]);
    const scaled = resizeMask(mask, 2, 2, 4, 4);
    expect(Array.from(scaled)).toEqual([
      0, 16, 48, 64, 32, 52, 92, 112, 96, 124, 179, 207, 128, 160, 223, 255,
    ]);
  });

  it('refuses mismatched masks and empty sizes', () => {
    expect(() => resizeMask(new Uint8Array(3), 2, 2, 4, 4)).toThrow(RangeError);
    expect(() => resizeMask(new Uint8Array(4), 2, 2, 0, 4)).toThrow(RangeError);
  });
});

describe('alpha and background composition', () => {
  it('writes the mask into alpha without touching colour', () => {
    const rgba = new Uint8ClampedArray([
      10, 20, 30, 255, 40, 50, 60, 200, 70, 80, 90, 0, 100, 110, 120, 255,
    ]);
    applyMaskAlpha(rgba, new Uint8Array([0, 64, 128, 255]), 2, 2);
    expect(Array.from(rgba)).toEqual([
      10, 20, 30, 0, 40, 50, 60, 64, 70, 80, 90, 128, 100, 110, 120, 255,
    ]);
  });

  it('refuses mismatched pixel buffers', () => {
    expect(() => applyMaskAlpha(new Uint8ClampedArray(12), new Uint8Array(4), 2, 2)).toThrow(
      RangeError,
    );
    expect(() => applyMaskAlpha(new Uint8ClampedArray(16), new Uint8Array(3), 2, 2)).toThrow(
      RangeError,
    );
  });

  it('composites pixels over an opaque colour', () => {
    const rgba = new Uint8ClampedArray([
      255, 0, 0, 255, 255, 255, 255, 0, 255, 255, 255, 128, 10, 20, 30, 64,
    ]);
    compositeOnBackground(rgba, 4, 1, { r: 0, g: 0, b: 255 });
    expect(Array.from(rgba)).toEqual([
      255, 0, 0, 255, 0, 0, 255, 255, 128, 128, 255, 255, 3, 5, 199, 255,
    ]);
  });
});

describe('normalizeImageNet', () => {
  it('writes CHW values normalised with the ImageNet mean and standard deviation', () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]);
    const out = normalizeImageNet(pixels, 2, 1);
    expect(out).toHaveLength(6);
    expect(out[0]).toBeCloseTo((1 - 0.485) / 0.229, 5);
    expect(out[1]).toBeCloseTo((0 - 0.485) / 0.229, 5);
    expect(out[2]).toBeCloseTo((0 - 0.456) / 0.224, 5);
    expect(out[3]).toBeCloseTo((1 - 0.456) / 0.224, 5);
    expect(out[4]).toBeCloseTo((0 - 0.406) / 0.225, 5);
    expect(out[5]).toBeCloseTo((0 - 0.406) / 0.225, 5);
  });

  it('refuses a pixel buffer of the wrong length', () => {
    expect(() => normalizeImageNet(new Uint8ClampedArray(4), 2, 1)).toThrow(RangeError);
  });
});
