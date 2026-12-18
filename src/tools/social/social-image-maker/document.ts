import { clamp } from '@/lib/format';
import { isBoolean, isNumber, isString } from '@/lib/guards';
import type { JsonValue } from '@/lib/json-value';
import {
  inset,
  isFixedSize,
  MAX_SIDE,
  MIN_SIDE,
  resolveSize,
  SIZES,
  type Rect,
  type SizeId,
  type SizePreset,
} from './logic';
import type { Options } from './options';
import { s } from './strings';

export type TextFont = 'sans' | 'serif' | 'mono' | 'display' | 'handwriting';
export type TextAlign = 'left' | 'center' | 'right';
export type ElementFit = 'cover' | 'contain' | 'stretch';
export type ShapeKind = 'rect' | 'ellipse';
export type ElementRole = 'headline' | 'subtitle' | 'smallPrint' | 'body';

export interface ElementFrame {
  id: string;
  hidden: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
}

export interface TextElement extends ElementFrame {
  kind: 'text';
  role: ElementRole;
  text: string;
  font: TextFont;
  bold: boolean;
  fontSize: number;
  color: string;
  align: TextAlign;
  shadow: boolean;
  outline: boolean;
  outlineColor: string;
}

export interface ImageElement extends ElementFrame {
  kind: 'image';
  fit: ElementFit;
  radius: number;
  fileName: string;
}

export interface ShapeElement extends ElementFrame {
  kind: 'shape';
  shape: ShapeKind;
  fill: string;
  radius: number;
}

export type DesignElement = TextElement | ImageElement | ShapeElement;

export interface Background {
  mode: 'gradient' | 'solid';
  color1: string;
  color2: string;
  angle: number;
  darken: number;
  photoFit: ElementFit;
}

export interface DesignDoc {
  version: 1;
  size: SizeId;
  width: number;
  height: number;
  background: Background;
  elements: DesignElement[];
}

export type ElementUpdate = (element: DesignElement) => DesignElement;
export type ReorderDirection = 'forward' | 'backward';

export const TEXT_LINE_HEIGHT = 1.2;
export const MIN_FONT_SIZE = 4;
export const MAX_FONT_SIZE = 1200;
const MOST_ELEMENTS = 120;
const HEX = /^#[0-9a-f]{6}$/i;

const TEXT_FONTS: readonly TextFont[] = ['sans', 'serif', 'mono', 'display', 'handwriting'];
const TEXT_ALIGNS: readonly TextAlign[] = ['left', 'center', 'right'];
const ELEMENT_FITS: readonly ElementFit[] = ['cover', 'contain', 'stretch'];
const SHAPE_KINDS: readonly ShapeKind[] = ['rect', 'ellipse'];
const ELEMENT_ROLES: readonly ElementRole[] = ['headline', 'subtitle', 'smallPrint', 'body'];

const DEFAULT_BACKGROUND: Background = {
  mode: 'gradient',
  color1: '#1d3a6e',
  color2: '#7a2e8e',
  angle: 135,
  darken: 40,
  photoFit: 'cover',
};

interface LayoutSlot {
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  align: TextAlign;
}

export type LayoutId =
  | 'center'
  | 'top-left'
  | 'left-photo'
  | 'quote'
  | 'big-number'
  | 'poster'
  | 'bottom-band';

export interface LayoutSpec {
  id: LayoutId;
  label: string;
  headline: LayoutSlot;
  subtitle: LayoutSlot;
  smallPrint: LayoutSlot;
  image: LayoutSlot | null;
}

export const LAYOUTS: readonly LayoutSpec[] = [
  {
    id: 'center',
    label: s.layoutCenter,
    headline: { x: 0, y: 0.26, width: 1, height: 0.3, fontSize: 0.11, align: 'center' },
    subtitle: { x: 0.1, y: 0.59, width: 0.8, height: 0.13, fontSize: 0.045, align: 'center' },
    smallPrint: { x: 0, y: 0.88, width: 1, height: 0.08, fontSize: 0.028, align: 'center' },
    image: null,
  },
  {
    id: 'top-left',
    label: s.layoutTopLeft,
    headline: { x: 0, y: 0.04, width: 0.82, height: 0.32, fontSize: 0.105, align: 'left' },
    subtitle: { x: 0, y: 0.39, width: 0.7, height: 0.14, fontSize: 0.045, align: 'left' },
    smallPrint: { x: 0, y: 0.89, width: 0.55, height: 0.08, fontSize: 0.028, align: 'left' },
    image: null,
  },
  {
    id: 'left-photo',
    label: s.layoutLeftPhoto,
    headline: { x: 0, y: 0.16, width: 0.56, height: 0.32, fontSize: 0.092, align: 'left' },
    subtitle: { x: 0, y: 0.52, width: 0.52, height: 0.16, fontSize: 0.042, align: 'left' },
    smallPrint: { x: 0, y: 0.88, width: 0.52, height: 0.08, fontSize: 0.028, align: 'left' },
    image: { x: 0.62, y: 0.14, width: 0.38, height: 0.72, fontSize: 0, align: 'left' },
  },
  {
    id: 'quote',
    label: s.layoutQuote,
    headline: { x: 0.06, y: 0.2, width: 0.88, height: 0.44, fontSize: 0.092, align: 'center' },
    subtitle: { x: 0.15, y: 0.67, width: 0.7, height: 0.13, fontSize: 0.04, align: 'center' },
    smallPrint: { x: 0.1, y: 0.86, width: 0.8, height: 0.08, fontSize: 0.026, align: 'center' },
    image: null,
  },
  {
    id: 'big-number',
    label: s.layoutBigNumber,
    headline: { x: 0, y: 0.06, width: 0.9, height: 0.5, fontSize: 0.19, align: 'left' },
    subtitle: { x: 0, y: 0.6, width: 0.72, height: 0.16, fontSize: 0.045, align: 'left' },
    smallPrint: { x: 0.45, y: 0.88, width: 0.55, height: 0.08, fontSize: 0.028, align: 'right' },
    image: null,
  },
  {
    id: 'poster',
    label: s.layoutPoster,
    headline: { x: 0, y: 0.08, width: 1, height: 0.5, fontSize: 0.14, align: 'center' },
    subtitle: { x: 0.05, y: 0.64, width: 0.9, height: 0.15, fontSize: 0.05, align: 'center' },
    smallPrint: { x: 0, y: 0.89, width: 1, height: 0.07, fontSize: 0.026, align: 'center' },
    image: null,
  },
  {
    id: 'bottom-band',
    label: s.layoutBottomBand,
    headline: { x: 0, y: 0.54, width: 0.68, height: 0.32, fontSize: 0.095, align: 'left' },
    subtitle: { x: 0, y: 0.85, width: 0.6, height: 0.11, fontSize: 0.036, align: 'left' },
    smallPrint: { x: 0.66, y: 0.06, width: 0.34, height: 0.08, fontSize: 0.026, align: 'right' },
    image: null,
  },
];

function tidy(value: number): number {
  return Math.round(value * 100) / 100;
}

function tidyRect(rect: Rect): Rect {
  return {
    x: tidy(rect.x),
    y: tidy(rect.y),
    width: tidy(rect.width),
    height: tidy(rect.height),
  };
}

export function contentRect(size: SizePreset): Rect {
  const area = size.safe ?? { x: 0, y: 0, width: size.width, height: size.height };
  return inset(area, Math.round(Math.min(area.width, area.height) * 0.07));
}

function clampFrame(rect: Rect, width: number, height: number): Rect {
  const w = clamp(rect.width, 1, width);
  const h = clamp(rect.height, 1, height);
  return {
    x: clamp(rect.x, 0, width - w),
    y: clamp(rect.y, 0, height - h),
    width: w,
    height: h,
  };
}

function resizeFactor(next: Rect, previous: Rect): number {
  const rw = previous.width > 0 ? next.width / previous.width : 1;
  const rh = previous.height > 0 ? next.height / previous.height : 1;
  if (!Number.isFinite(rw) || !Number.isFinite(rh)) return 1;
  return Math.abs(rw - 1) >= Math.abs(rh - 1) ? rw : rh;
}

export function updateElement(doc: DesignDoc, id: string, update: ElementUpdate): DesignDoc {
  return {
    ...doc,
    elements: doc.elements.map((element) => (element.id === id ? update(element) : element)),
  };
}

function elementWithFrame(element: DesignElement, frame: Rect): DesignElement {
  switch (element.kind) {
    case 'text':
      return { ...element, ...frame };
    case 'image':
      return { ...element, ...frame };
    case 'shape':
      return { ...element, ...frame };
  }
}

function elementWithHidden(element: DesignElement, hidden: boolean): DesignElement {
  switch (element.kind) {
    case 'text':
      return { ...element, hidden };
    case 'image':
      return { ...element, hidden };
    case 'shape':
      return { ...element, hidden };
  }
}

export function placeElement(doc: DesignDoc, id: string, rect: Rect): DesignDoc {
  const frame = tidyRect(clampFrame(rect, doc.width, doc.height));
  return updateElement(doc, id, (element) => elementWithFrame(element, frame));
}

export function resizeElementTo(doc: DesignDoc, id: string, rect: Rect): DesignDoc {
  const frame = tidyRect(clampFrame(rect, doc.width, doc.height));
  return updateElement(doc, id, (element) => {
    const factor = resizeFactor(frame, element);
    switch (element.kind) {
      case 'text':
        return {
          ...element,
          ...frame,
          fontSize: tidy(clamp(element.fontSize * factor, MIN_FONT_SIZE, MAX_FONT_SIZE)),
        };
      case 'image':
        return { ...element, ...frame };
      case 'shape':
        return { ...element, ...frame };
    }
  });
}

export function setElementHidden(doc: DesignDoc, id: string, hidden: boolean): DesignDoc {
  return updateElement(doc, id, (element) => elementWithHidden(element, hidden));
}

export function removeElement(doc: DesignDoc, id: string): DesignDoc {
  return { ...doc, elements: doc.elements.filter((element) => element.id !== id) };
}

export function reorderElement(
  doc: DesignDoc,
  id: string,
  direction: ReorderDirection,
): DesignDoc {
  const index = doc.elements.findIndex((element) => element.id === id);
  const moving = doc.elements[index];
  const target = direction === 'forward' ? index + 1 : index - 1;
  const other = doc.elements[target];
  if (index === -1 || !moving || !other) return doc;
  const elements = doc.elements.slice();
  elements[index] = other;
  elements[target] = moving;
  return { ...doc, elements };
}

export function nextElementId(doc: DesignDoc): string {
  let highest = 0;
  for (const element of doc.elements) {
    const match = /^el-(\d+)$/.exec(element.id);
    if (!match) continue;
    const value = Number(match[1]);
    if (Number.isFinite(value) && value > highest) highest = value;
  }
  return `el-${highest + 1}`;
}

function scaleElement(element: DesignElement, sx: number, sy: number, s: number): DesignElement {
  const frame: Rect = {
    x: tidy(element.x * sx),
    y: tidy(element.y * sy),
    width: tidy(Math.max(1, element.width * sx)),
    height: tidy(Math.max(1, element.height * sy)),
  };
  switch (element.kind) {
    case 'text':
      return {
        ...element,
        ...frame,
        fontSize: tidy(clamp(element.fontSize * s, MIN_FONT_SIZE, MAX_FONT_SIZE)),
      };
    case 'image':
      return { ...element, ...frame, radius: tidy(Math.max(0, element.radius * s)) };
    case 'shape':
      return { ...element, ...frame, radius: tidy(Math.max(0, element.radius * s)) };
  }
}

export function scaleDoc(doc: DesignDoc, sizeId: SizeId, width: number, height: number): DesignDoc {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (w === doc.width && h === doc.height && sizeId === doc.size) return doc;
  const sx = w / doc.width;
  const sy = h / doc.height;
  const s = Math.min(sx, sy);
  return {
    ...doc,
    size: sizeId,
    width: w,
    height: h,
    elements: doc.elements.map((element) => scaleElement(element, sx, sy, s)),
  };
}

export function changeDocSize(
  doc: DesignDoc,
  sizeId: SizeId,
  width: number,
  height: number,
): DesignDoc {
  const size = resolveSize(sizeId, width, height);
  return scaleDoc(doc, sizeId, size.width, size.height);
}

export function addTextElement(doc: DesignDoc, id: string): DesignDoc {
  const minSide = Math.min(doc.width, doc.height);
  const fontSize = Math.max(12, Math.round(minSide * 0.06));
  const width = Math.round(doc.width * 0.6);
  const height = Math.round(fontSize * 2.2);
  const element: TextElement = {
    id,
    kind: 'text',
    role: 'body',
    hidden: false,
    opacity: 1,
    x: Math.round((doc.width - width) / 2),
    y: Math.round((doc.height - height) / 2),
    width,
    height,
    text: s.newText,
    font: 'sans',
    bold: false,
    fontSize,
    color: '#ffffff',
    align: 'center',
    shadow: false,
    outline: false,
    outlineColor: '#000000',
  };
  return { ...doc, elements: [...doc.elements, element] };
}

export function addShapeElement(doc: DesignDoc, id: string): DesignDoc {
  const side = Math.max(16, Math.round(Math.min(doc.width, doc.height) * 0.32));
  const element: ShapeElement = {
    id,
    kind: 'shape',
    shape: 'rect',
    hidden: false,
    opacity: 1,
    x: Math.round((doc.width - side) / 2),
    y: Math.round((doc.height - side) / 2),
    width: side,
    height: side,
    fill: '#ffffff',
    radius: 0,
  };
  return { ...doc, elements: [...doc.elements, element] };
}

export function addImageElement(
  doc: DesignDoc,
  id: string,
  fileName: string,
  aspect: number,
): DesignDoc {
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  let width = Math.min(doc.width, doc.height) * 0.4;
  let height = width / ratio;
  const maxHeight = doc.height * 0.6;
  if (height > maxHeight) {
    height = maxHeight;
    width = height * ratio;
  }
  const maxWidth = doc.width * 0.6;
  if (width > maxWidth) {
    width = maxWidth;
    height = width / ratio;
  }
  const element: ImageElement = {
    id,
    kind: 'image',
    hidden: false,
    opacity: 1,
    x: Math.round((doc.width - width) / 2),
    y: Math.round((doc.height - height) / 2),
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
    fit: 'cover',
    radius: 0,
    fileName,
  };
  return { ...doc, elements: [...doc.elements, element] };
}

export function applyLayout(doc: DesignDoc, layoutId: LayoutId): DesignDoc {
  const spec = LAYOUTS.find((layout) => layout.id === layoutId);
  if (!spec) return doc;
  const size = resolveSize(doc.size, doc.width, doc.height);
  const content = contentRect(size);
  const minSide = Math.min(content.width, content.height);
  let imagePlaced = false;
  const elements = doc.elements.map((element) => {
    if (element.kind === 'text') {
      const slot =
        element.role === 'headline'
          ? spec.headline
          : element.role === 'subtitle'
            ? spec.subtitle
            : element.role === 'smallPrint'
              ? spec.smallPrint
              : null;
      if (!slot) return element;
      return {
        ...element,
        x: tidy(content.x + slot.x * content.width),
        y: tidy(content.y + slot.y * content.height),
        width: tidy(slot.width * content.width),
        height: tidy(slot.height * content.height),
        fontSize: Math.max(8, tidy(slot.fontSize * minSide)),
        align: slot.align,
      };
    }
    if (element.kind === 'image' && spec.image && !imagePlaced) {
      imagePlaced = true;
      const slot = spec.image;
      return {
        ...element,
        x: tidy(content.x + slot.x * content.width),
        y: tidy(content.y + slot.y * content.height),
        width: tidy(slot.width * content.width),
        height: tidy(slot.height * content.height),
      };
    }
    return element;
  });
  return { ...doc, elements };
}

export function docFromOptions(values: Options, size: SizePreset): DesignDoc {
  const content = contentRect(size);
  const unit = Math.min(content.width, content.height * 1.6);
  const scale = clamp(values.textSize, 10, 400) / 100;
  const headlinePx = Math.max(8, unit * 0.1 * scale);
  const subtitlePx = Math.max(8, Math.max(headlinePx * 0.45, unit * 0.03));
  const smallPx = Math.max(8, unit * 0.04);
  const gap = Math.max(4, unit * 0.035);
  const smallHeight = Math.max(smallPx * 1.8, 16);
  const smallY = content.y + content.height - smallHeight;
  const mainTop = content.y;
  const mainBottom = Math.max(mainTop, smallY - gap);
  const mainHeight = mainBottom - mainTop;
  const headlineHeight = Math.max(
    headlinePx * 1.5,
    Math.min(mainHeight * 0.55, headlinePx * 2.4),
  );
  const subtitleHeight = Math.max(
    subtitlePx * 1.5,
    Math.min(mainHeight * 0.3, subtitlePx * 2.4),
  );
  const total = headlineHeight + gap + subtitleHeight;
  let start = mainTop;
  if (values.valign === 'middle') start = mainTop + Math.max(0, (mainHeight - total) / 2);
  else if (values.valign === 'bottom') start = mainTop + Math.max(0, mainHeight - total);

  const headline: TextElement = {
    id: 'headline',
    kind: 'text',
    role: 'headline',
    hidden: false,
    opacity: 1,
    x: content.x,
    y: start,
    width: content.width,
    height: headlineHeight,
    text: values.headline,
    font: values.font,
    bold: true,
    fontSize: headlinePx,
    color: values.textColor,
    align: values.align,
    shadow: values.textShadow,
    outline: false,
    outlineColor: '#000000',
  };
  const subtitle: TextElement = {
    id: 'subtitle',
    kind: 'text',
    role: 'subtitle',
    hidden: false,
    opacity: 1,
    x: content.x,
    y: start + headlineHeight + gap,
    width: content.width,
    height: subtitleHeight,
    text: values.subtitle,
    font: values.font,
    bold: false,
    fontSize: subtitlePx,
    color: values.textColor,
    align: values.align,
    shadow: values.textShadow,
    outline: false,
    outlineColor: '#000000',
  };
  const smallPrint: TextElement = {
    id: 'smallprint',
    kind: 'text',
    role: 'smallPrint',
    hidden: false,
    opacity: 0.85,
    x: content.x,
    y: smallY,
    width: content.width,
    height: smallHeight,
    text: values.smallPrint,
    font: values.font,
    bold: false,
    fontSize: smallPx,
    color: values.textColor,
    align: values.align,
    shadow: values.textShadow,
    outline: false,
    outlineColor: '#000000',
  };

  return {
    version: 1,
    size: values.size,
    width: size.width,
    height: size.height,
    background: {
      mode: values.background,
      color1: values.color1,
      color2: values.color2,
      angle: values.angle,
      darken: values.darken,
      photoFit: 'cover',
    },
    elements: [headline, subtitle, smallPrint],
  };
}

// ---------------------------------------------------------------- reading shared state

type JsonMap = Record<string, JsonValue>;

function isJsonMap(value: JsonValue | undefined): value is JsonMap {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isJsonArray(value: JsonValue | undefined): value is JsonValue[] {
  return Array.isArray(value);
}

function readNumber(value: JsonValue | undefined, fallback: number): number {
  return isNumber(value) && Number.isFinite(value) ? value : fallback;
}

function readString(value: JsonValue | undefined, fallback: string): string {
  return isString(value) ? value : fallback;
}

function readBoolean(value: JsonValue | undefined, fallback: boolean): boolean {
  return isBoolean(value) ? value : fallback;
}

function readHex(value: JsonValue | undefined, fallback: string): string {
  const text = isString(value) ? value : '';
  return HEX.test(text) ? text.toLowerCase() : fallback;
}

function readFont(value: JsonValue | undefined): TextFont {
  return TEXT_FONTS.find((font) => font === value) ?? 'sans';
}

function readAlign(value: JsonValue | undefined): TextAlign {
  return TEXT_ALIGNS.find((align) => align === value) ?? 'left';
}

function readFit(value: JsonValue | undefined): ElementFit {
  return ELEMENT_FITS.find((fit) => fit === value) ?? 'cover';
}

function readShape(value: JsonValue | undefined): ShapeKind {
  return SHAPE_KINDS.find((kind) => kind === value) ?? 'rect';
}

function readRole(value: JsonValue | undefined): ElementRole {
  return ELEMENT_ROLES.find((role) => role === value) ?? 'body';
}

function readSizeId(value: JsonValue | undefined, fallback: SizeId): SizeId {
  if (value === 'custom') return 'custom';
  return isString(value) && isFixedSize(value) ? value : fallback;
}

function readBackground(value: JsonValue | undefined): Background {
  if (!isJsonMap(value)) return DEFAULT_BACKGROUND;
  return {
    mode: value['mode'] === 'solid' ? 'solid' : 'gradient',
    color1: readHex(value['color1'], DEFAULT_BACKGROUND.color1),
    color2: readHex(value['color2'], DEFAULT_BACKGROUND.color2),
    angle: tidy(((readNumber(value['angle'], DEFAULT_BACKGROUND.angle) % 360) + 360) % 360),
    darken: clamp(readNumber(value['darken'], DEFAULT_BACKGROUND.darken), 0, 90),
    photoFit: readFit(value['photoFit']),
  };
}

function readElement(value: JsonValue, index: number): DesignElement | null {
  if (!isJsonMap(value)) return null;
  const kind = value['kind'];
  const id = readString(value['id'], `el-${index + 1}`) || `el-${index + 1}`;
  const width = Math.max(1, readNumber(value['width'], 100));
  const height = Math.max(1, readNumber(value['height'], 100));
  const x = readNumber(value['x'], 0);
  const y = readNumber(value['y'], 0);
  const hidden = readBoolean(value['hidden'], false);
  const opacity = clamp(readNumber(value['opacity'], 1), 0, 1);
  if (kind === 'text') {
    return {
      id,
      kind: 'text',
      role: readRole(value['role']),
      hidden,
      opacity,
      x,
      y,
      width,
      height,
      text: readString(value['text'], ''),
      font: readFont(value['font']),
      bold: readBoolean(value['bold'], false),
      fontSize: clamp(readNumber(value['fontSize'], 32), MIN_FONT_SIZE, MAX_FONT_SIZE),
      color: readHex(value['color'], '#ffffff'),
      align: readAlign(value['align']),
      shadow: readBoolean(value['shadow'], false),
      outline: readBoolean(value['outline'], false),
      outlineColor: readHex(value['outlineColor'], '#000000'),
    };
  }
  if (kind === 'image') {
    return {
      id,
      kind: 'image',
      hidden,
      opacity,
      x,
      y,
      width,
      height,
      fit: readFit(value['fit']),
      radius: Math.max(0, readNumber(value['radius'], 0)),
      fileName: readString(value['fileName'], ''),
    };
  }
  if (kind === 'shape') {
    return {
      id,
      kind: 'shape',
      hidden,
      opacity,
      x,
      y,
      width,
      height,
      shape: readShape(value['shape']),
      fill: readHex(value['fill'], '#ffffff'),
      radius: Math.max(0, readNumber(value['radius'], 0)),
    };
  }
  return null;
}

function readElements(value: JsonValue[]): DesignElement[] {
  const elements: DesignElement[] = [];
  const seen = new Set<string>();
  let index = 0;
  for (const item of value) {
    if (elements.length >= MOST_ELEMENTS) break;
    const element = readElement(item, index);
    index += 1;
    if (!element || seen.has(element.id)) continue;
    seen.add(element.id);
    elements.push(element);
  }
  return elements;
}

function readDoc(value: JsonValue): DesignDoc | null {
  if (!isJsonMap(value)) return null;
  if (value['version'] !== 1) return null;
  if (!isNumber(value['width']) || !isNumber(value['height'])) return null;
  const elements = value['elements'];
  if (!isJsonArray(elements)) return null;
  const width = Math.round(clamp(value['width'], MIN_SIDE, MAX_SIDE));
  const height = Math.round(clamp(value['height'], MIN_SIDE, MAX_SIDE));
  const size = readSizeId(value['size'], 'custom');
  const doc: DesignDoc = {
    version: 1,
    size,
    width,
    height,
    background: readBackground(value['background']),
    elements: readElements(elements),
  };
  if (size !== 'custom' && isFixedSize(size)) {
    const preset = SIZES[size];
    if (preset.width !== doc.width || preset.height !== doc.height) {
      return scaleDoc(doc, size, preset.width, preset.height);
    }
  }
  return doc;
}

export function parseDoc(raw: string): DesignDoc | null {
  if (!raw) return null;
  try {
    const value: JsonValue = JSON.parse(raw);
    return readDoc(value);
  } catch {
    return null;
  }
}

export function serializeDoc(doc: DesignDoc): string {
  return JSON.stringify(doc);
}
