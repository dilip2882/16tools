import {
  fitText,
  type FittedBlock,
  type LinesBox,
  type Measure,
  type Point,
  type Size,
  type TextStyle,
} from '@/engines/image-text-layer';
import { clamp } from '@/lib/format';
import type { Rect } from '@/ui/pdf-place/geometry';
import { resizeFactor } from '@/ui/pdf-place/image';
import type { MemeSlot, Options } from './options';

/** Tight leading: meme captions are short, and stacked capitals have no descenders to clear. */
export const LINE_HEIGHT = 1.1;

/** Smallest text the fitting may shrink to, as a share of the image width (and never below 6 px). */
const MIN_SHARE = 0.02;
const MIN_SLOT_SIZE = 1;
const MAX_SLOT_SIZE = 30;
const SLOTS: readonly MemeSlot[] = ['top', 'middle', 'bottom'];

export interface MemeBox { slot: MemeSlot; block: FittedBlock; box: LinesBox }

export interface SlotChoice { text: string; x: number; y: number; size: number }

export interface SlotPoint { x: number; y: number }

export interface SlotSizing { x: number; y: number; size: number }

const pct = (value: number, of: number) => (of * (Number.isFinite(value) ? value : 0)) / 100;

function share(value: number): number {
  return Number.isFinite(value) ? clamp(value, 0, 100) : 50;
}

/** The text as it will be drawn: capitals in the rules of its own language when asked. */
export function prepare(text: string, uppercase: boolean): string {
  return uppercase ? text.toLocaleUpperCase() : text;
}

export function slotChoice(options: Options, slot: MemeSlot): SlotChoice {
  switch (slot) {
    case 'top':
      return { text: options.top, x: options.topX, y: options.topY, size: options.topSize };
    case 'middle':
      return {
        text: options.middle,
        x: options.middleX,
        y: options.middleY,
        size: options.middleSize,
      };
    case 'bottom':
      return {
        text: options.bottom,
        x: options.bottomX,
        y: options.bottomY,
        size: options.bottomSize,
      };
  }
}

function marginFor(source: Size, options: Options): number {
  return pct(options.margin, Math.min(source.width, source.height));
}

function layoutSlot(
  source: Size,
  options: Options,
  measure: Measure,
  slot: MemeSlot,
): MemeBox | null {
  const choice = slotChoice(options, slot);
  const text = prepare(choice.text, options.uppercase);
  if (text.trim() === '') return null;
  const margin = marginFor(source, options);
  const wrapWidth = Math.max(1, source.width - 2 * margin);
  const height = Math.max(1, pct(options.boxHeight, source.height));
  const globalMax = Math.max(1, Math.floor(pct(options.maxSize, source.width)));
  const maxSize =
    choice.size > 0 ? Math.max(1, Math.round(pct(choice.size, source.width))) : globalMax;
  const minSize = Math.min(maxSize, Math.max(6, Math.floor(source.width * MIN_SHARE)));
  const block = fitText(
    text,
    { width: wrapWidth, height },
    { minSize, maxSize, lineHeight: LINE_HEIGHT },
    measure,
  );
  const roomX = Math.max(0, source.width - 2 * margin - block.width);
  const roomY = Math.max(0, source.height - 2 * margin - block.height);
  const left = margin + (roomX * share(choice.x)) / 100;
  const top = margin + (roomY * share(choice.y)) / 100;
  return {
    slot,
    block,
    box: { x: left - (wrapWidth - block.width) / 2, y: top, width: wrapWidth },
  };
}

/** Each non-empty text, sized to fit its box and placed in the picture. */
export function planMeme(source: Size, options: Options, measure: Measure): MemeBox[] {
  const boxes: MemeBox[] = [];
  for (const slot of SLOTS) {
    const built = layoutSlot(source, options, measure, slot);
    if (built) boxes.push(built);
  }
  return boxes;
}

/** The visual text block in picture pixels (top-left origin). */
export function slotRect(box: MemeBox): Rect {
  return {
    x: box.box.x + (box.box.width - box.block.width) / 2,
    y: box.box.y,
    width: box.block.width,
    height: box.block.height,
  };
}

function shareFor(offset: number, edge: number, room: number): number {
  if (!(room > 0)) return 50;
  const value = ((offset - edge) / room) * 100;
  return Number.isFinite(value) ? clamp(value, 0, 100) : 50;
}

/** The Across and Down shares that put a fitted block's top-left at `topLeft`. */
export function placementForSlot(
  source: Size,
  options: Options,
  block: FittedBlock,
  topLeft: Point,
): SlotPoint {
  const margin = marginFor(source, options);
  return {
    x: shareFor(topLeft.x, margin, source.width - 2 * margin - block.width),
    y: shareFor(topLeft.y, margin, source.height - 2 * margin - block.height),
  };
}

export function slotChanges(slot: MemeSlot, sizing: SlotSizing): Partial<Options> {
  switch (slot) {
    case 'top':
      return { topX: sizing.x, topY: sizing.y, topSize: sizing.size };
    case 'middle':
      return { middleX: sizing.x, middleY: sizing.y, middleSize: sizing.size };
    case 'bottom':
      return { bottomX: sizing.x, bottomY: sizing.y, bottomSize: sizing.size };
  }
}

function withSlot(options: Options, slot: MemeSlot, sizing: SlotSizing): Options {
  switch (slot) {
    case 'top':
      return { ...options, topX: sizing.x, topY: sizing.y, topSize: sizing.size };
    case 'middle':
      return { ...options, middleX: sizing.x, middleY: sizing.y, middleSize: sizing.size };
    case 'bottom':
      return { ...options, bottomX: sizing.x, bottomY: sizing.y, bottomSize: sizing.size };
  }
}

/** The new size and placement for a box resized from a corner on the stage. */
export function resizedSlot(
  source: Size,
  options: Options,
  measure: Measure,
  slot: MemeSlot,
  current: Rect,
  next: Rect,
): SlotSizing {
  const choice = slotChoice(options, slot);
  const before = layoutSlot(source, options, measure, slot);
  if (!before) return { x: choice.x, y: choice.y, size: choice.size };
  const factor = resizeFactor(
    { width: next.width, height: next.height },
    { width: current.width, height: current.height },
  );
  const percent = clamp(
    (before.block.fontSize * factor * 100) / source.width,
    MIN_SLOT_SIZE,
    MAX_SLOT_SIZE,
  );
  const size = Math.round(percent * 2) / 2;
  const sized = withSlot(options, slot, { x: choice.x, y: choice.y, size });
  const after = layoutSlot(source, sized, measure, slot);
  const block = after?.block ?? before.block;
  const point = placementForSlot(source, sized, block, { x: next.x, y: next.y });
  return { x: point.x, y: point.y, size };
}

export function memeStyle(options: Options, fontSize: number): TextStyle {
  return {
    family: options.font,
    bold: options.font !== 'display',
    color: options.color,
    outline:
      options.outline > 0
        ? { width: pct(options.outline, fontSize), color: options.outlineColor }
        : undefined,
  };
}
