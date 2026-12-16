import { s } from './strings';
import type { Rgb } from './types';

export const INPUT_SIZE = 512;
export const MASK_PIXELS = INPUT_SIZE * INPUT_SIZE;

const IMAGE_MEAN = [0.485, 0.456, 0.406] as const;
const IMAGE_STD = [0.229, 0.224, 0.225] as const;

/** The logistic sigmoid, in two branches so large logits never overflow `Math.exp`. */
export function sigmoid(value: number): number {
  if (value >= 0) {
    const exp = Math.exp(-value);
    return 1 / (1 + exp);
  }
  const exp = Math.exp(value);
  return exp / (1 + exp);
}

/** Raw model logits (H == W == 512) to an 8-bit alpha mask. */
export function logitsToMask(logits: Float32Array, width: number, height: number): Uint8Array {
  const count = width * height;
  if (count < 1 || logits.length < count) throw new RangeError(s.badMask);
  const mask = new Uint8Array(count);
  for (let index = 0; index < count; index += 1) {
    const logit = logits[index] ?? 0;
    mask[index] = Math.round(sigmoid(logit) * 255);
  }
  return mask;
}

/** Bilinearly scales a single-channel mask to `toWidth` × `toHeight` pixels. */
export function resizeMask(
  mask: Uint8Array,
  fromWidth: number,
  fromHeight: number,
  toWidth: number,
  toHeight: number,
): Uint8Array {
  if (
    !Number.isInteger(fromWidth) ||
    !Number.isInteger(fromHeight) ||
    !Number.isInteger(toWidth) ||
    !Number.isInteger(toHeight) ||
    fromWidth < 1 ||
    fromHeight < 1 ||
    toWidth < 1 ||
    toHeight < 1
  ) {
    throw new RangeError(s.badSize);
  }
  if (mask.length !== fromWidth * fromHeight) throw new RangeError(s.badMask);
  if (fromWidth === toWidth && fromHeight === toHeight) return mask.slice();
  const out = new Uint8Array(toWidth * toHeight);
  const scaleX = fromWidth / toWidth;
  const scaleY = fromHeight / toHeight;
  for (let y = 0; y < toHeight; y += 1) {
    const sourceY = Math.min(Math.max((y + 0.5) * scaleY - 0.5, 0), fromHeight - 1);
    const y0 = Math.floor(sourceY);
    const y1 = Math.min(fromHeight - 1, y0 + 1);
    const wy = sourceY - y0;
    for (let x = 0; x < toWidth; x += 1) {
      const sourceX = Math.min(Math.max((x + 0.5) * scaleX - 0.5, 0), fromWidth - 1);
      const x0 = Math.floor(sourceX);
      const x1 = Math.min(fromWidth - 1, x0 + 1);
      const wx = sourceX - x0;
      const topLeft = mask[y0 * fromWidth + x0] ?? 0;
      const topRight = mask[y0 * fromWidth + x1] ?? 0;
      const bottomLeft = mask[y1 * fromWidth + x0] ?? 0;
      const bottomRight = mask[y1 * fromWidth + x1] ?? 0;
      const top = topLeft + (topRight - topLeft) * wx;
      const bottom = bottomLeft + (bottomRight - bottomLeft) * wx;
      out[y * toWidth + x] = Math.round(top + (bottom - top) * wy);
    }
  }
  return out;
}

/** Writes the mask into the alpha channel of RGBA pixels, in place. */
export function applyMaskAlpha(
  rgba: Uint8ClampedArray,
  mask: Uint8Array,
  width: number,
  height: number,
): void {
  if (width < 1 || height < 1) throw new RangeError(s.badSize);
  const count = width * height;
  if (rgba.length !== count * 4) throw new RangeError(s.badMask);
  if (mask.length !== count) throw new RangeError(s.badMask);
  for (let pixel = 0; pixel < count; pixel += 1) {
    rgba[pixel * 4 + 3] = mask[pixel] ?? 0;
  }
}

/** Composites RGBA pixels over an opaque background colour, in place. */
export function compositeOnBackground(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  background: Rgb,
): void {
  if (width < 1 || height < 1) throw new RangeError(s.badSize);
  const count = width * height;
  if (rgba.length !== count * 4) throw new RangeError(s.badMask);
  for (let pixel = 0; pixel < count; pixel += 1) {
    const index = pixel * 4;
    const alpha = (rgba[index + 3] ?? 0) / 255;
    const keep = 1 - alpha;
    rgba[index] = Math.round((rgba[index] ?? 0) * alpha + background.r * keep);
    rgba[index + 1] = Math.round((rgba[index + 1] ?? 0) * alpha + background.g * keep);
    rgba[index + 2] = Math.round((rgba[index + 2] ?? 0) * alpha + background.b * keep);
    rgba[index + 3] = 255;
  }
}

/** RGBA pixels resized to `width` × `height`, normalised with the ImageNet mean and std to CHW. */
export function normalizeImageNet(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array<ArrayBuffer> {
  if (width < 1 || height < 1) throw new RangeError(s.badSize);
  const area = width * height;
  if (rgba.length !== area * 4) throw new RangeError(s.badMask);
  const out = new Float32Array(area * 3);
  for (let pixel = 0; pixel < area; pixel += 1) {
    const index = pixel * 4;
    out[pixel] = ((rgba[index] ?? 0) / 255 - IMAGE_MEAN[0]) / IMAGE_STD[0];
    out[area + pixel] = ((rgba[index + 1] ?? 0) / 255 - IMAGE_MEAN[1]) / IMAGE_STD[1];
    out[area * 2 + pixel] = ((rgba[index + 2] ?? 0) / 255 - IMAGE_MEAN[2]) / IMAGE_STD[2];
  }
  return out;
}
