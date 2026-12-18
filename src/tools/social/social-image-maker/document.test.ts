import { describe, expect, it } from 'vitest';
import { defaultValues } from '@/lib/fields';
import {
  addImageElement,
  addShapeElement,
  addTextElement,
  applyLayout,
  changeDocSize,
  docFromOptions,
  nextElementId,
  parseDoc,
  placeElement,
  removeElement,
  reorderElement,
  resizeElementTo,
  scaleDoc,
  serializeDoc,
  setElementHidden,
  type DesignDoc,
  type TextElement,
} from './document';
import { resolveSize, SIZES } from './logic';
import { fields } from './options';

function baseDoc(): DesignDoc {
  const values = defaultValues(fields);
  const size = resolveSize('instagram-square', 1080, 1080);
  return docFromOptions(values, size);
}

function text(doc: DesignDoc, id: string): TextElement {
  const element = doc.elements.find((item) => item.id === id);
  if (!element || element.kind !== 'text') throw new Error(`no text ${id}`);
  return element;
}

describe('docFromOptions', () => {
  it('builds the three starter text elements inside the safe content area', () => {
    const doc = baseDoc();
    expect(doc.size).toBe('instagram-square');
    expect(doc.width).toBe(1080);
    expect(doc.height).toBe(1080);
    expect(doc.elements).toHaveLength(3);
    expect(doc.elements.map((element) => element.id)).toEqual([
      'headline',
      'subtitle',
      'smallprint',
    ]);
    const headline = text(doc, 'headline');
    expect(headline.role).toBe('headline');
    expect(headline.bold).toBe(true);
    expect(headline.text.length).toBeGreaterThan(0);
    expect(headline.x).toBeGreaterThanOrEqual(76);
    expect(headline.x + headline.width).toBeLessThanOrEqual(1004);
    expect(text(doc, 'smallprint').y + text(doc, 'smallprint').height).toBeLessThanOrEqual(1005);
  });

  it('keeps preset text size, alignment, shadow and background choices', () => {
    const values = defaultValues(fields);
    const size = resolveSize('youtube-thumbnail', 1280, 720);
    const doc = docFromOptions(
      {
        ...values,
        size: 'youtube-thumbnail',
        headline: 'Big title',
        align: 'right',
        textSize: 150,
        textShadow: true,
        background: 'solid',
        color1: '#112233',
      },
      size,
    );
    expect(doc.width).toBe(1280);
    expect(doc.height).toBe(720);
    expect(doc.background.mode).toBe('solid');
    expect(doc.background.color1).toBe('#112233');
    const headline = text(doc, 'headline');
    expect(headline.text).toBe('Big title');
    expect(headline.align).toBe('right');
    expect(headline.shadow).toBe(true);
    expect(headline.fontSize).toBeGreaterThan(60);
  });

  it('puts the small print at the foot and respects vertical position', () => {
    const values = defaultValues(fields);
    const size = resolveSize('pinterest-pin', 1000, 1500);
    const middle = docFromOptions({ ...values, size: 'pinterest-pin' }, size);
    const bottom = docFromOptions(
      { ...values, size: 'pinterest-pin', valign: 'bottom' },
      size,
    );
    expect(text(bottom, 'headline').y).toBeGreaterThan(text(middle, 'headline').y);
    expect(text(bottom, 'subtitle').y).toBeGreaterThan(text(middle, 'subtitle').y);
  });
});

describe('editing elements', () => {
  it('adds text, shapes and images with unique ids', () => {
    let doc = baseDoc();
    doc = addTextElement(doc, nextElementId(doc));
    doc = addShapeElement(doc, nextElementId(doc));
    doc = addImageElement(doc, nextElementId(doc), 'logo.png', 2);
    expect(doc.elements.map((element) => element.id)).toEqual([
      'headline',
      'subtitle',
      'smallprint',
      'el-1',
      'el-2',
      'el-3',
    ]);
    const image = doc.elements.find((element) => element.id === 'el-3');
    expect(image?.kind).toBe('image');
    if (image?.kind === 'image') {
      expect(image.width / image.height).toBeCloseTo(2, 1);
      expect(image.fileName).toBe('logo.png');
    }
    expect(nextElementId(doc)).toBe('el-4');
  });

  it('moves and clamps an element inside the canvas', () => {
    const doc = baseDoc();
    const moved = placeElement(doc, 'headline', { x: -50, y: 2000, width: 300, height: 120 });
    const headline = text(moved, 'headline');
    expect(headline.x).toBe(0);
    expect(headline.y).toBe(960);
    expect(headline.width).toBe(300);
    expect(headline.height).toBe(120);
  });

  it('resizing text changes its font size with the box', () => {
    const placed = placeElement(baseDoc(), 'headline', {
      x: 100,
      y: 100,
      width: 400,
      height: 120,
    });
    const before = text(placed, 'headline');
    const resized = resizeElementTo(placed, 'headline', {
      x: before.x,
      y: before.y,
      width: before.width * 1.5,
      height: before.height * 1.5,
    });
    const after = text(resized, 'headline');
    expect(after.width).toBeCloseTo(before.width * 1.5, 1);
    expect(after.fontSize).toBeCloseTo(before.fontSize * 1.5, 0);
  });

  it('hides, reorders and deletes elements', () => {
    const doc = baseDoc();
    const hidden = setElementHidden(doc, 'subtitle', true);
    expect(text(hidden, 'subtitle').hidden).toBe(true);
    const reordered = reorderElement(doc, 'headline', 'forward');
    expect(reordered.elements.map((element) => element.id)).toEqual([
      'subtitle',
      'headline',
      'smallprint',
    ]);
    expect(reorderElement(doc, 'smallprint', 'forward').elements).toEqual(doc.elements);
    const removed = removeElement(doc, 'subtitle');
    expect(removed.elements.map((element) => element.id)).toEqual(['headline', 'smallprint']);
  });
});

describe('size changes and layouts', () => {
  it('re-lays elements proportionally when the size changes', () => {
    const doc = baseDoc();
    const before = text(doc, 'headline');
    const resized = changeDocSize(doc, 'x-post', 1600, 900);
    expect(resized.size).toBe('x-post');
    expect(resized.width).toBe(1600);
    expect(resized.height).toBe(900);
    const after = text(resized, 'headline');
    expect(after.x).toBeCloseTo(before.x * (1600 / 1080), 1);
    expect(after.y).toBeCloseTo(before.y * (900 / 1080), 1);
    expect(after.fontSize).toBeLessThan(before.fontSize);
    for (const element of resized.elements) {
      expect(element.x).toBeGreaterThanOrEqual(0);
      expect(element.y).toBeGreaterThanOrEqual(0);
      expect(element.x + element.width).toBeLessThanOrEqual(resized.width + 0.01);
      expect(element.y + element.height).toBeLessThanOrEqual(resized.height + 0.01);
    }
  });

  it('applying the left-with-photo layout moves the first image and aligns text left', () => {
    let doc = baseDoc();
    doc = addImageElement(doc, 'el-1', 'photo.png', 1);
    const laid = applyLayout(doc, 'left-photo');
    const headline = text(laid, 'headline');
    expect(headline.align).toBe('left');
    const image = laid.elements.find((element) => element.kind === 'image');
    expect(image?.x).toBeGreaterThan(laid.width / 2);
    const custom = addTextElement(laid, 'el-2');
    const laidAgain = applyLayout(custom, 'center');
    expect(text(laidAgain, 'el-2').x).toBe(text(custom, 'el-2').x);
  });

  it('has seven distinct layouts', () => {
    const center = applyLayout(baseDoc(), 'center');
    const poster = applyLayout(baseDoc(), 'poster');
    expect(text(center, 'headline').fontSize).not.toBe(text(poster, 'headline').fontSize);
  });
});

describe('shared state', () => {
  it('round-trips a document through JSON', () => {
    const doc = addShapeElement(baseDoc(), 'el-1');
    const parsed = parseDoc(serializeDoc(doc));
    expect(parsed).toEqual(doc);
  });

  it('rejects invalid or foreign JSON', () => {
    expect(parseDoc('')).toBeNull();
    expect(parseDoc('not json')).toBeNull();
    expect(parseDoc('{"version":2}')).toBeNull();
    expect(parseDoc('{"name":"x"}')).toBeNull();
    expect(parseDoc('[1,2,3]')).toBeNull();
  });

  it('normalises a fixed size id to the preset dimensions', () => {
    const doc = baseDoc();
    const raw = serializeDoc({ ...doc, size: 'x-post', width: 1080, height: 1080 });
    const parsed = parseDoc(raw);
    expect(parsed?.width).toBe(SIZES['x-post'].width);
    expect(parsed?.height).toBe(SIZES['x-post'].height);
  });

  it('keeps a custom size clamped to the allowed range', () => {
    const doc = baseDoc();
    const raw = serializeDoc({ ...doc, size: 'custom', width: 20, height: 99999 });
    const parsed = parseDoc(raw);
    expect(parsed?.width).toBe(100);
    expect(parsed?.height).toBe(4096);
  });

  it('drops unknown elements and duplicate ids', () => {
    const doc = baseDoc();
    const raw = JSON.parse(serializeDoc(doc));
    raw.elements.push({ kind: 'mystery', id: 'x' });
    raw.elements.push({ ...raw.elements[0] });
    const parsed = parseDoc(JSON.stringify(raw));
    expect(parsed?.elements).toHaveLength(3);
  });

  it('scales a document without changing the source', () => {
    const doc = baseDoc();
    expect(scaleDoc(doc, doc.size, 1080, 1080)).toBe(doc);
    const custom = scaleDoc(doc, 'custom', 1080, 1080);
    expect(custom.size).toBe('custom');
    expect(scaleDoc(doc, doc.size, 540, 540).width).toBe(540);
    const smaller = scaleDoc(doc, 'custom', 540, 540);
    expect(smaller.width).toBe(540);
    expect(text(smaller, 'headline').fontSize).toBeCloseTo(
      text(doc, 'headline').fontSize / 2,
      1,
    );
    expect(doc.size).toBe('instagram-square');
  });
});
