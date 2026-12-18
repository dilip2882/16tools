import { describe, expect, it } from 'vitest';
import { graphemes, type Measure } from '@/engines/image-text-layer';
import { defaultValues } from '@/lib/fields';
import {
  LINE_HEIGHT,
  memeStyle,
  placementForSlot,
  planMeme,
  prepare,
  resizedSlot,
  slotChanges,
  slotRect,
} from './logic';
import { fields, type Options } from './options';

const half: Measure = (text, size) => graphemes(text).length * size * 0.5;
const base: Options = defaultValues(fields);
const photo = { width: 1000, height: 1000 };

describe('prepare', () => {
  it('capitalises by the rules of the text’s language when asked', () => {
    expect(prepare('straße', true)).toBe('STRASSE');
    expect(prepare('ﬁne café', true)).toBe('FINE CAFÉ');
    expect(prepare('keep me', false)).toBe('keep me');
  });
});

describe('planMeme', () => {
  it('fits short text at the largest size, top and bottom against the margins', () => {
    const boxes = planMeme(photo, { ...base, top: 'hi', bottom: 'yo', margin: 2 }, half);
    // Max size 12% of 1000 = 120; "HI" at 120 is 120 px wide, 132 px tall: fits in 960 × 250.
    expect(boxes.map((b) => b.slot)).toEqual(['top', 'bottom']);
    const [top, bottom] = boxes;
    expect(top?.block.fontSize).toBe(120);
    expect(top?.block.lines).toEqual(['HI']);
    expect(top?.box).toEqual({ x: 20, y: 20, width: 960 });
    expect(bottom?.box.y).toBeCloseTo(1000 - 20 - 120 * LINE_HEIGHT, 9);
  });

  it('shrinks long text until it fits its box', () => {
    const text = 'one does not simply write a very long top line for a meme';
    const [top] = planMeme(photo, { ...base, top: text, bottom: '', margin: 0 }, half);
    expect(top?.block.fits).toBe(true);
    expect(top?.block.fontSize).toBeLessThan(120);
    expect(top?.block.height).toBeLessThanOrEqual(250);
    expect(top?.block.width).toBeLessThanOrEqual(1000);
    // One pixel larger would not fit: the size is the largest possible.
    const bigger = top!.block.fontSize + 1;
    const lines = Math.ceil((graphemes(text).length * bigger * 0.5) / 1000);
    expect(lines * bigger * LINE_HEIGHT > 250 || lines > 1).toBe(true);
  });

  it('centres the optional middle text and skips empty boxes', () => {
    const boxes = planMeme(photo, { ...base, top: '  ', middle: 'mid', bottom: '' }, half);
    expect(boxes).toHaveLength(1);
    const [middle] = boxes;
    expect(middle?.slot).toBe('middle');
    expect(middle!.box.y + middle!.block.height / 2).toBeCloseTo(500, 9);
  });

  it('keeps mixed case when capitals are off, and handles emoji and other scripts', () => {
    const [top] = planMeme(photo, { ...base, top: 'Ünïcødé 😀 мем', uppercase: false }, half);
    expect(top?.block.lines.join(' ')).toBe('Ünïcødé 😀 мем');
  });

  it('reports text that cannot fit even at the smallest size', () => {
    const [top] = planMeme(
      photo,
      { ...base, top: 'word '.repeat(100), bottom: '', boxHeight: 10 },
      half,
    );
    expect(top?.block.fits).toBe(false);
    expect(top?.block.fontSize).toBe(20);
  });

  it('never asks for a size below 1 px on a tiny picture', () => {
    const boxes = planMeme({ width: 4, height: 4 }, { ...base, maxSize: 3 }, half);
    for (const box of boxes) expect(box.block.fontSize).toBeGreaterThanOrEqual(1);
  });

  it('handles the longest text allowed quickly', () => {
    const started = performance.now();
    planMeme(photo, { ...base, top: 'x'.repeat(500), bottom: 'y '.repeat(250) }, half);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe('custom placement', () => {
  it('places a box by its Across and Down shares of the room inside the margin', () => {
    const [top] = planMeme(photo, { ...base, top: 'hi', margin: 2, topX: 0, topY: 0 }, half);
    if (!top) throw new Error('no top box');
    expect(slotRect(top)).toEqual({ x: 20, y: 20, width: 120, height: 132 });
    const bottom = planMeme(
      photo,
      { ...base, bottom: 'yo', margin: 2, bottomX: 100, bottomY: 100 },
      half,
    ).find((box) => box.slot === 'bottom');
    if (!bottom) throw new Error('no bottom box');
    const rect = slotRect(bottom);
    expect(rect.x + rect.width).toBeCloseTo(980, 9);
    expect(rect.y + rect.height).toBeCloseTo(980, 9);
  });

  it('rescales the font size and keeps the dragged corner anchored', () => {
    const options = { ...base, top: 'hi', margin: 2 };
    const [before] = planMeme(photo, options, half);
    if (!before) throw new Error('no top box');
    const current = slotRect(before);
    const next = {
      x: current.x,
      y: current.y,
      width: current.width * 1.5,
      height: current.height * 1.5,
    };
    const sizing = resizedSlot(photo, options, half, 'top', current, next);
    expect(sizing.size).toBe(18);
    const resizedOptions: Options = { ...options, ...slotChanges('top', sizing) };
    const [after] = planMeme(photo, resizedOptions, half);
    if (!after) throw new Error('no resized box');
    expect(after.block.fontSize).toBe(180);
    const rect = slotRect(after);
    expect(rect.x).toBeCloseTo(current.x, 3);
    expect(rect.y).toBeCloseTo(current.y, 6);
  });

  it('recovers the shares of a moved block', () => {
    const options = { ...base, top: 'hi', margin: 2 };
    const [box] = planMeme(photo, options, half);
    if (!box) throw new Error('no top box');
    const point = placementForSlot(photo, options, box.block, { x: 120, y: 300 });
    const movedOptions = { ...options, ...slotChanges('top', { x: point.x, y: point.y, size: 0 }) };
    const [moved] = planMeme(photo, movedOptions, half);
    if (!moved) throw new Error('no moved box');
    expect(slotRect(moved).x).toBeCloseTo(120, 6);
    expect(slotRect(moved).y).toBeCloseTo(300, 6);
  });
});

describe('memeStyle', () => {
  it('scales the outline with the text and keeps the display face at its own weight', () => {
    expect(memeStyle(base, 100)).toEqual({
      family: 'display',
      bold: false,
      color: '#ffffff',
      outline: { width: 8, color: '#000000' },
    });
    expect(memeStyle({ ...base, font: 'sans', outline: 0 }, 100)).toEqual({
      family: 'sans',
      bold: true,
      color: '#ffffff',
      outline: undefined,
    });
  });
});
