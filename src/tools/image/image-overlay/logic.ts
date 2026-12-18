import { fitScale } from '@/engines/image-canvas';
import { anchorOf, rotatedBounds } from '@/engines/image-text-layer';
import {
  imageToStage,
  placementFromBox,
  resizeFactor,
  stageToImage,
  type ImagePosition,
} from '@/ui/pdf-place/image';
import type { Rect } from '@/ui/pdf-place/geometry';
import { code } from '@/lib/strings';
import type { Options } from './options';

export interface Size { width: number; height: number }
export type Blend = Options['blend'];

export const FILE_NAME = code`overlay`;

/** The canvas operation for each blend mode: the canvas's own names, with Normal as source-over. */
export function compositeOperation(blend: Blend): GlobalCompositeOperation {
  return blend === 'normal' ? 'source-over' : blend;
}

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export interface OverlayBox {
  /** The top picture's unturned size in base pixels. */
  width: number;
  height: number;
  /** The box that holds it once turned, in base pixels. */
  bounds: Size;
  rotation: number;
  /** Top-left of the turned box, from the base picture's top-left corner. */
  left: number;
  top: number;
}

/** Where the turned top picture's box sits on the base, in base pixels. */
export function overlayBox(
  base: Size,
  topSize: Size | null,
  options: Pick<Options, 'position' | 'offsetX' | 'offsetY' | 'scale' | 'rotation'>,
): OverlayBox | null {
  if (!topSize || topSize.width <= 0 || topSize.height <= 0) return null;
  const width = (base.width * clamp(options.scale, 1, 300, 50)) / 100;
  const height = (width * topSize.height) / topSize.width;
  const rotation = clamp(options.rotation, -180, 180, 0);
  const bounds = rotatedBounds({ width, height }, rotation);
  const anchor = anchorOf(options.position);
  const left =
    anchor.x * (base.width - bounds.width) +
    (base.width * clamp(options.offsetX, -100, 100, 0)) / 100;
  const top =
    anchor.y * (base.height - bounds.height) +
    (base.height * clamp(options.offsetY, -100, 100, 0)) / 100;
  return { width, height, bounds, rotation, left, top };
}

/** The top picture's box on the image stage (bottom-left origin, base pixels). */
export function overlayStageRect(
  base: Size,
  top: Size | null,
  options: Pick<Options, 'position' | 'offsetX' | 'offsetY' | 'scale' | 'rotation'>,
): Rect | null {
  const box = overlayBox(base, top, options);
  if (!box) return null;
  return imageToStage(
    { x: box.left, y: box.top, width: box.bounds.width, height: box.bounds.height },
    base,
  );
}

export interface OverlayPlacement {
  position: ImagePosition;
  offsetX: number;
  offsetY: number;
}

/** The position and offsets that put the box where it was dragged. */
export function overlayPlacement(
  base: Size,
  top: Size | null,
  options: Pick<Options, 'position' | 'offsetX' | 'offsetY' | 'scale' | 'rotation'>,
  rect: Rect,
): OverlayPlacement {
  const box = overlayBox(base, top, options);
  if (!box) {
    return { position: options.position, offsetX: options.offsetX, offsetY: options.offsetY };
  }
  const topLeft = stageToImage(rect, base);
  return placementFromBox(base, box.bounds, { x: topLeft.x, y: topLeft.y });
}

export interface OverlayResize extends OverlayPlacement {
  scale: number;
}

/** The scale, position and offsets that put a resized box where its handles left it. */
export function resizedOverlay(
  base: Size,
  top: Size | null,
  options: Pick<Options, 'position' | 'offsetX' | 'offsetY' | 'scale' | 'rotation'>,
  current: Rect,
  next: Rect,
): OverlayResize {
  const box = overlayBox(base, top, options);
  if (!box) {
    return {
      scale: options.scale,
      position: options.position,
      offsetX: options.offsetX,
      offsetY: options.offsetY,
    };
  }
  const factor = resizeFactor(next, current);
  const scale = clamp(options.scale * factor, 1, 300, options.scale);
  const nextBox = overlayBox(base, top, { ...options, scale });
  const bounds = nextBox?.bounds ?? box.bounds;
  const topLeft = stageToImage(next, base);
  const placement = placementFromBox(base, bounds, { x: topLeft.x, y: topLeft.y });
  return { scale, ...placement };
}

export type OverlayPlan = Size & {
  /** 1 when the base picture is drawn at its own size. */
  scale: number;
  /** The top picture in output pixels: its centre, its unturned size and its clockwise turn. */
  top: { centerX: number; centerY: number; width: number; height: number; rotation: number } | null;
};

/**
 * Where the top picture goes on the base. Its width is a share of the base's width; the box that
 * holds it once turned is anchored at one of nine positions, then moved by the offsets (shares
 * of the base's width and height). The output keeps the base's size unless the canvas cannot.
 */
export function planOverlay(
  base: Size,
  top: Size | null,
  options: Pick<Options, 'position' | 'offsetX' | 'offsetY' | 'scale' | 'rotation'>,
  maxPixels: number,
): OverlayPlan {
  const scale = fitScale(base, maxPixels);
  const width = Math.max(1, Math.round(base.width * scale));
  const height = Math.max(1, Math.round(base.height * scale));
  const box = overlayBox(base, top, options);
  if (!box) return { width, height, scale, top: null };
  const kx = width / Math.max(1, base.width);
  const ky = height / Math.max(1, base.height);
  return {
    width,
    height,
    scale,
    top: {
      centerX: (box.left + box.bounds.width / 2) * kx,
      centerY: (box.top + box.bounds.height / 2) * ky,
      width: box.width * kx,
      height: box.height * ky,
      rotation: box.rotation,
    },
  };
}

/* The arithmetic below is the W3C Compositing and Blending Level 1 model the canvas implements.
   The tool draws with the canvas; these functions state what it computes, and the tests (unit
   and in each browser) hold the canvas to them. Channels are 0 to 1. */

type Rgb = [number, number, number];

const SEPARABLE: Partial<Record<Blend, (cb: number, cs: number) => number>> = {
  normal: (_cb, cs) => cs,
  multiply: (cb, cs) => cb * cs,
  screen: (cb, cs) => cb + cs - cb * cs,
  overlay: (cb, cs) => hardLight(cs, cb),
  darken: (cb, cs) => Math.min(cb, cs),
  lighten: (cb, cs) => Math.max(cb, cs),
  'color-dodge': (cb, cs) => (cb === 0 ? 0 : cs >= 1 ? 1 : Math.min(1, cb / (1 - cs))),
  'color-burn': (cb, cs) => (cb >= 1 ? 1 : cs <= 0 ? 0 : 1 - Math.min(1, (1 - cb) / cs)),
  'hard-light': (cb, cs) => hardLight(cb, cs),
  'soft-light': (cb, cs) => {
    if (cs <= 0.5) return cb - (1 - 2 * cs) * cb * (1 - cb);
    const d = cb <= 0.25 ? ((16 * cb - 12) * cb + 4) * cb : Math.sqrt(cb);
    return cb + (2 * cs - 1) * (d - cb);
  },
  difference: (cb, cs) => Math.abs(cb - cs),
  exclusion: (cb, cs) => cb + cs - 2 * cb * cs,
};

function hardLight(cb: number, cs: number): number {
  return cs <= 0.5 ? cb * 2 * cs : cb + (2 * cs - 1) - cb * (2 * cs - 1);
}

const lum = ([r, g, b]: Rgb) => 0.3 * r + 0.59 * g + 0.11 * b;

function mapColor(color: Rgb, map: (channel: number, index: 0 | 1 | 2) => number): Rgb {
  return [map(color[0], 0), map(color[1], 1), map(color[2], 2)];
}

function clipColor(color: Rgb): Rgb {
  const l = lum(color);
  const n = Math.min(...color);
  const x = Math.max(...color);
  let out = color;
  if (n < 0) out = mapColor(out, (c) => l + ((c - l) * l) / (l - n));
  if (x > 1) out = mapColor(out, (c) => l + ((c - l) * (1 - l)) / (x - l));
  return out;
}

function setLum(color: Rgb, l: number): Rgb {
  const d = l - lum(color);
  return clipColor(mapColor(color, (c) => c + d));
}

const sat = (color: Rgb) => Math.max(...color) - Math.min(...color);

function setSat(color: Rgb, s: number): Rgb {
  const max = Math.max(...color);
  const min = Math.min(...color);
  if (max === min) return [0, 0, 0];
  return mapColor(color, (c) => ((c - min) * s) / (max - min));
}

/** The blend function B(Cb, Cs) of a mode, for one pixel's colour. */
export function blendColor(blend: Blend, backdrop: Rgb, source: Rgb): Rgb {
  const separable = SEPARABLE[blend];
  if (separable) return mapColor(backdrop, (cb, i) => separable(cb, source[i]));
  switch (blend) {
    case 'hue':
      return setLum(setSat(source, sat(backdrop)), lum(backdrop));
    case 'saturation':
      return setLum(setSat(backdrop, sat(source)), lum(backdrop));
    case 'color':
      return setLum(source, lum(backdrop));
    case 'color-burn':
    case 'color-dodge':
    case 'darken':
    case 'difference':
    case 'exclusion':
    case 'hard-light':
    case 'lighten':
    case 'luminosity':
    case 'multiply':
    case 'normal':
    case 'overlay':
    case 'screen':
    case 'soft-light':
    default:
      return setLum(backdrop, lum(source));
  }
}

export type Rgba8 = [number, number, number, number];

/**
 * One pixel of the result: `source` (straight RGBA, 0 to 255) blended onto `backdrop` with the
 * mode, at `opacity` (0 to 1), then composited source-over.
 */
export function blendPixel(backdrop: Rgba8, source: Rgba8, blend: Blend, opacity = 1): Rgba8 {
  const ab = backdrop[3] / 255;
  const as = (source[3] / 255) * clamp(opacity, 0, 1, 1);
  const cb: Rgb = [backdrop[0] / 255, backdrop[1] / 255, backdrop[2] / 255];
  const cs: Rgb = [source[0] / 255, source[1] / 255, source[2] / 255];
  const mixed = blendColor(blend, cb, cs);
  const ao = as + ab * (1 - as);
  if (ao === 0) return [0, 0, 0, 0];
  const channel = (i: 0 | 1 | 2) => {
    const blended = (1 - ab) * cs[i] + ab * mixed[i];
    const premultiplied = as * blended + (1 - as) * ab * cb[i];
    return Math.round(Math.min(1, Math.max(0, premultiplied / ao)) * 255);
  };
  return [channel(0), channel(1), channel(2), Math.round(ao * 255)];
}
