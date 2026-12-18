import { MAX_SIDE, type Size } from '@/engines/image-canvas';
import { ToolError } from '@/lib/errors';
import { clamp } from '@/lib/format';
import type { Options } from './options';
import { s } from './strings';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CirclePlan {
  /** The square of the source inside which the circle sits, in source pixels. */
  sx: number;
  sy: number;
  side: number;
  /** Width and height of the output, in pixels. */
  diameter: number;
  /** Width of the ring in output pixels; 0 for none. */
  ring: number;
}

function whole(value: number, fallback: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.round(value)) : fallback;
}

function within(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || value < min || value > max) throw new ToolError(s.badNumber);
  return value;
}

/** The largest centred square inside the picture, in whole pixels. */
export function defaultSquare(source: Size): Rect {
  const width = whole(source.width, 1);
  const height = whole(source.height, 1);
  const side = Math.min(width, height);
  return {
    x: Math.floor((width - side) / 2),
    y: Math.floor((height - side) / 2),
    width: side,
    height: side,
  };
}

/**
 * The square in whole pixels, kept 1:1, at least 1 px and inside the picture. A square that hangs
 * over an edge is moved back in without changing its size.
 */
export function clampSquare(rect: Rect, source: Size): Rect {
  const width = whole(source.width, 1);
  const height = whole(source.height, 1);
  const most = Math.min(width, height);
  const wanted =
    Number.isFinite(rect.width) && Number.isFinite(rect.height)
      ? (rect.width + rect.height) / 2
      : rect.width;
  const side = clamp(whole(wanted, most), 1, most);
  return {
    x: clamp(Math.round(Number.isFinite(rect.x) ? rect.x : 0), 0, width - side),
    y: clamp(Math.round(Number.isFinite(rect.y) ? rect.y : 0), 0, height - side),
    width: side,
    height: side,
  };
}

/** Where to cut the circle and how big to make it, from the square marked on the picture. */
export function planCircle(
  source: Size,
  rect: Rect,
  options: Pick<Options, 'size' | 'outline'>,
): CirclePlan {
  if (!(source.width > 0 && source.height > 0)) throw new ToolError(s.badNumber);
  const ringShare = within(options.outline, 0, 15) / 100;
  const square = clampSquare(rect, source);
  const asked = options.size === 'source' ? square.width : Number(options.size);
  if (!Number.isFinite(asked)) throw new ToolError(s.badNumber);
  const diameter = Math.min(MAX_SIDE, Math.max(1, Math.round(asked)));
  return {
    sx: square.x,
    sy: square.y,
    side: square.width,
    diameter,
    ring: diameter * ringShare,
  };
}
