import type { EncodeType, Size } from '@/engines/image-canvas';
import { outputName } from '@/engines/image-output';
import { ToolError } from '@/lib/errors';
import { clamp } from '@/lib/format';
import type { Options } from './options';
import { s } from './strings';

export interface Rect { x: number; y: number; width: number; height: number }

export interface Focus { x: number; y: number }

export interface ThumbBox { width: number; height: number }

/** Width divided by height for the chosen ratio. */
export function ratioOf(options: Pick<Options, 'ratio' | 'ratioWidth' | 'ratioHeight'>): number {
  let w: number;
  let h: number;
  if (options.ratio === 'custom') {
    w = options.ratioWidth;
    h = options.ratioHeight;
  } else {
    const parts = options.ratio.split(':').map(Number);
    w = parts[0] ?? Number.NaN;
    h = parts[1] ?? Number.NaN;
  }
  if (!(Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0)) {
    throw new ToolError(s.badRatio);
  }
  return w / h;
}

/**
 * The largest rectangle of the given proportions inside the picture, in whole pixels, placed so
 * that the focus point (0 to 100 % across and down) is as close to its centre as the edges allow.
 * One side always keeps the picture's full length; nothing is ever enlarged.
 */
export function cropRect(size: Size, ratio: number, focusX = 50, focusY = 50): Rect {
  if (!(Number.isFinite(ratio) && ratio > 0)) throw new ToolError(s.badRatio);
  const { width: W, height: H } = size;
  let width: number;
  let height: number;
  if (W / H > ratio) {
    height = H;
    width = Math.round(H * ratio);
  } else {
    width = W;
    height = Math.round(W / ratio);
  }
  if (width < 1 || height < 1) {
    throw new ToolError(s.ratioTooExtreme(W, H), { detail: s.ratioTooExtremeHelp });
  }
  width = Math.min(width, W);
  height = Math.min(height, H);
  const fx = clamp(Number.isFinite(focusX) ? focusX : 50, 0, 100) / 100;
  const fy = clamp(Number.isFinite(focusY) ? focusY : 50, 0, 100) / 100;
  return {
    x: clamp(Math.round(fx * W - width / 2), 0, W - width),
    y: clamp(Math.round(fy * H - height / 2), 0, H - height),
    width,
    height,
  };
}

/** The crop rectangle for a picture, or null where the ratio is impossible to apply. */
export function cropRectOrNull(size: Size, ratio: number, focusX = 50, focusY = 50): Rect | null {
  try {
    return cropRect(size, ratio, focusX, focusY);
  } catch {
    return null;
  }
}

export interface RatioResult {
  ratio: number | null;
  error: Error | null;
}

/** The ratio of the chosen options, or the readable reason it is not usable. */
export function ratioFor(
  options: Pick<Options, 'ratio' | 'ratioWidth' | 'ratioHeight'>,
): RatioResult {
  try {
    return { ratio: ratioOf(options), error: null };
  } catch (error) {
    return {
      ratio: null,
      error: error instanceof Error ? error : new ToolError(s.badRatio),
    };
  }
}

/** The focus point, 0 to 100 across and down, that centres a crop rectangle where it sits. */
export function focusOfRect(rect: Rect, size: Size): Focus {
  if (!(size.width > 0 && size.height > 0)) return { x: 50, y: 50 };
  const rawX = ((rect.x + rect.width / 2) / size.width) * 100;
  const rawY = ((rect.y + rect.height / 2) / size.height) * 100;
  return {
    x: Math.round(clamp(Number.isFinite(rawX) ? rawX : 50, 0, 100) * 10) / 10,
    y: Math.round(clamp(Number.isFinite(rawY) ? rawY : 50, 0, 100) * 10) / 10,
  };
}

/** The size of a thumbnail preview for a ratio, fitting inside 112 × 72 CSS pixels. */
export function thumbBox(ratio: number): ThumbBox {
  const held = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  if (held * 72 <= 112) {
    return { width: Math.max(16, Math.round(72 * held)), height: 72 };
  }
  return { width: 112, height: Math.max(16, Math.round(112 / held)) };
}

/** "beach.jpg" cropped and saved as JPEG -> "beach-cropped.jpg". */
export function croppedName(inputName: string, type: EncodeType): string {
  return outputName(inputName, type, '-cropped');
}

/** The note shown beside each file in the queue. */
export function describeSource(size: Size, animated: boolean): string {
  return animated ? s.animated(size.width, size.height) : s.dimensions(size.width, size.height);
}
