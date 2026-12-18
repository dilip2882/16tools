import {
  layoutText,
  placeBlock,
  type LinesBox,
  type Measure,
  type Point,
  type Size,
  type TextBlock,
  type TextStyle,
} from '@/engines/image-text-layer';
import { clamp } from '@/lib/format';
import { code } from '@/lib/strings';
import { resizeFactor } from '@/ui/pdf-place/image';
import type { Rect } from '@/ui/pdf-place/geometry';
import type { Options } from './options';

/** Leading as a multiple of the text size: room for accents and descenders without gaps. */
export const LINE_HEIGHT = 1.2;
export const MIN_SIZE = 1;
export const MAX_SIZE = 40;

export interface TextPlan {
  /** Output canvas size. */
  width: number;
  height: number;
  /** Where the picture's top edge goes (below a bar placed above). */
  imageY: number;
  /** The caption bar, when the layout has one and there is text. */
  bar: { y: number; height: number } | null;
  block: TextBlock;
  box: LinesBox;
}

const pct = (value: number, of: number) => (of * (Number.isFinite(value) ? value : 0)) / 100;

/** Text size in whole pixels: at least 1. */
export function fontSizeFor(source: Size, options: Pick<Options, 'size'>): number {
  return Math.max(1, Math.round(pct(options.size, source.width)));
}

/** Where everything goes for a picture of `source` size. */
export function planText(source: Size, options: Options, measure: Measure): TextPlan {
  const fontSize = fontSizeFor(source, options);
  if (options.layout === 'overlay') {
    const margin = pct(options.margin, Math.min(source.width, source.height));
    const maxWidth = Math.max(fontSize, source.width - 2 * margin);
    const block = layoutText(options.text, maxWidth, fontSize, LINE_HEIGHT, measure);
    const at = placeBlock(source, block, { x: options.x / 100, y: options.y / 100 }, margin);
    return {
      width: source.width,
      height: source.height,
      imageY: 0,
      bar: null,
      block,
      box: { x: at.x, y: at.y, width: block.width },
    };
  }
  const padding = Math.round(pct(options.padding, source.width));
  const maxWidth = Math.max(fontSize, source.width - 2 * padding);
  const block = layoutText(options.text, maxWidth, fontSize, LINE_HEIGHT, measure);
  const barHeight = block.lines.length > 0 ? Math.ceil(block.height + 2 * padding) : 0;
  const barY = options.layout === 'above' ? 0 : source.height;
  return {
    width: source.width,
    height: source.height + barHeight,
    imageY: options.layout === 'above' ? barHeight : 0,
    bar: barHeight > 0 ? { y: barY, height: barHeight } : null,
    block,
    box: { x: padding, y: barY + padding, width: maxWidth },
  };
}

/** The text block's box in image pixels, top-left origin. */
export function textRect(plan: TextPlan): Rect {
  return { x: plan.box.x, y: plan.box.y, width: plan.box.width, height: plan.block.height };
}

function marginFor(source: Size, options: Options): number {
  return pct(options.margin, Math.min(source.width, source.height));
}

function shareFor(offset: number, margin: number, room: number): number {
  if (!(room > 0)) return 50;
  const value = ((offset - margin) / room) * 100;
  return Number.isFinite(value) ? clamp(value, 0, 100) : 50;
}

/** The Across and Down values that put the text block's top-left at `topLeft`. */
export function placementForText(
  source: Size,
  options: Options,
  plan: TextPlan,
  topLeft: Point,
): TextPlacement {
  const margin = marginFor(source, options);
  return {
    x: shareFor(topLeft.x, margin, source.width - 2 * margin - plan.block.width),
    y: shareFor(topLeft.y, margin, source.height - 2 * margin - plan.block.height),
  };
}

export interface TextPlacement {
  x: number;
  y: number;
}

export interface TextResize extends TextPlacement {
  size: number;
}

/** The text size and position for a resized box, keeping the dragged corner where it landed. */
export function resizedTextOptions(
  source: Size,
  options: Options,
  measure: Measure,
  current: Rect,
  next: Rect,
): TextResize {
  const size = clamp(options.size * resizeFactor(next, current), MIN_SIZE, MAX_SIZE);
  const nextOptions: Options = { ...options, size };
  const nextPlan = planText(source, nextOptions, measure);
  const placement = placementForText(source, nextOptions, nextPlan, { x: next.x, y: next.y });
  return { size, ...placement };
}

/** How the letters are painted, in pixels for this text size. */
export function textStyle(options: Options, fontSize: number): TextStyle {
  return {
    family: options.font,
    bold: options.bold,
    italic: options.italic,
    color: options.color,
    opacity: options.opacity / 100,
    outline:
      options.outline > 0
        ? { width: pct(options.outline, fontSize), color: options.outlineColor }
        : undefined,
    shadow: options.shadow
      ? {
          color: options.shadowColor,
          blur: fontSize * 0.15,
          offsetX: fontSize * 0.04,
          offsetY: fontSize * 0.06,
        }
      : undefined,
  };
}

/** Download name without extension. */
export function fileName(options: Pick<Options, 'layout'>): string {
  return options.layout === 'overlay' ? code`image-with-text` : code`image-captioned`;
}

/** The first line of the text, shortened, for the preview's description. */
export function textSummary(text: string, max = 60): string {
  const first =
    text
      .trim()
      .split(/\r\n?|\n/)[0]
      ?.trim() ?? '';
  const chars = Array.from(first);
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : first;
}
