import { drawSmooth } from '@/lib/files';
import {
  drawTextLines,
  fontFor,
  wrapText,
  type TextStyle,
} from '@/engines/image-text-layer';
import {
  TEXT_LINE_HEIGHT,
  type DesignDoc,
  type ImageElement,
  type ShapeElement,
  type TextElement,
} from './document';
import { gradientLine, type Rect } from './logic';

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface PaintAssets {
  photo: ImageBitmap | null;
  images: Readonly<Record<string, ImageBitmap>>;
}

function roundedPath(context: Context, rect: Rect, radius: number): void {
  const x = rect.x;
  const y = rect.y;
  const width = rect.width;
  const height = rect.height;
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  if (r <= 0) {
    context.rect(x, y, width, height);
    return;
  }
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function paintBackground(context: Context, doc: DesignDoc, photo: ImageBitmap | null): void {
  const { width, height } = doc;
  const background = doc.background;
  if (background.mode === 'gradient') {
    const line = gradientLine({ width, height }, background.angle);
    const gradient = context.createLinearGradient(line.x0, line.y0, line.x1, line.y1);
    gradient.addColorStop(0, background.color1);
    gradient.addColorStop(1, background.color2);
    context.fillStyle = gradient;
  } else {
    context.fillStyle = background.color1;
  }
  context.fillRect(0, 0, width, height);
  if (!photo) return;

  let rect: Rect = { x: 0, y: 0, width, height };
  if (background.photoFit !== 'stretch') {
    const scale =
      background.photoFit === 'cover'
        ? Math.max(width / photo.width, height / photo.height)
        : Math.min(width / photo.width, height / photo.height);
    const drawWidth = photo.width * scale;
    const drawHeight = photo.height * scale;
    rect = {
      x: (width - drawWidth) / 2,
      y: (height - drawHeight) / 2,
      width: drawWidth,
      height: drawHeight,
    };
  }
  drawSmooth(context, photo, rect.x, rect.y, rect.width, rect.height);
  if (background.darken > 0) {
    context.fillStyle = `rgba(0, 0, 0, ${background.darken / 100})`;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);
  }
}

function paintShape(context: Context, element: ShapeElement): void {
  context.save();
  context.globalAlpha = Math.min(1, Math.max(0, element.opacity));
  context.fillStyle = element.fill;
  if (element.shape === 'ellipse') {
    context.beginPath();
    context.ellipse(
      element.x + element.width / 2,
      element.y + element.height / 2,
      element.width / 2,
      element.height / 2,
      0,
      0,
      Math.PI * 2,
    );
    context.fill();
  } else {
    roundedPath(
      context,
      { x: element.x, y: element.y, width: element.width, height: element.height },
      element.radius,
    );
    context.fill();
  }
  context.restore();
}

function paintImage(context: Context, element: ImageElement, bitmap: ImageBitmap): void {
  context.save();
  context.globalAlpha = Math.min(1, Math.max(0, element.opacity));
  roundedPath(
    context,
    { x: element.x, y: element.y, width: element.width, height: element.height },
    element.radius,
  );
  context.clip();
  if (element.fit === 'stretch') {
    drawSmooth(context, bitmap, element.x, element.y, element.width, element.height);
  } else {
    const scale =
      element.fit === 'cover'
        ? Math.max(element.width / bitmap.width, element.height / bitmap.height)
        : Math.min(element.width / bitmap.width, element.height / bitmap.height);
    const width = bitmap.width * scale;
    const height = bitmap.height * scale;
    drawSmooth(
      context,
      bitmap,
      element.x + (element.width - width) / 2,
      element.y + (element.height - height) / 2,
      width,
      height,
    );
  }
  context.restore();
}

function textStyleFor(element: TextElement): TextStyle {
  const style: TextStyle = {
    family: element.font,
    bold: element.bold,
    color: element.color,
    opacity: element.opacity,
  };
  if (element.shadow) {
    style.shadow = {
      color: 'rgba(0, 0, 0, 0.55)',
      blur: Math.max(2, element.fontSize * 0.18),
      offsetX: 0,
      offsetY: Math.max(1, element.fontSize * 0.04),
    };
  }
  if (element.outline) {
    style.outline = { color: element.outlineColor, width: Math.max(1, element.fontSize * 0.05) };
  }
  return style;
}

function paintText(context: Context, element: TextElement): void {
  if (element.text.trim() === '') return;
  const style = textStyleFor(element);
  const width = Math.max(1, element.width);
  const measure = (text: string, size: number): number => {
    context.font = fontFor(size, style);
    return context.measureText(text).width;
  };
  const lines = wrapText(element.text, width, element.fontSize, measure);
  if (lines.length === 0) return;
  const blockHeight = lines.length * element.fontSize * TEXT_LINE_HEIGHT;
  const top = element.y + (element.height - blockHeight) / 2;
  drawTextLines(
    context,
    lines,
    { x: element.x, y: top, width },
    element.fontSize,
    TEXT_LINE_HEIGHT,
    element.align,
    style,
  );
}

let measureContext: CanvasRenderingContext2D | null = null;

/** The frame a text element covers once wrapped: never shorter than its lines, centred like paintText. */
export function textFrame(element: TextElement): Rect {
  const frame: Rect = { x: element.x, y: element.y, width: element.width, height: element.height };
  if (element.text.trim() === '' || typeof document === 'undefined') return frame;
  measureContext ??= document.createElement('canvas').getContext('2d');
  const context = measureContext;
  if (!context) return frame;
  const style = textStyleFor(element);
  const measure = (text: string, size: number): number => {
    context.font = fontFor(size, style);
    return context.measureText(text).width;
  };
  const lines = wrapText(element.text, Math.max(1, element.width), element.fontSize, measure);
  const blockHeight = lines.length * element.fontSize * TEXT_LINE_HEIGHT;
  if (blockHeight <= element.height) return frame;
  return { ...frame, y: element.y + (element.height - blockHeight) / 2, height: blockHeight };
}

/** Paints the whole design at its own pixel size. The context may carry a scale transform. */
export function paintDocument(context: Context, doc: DesignDoc, assets: PaintAssets): void {
  paintBackground(context, doc, assets.photo);
  for (const element of doc.elements) {
    if (element.hidden) continue;
    if (element.kind === 'shape') {
      paintShape(context, element);
    } else if (element.kind === 'image') {
      const bitmap = assets.images[element.id];
      if (bitmap) paintImage(context, element, bitmap);
    } else {
      paintText(context, element);
    }
  }
}
