import { bytesToBase64 } from '#/engines/base64';
import { pathData, type Face, type Primitive } from './logic';
import { bytesToBlob } from '#/lib/files';
import { code } from '#/lib/strings';
import type { Mark } from '#/engines/page-marks';

const FAMILIES: Record<Face, string> = {
  sans: code`Helvetica, Arial, "Liberation Sans", sans-serif`,
  serif: code`"Times New Roman", Times, "Liberation Serif", serif`,
  mono: code`"Courier New", Courier, "Liberation Mono", monospace`,
};

const DEVICE_FAMILIES: Record<Face, string> = {
  sans: code`sans-serif`,
  serif: code`serif`,
  mono: code`monospace`,
};

export function fontFamily(face: Face, drawn: 'font' | 'image'): string {
  return drawn === 'font' ? FAMILIES[face] : DEVICE_FAMILIES[face];
}

const urls = new WeakMap<Uint8Array<ArrayBuffer>, string>();

export function pngDataUrl(png: Uint8Array<ArrayBuffer>): string {
  const kept = urls.get(png);
  if (kept) return kept;
  const url = code`data:image/png;base64,${bytesToBase64(png)}`;
  urls.set(png, url);
  return url;
}

const bitmaps = new WeakMap<Uint8Array<ArrayBuffer>, Promise<ImageBitmap>>();

function bitmapOf(png: Uint8Array<ArrayBuffer>): Promise<ImageBitmap> {
  const kept = bitmaps.get(png);
  if (kept) return kept;
  const loading = createImageBitmap(bytesToBlob(png, 'image/png'));
  bitmaps.set(png, loading);
  return loading;
}

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Paints drawing primitives (in points) onto a canvas whose contents may be pixel sized differently. */
export async function paintPrimitives(
  context: Context2D,
  items: readonly Primitive[],
  view: Mark,
  signal?: AbortSignal,
): Promise<void> {
  signal?.throwIfAborted();
  const sx = context.canvas.width / Math.max(view.width, 0.01);
  const sy = context.canvas.height / Math.max(view.height, 0.01);
  context.save();
  context.setTransform(sx, 0, 0, sy, -view.x * sx, -view.y * sy);
  try {
    for (const item of items) {
      signal?.throwIfAborted();
      if (item.type === 'path') {
        if (item.steps.length === 0 || (item.fill === null && item.stroke === null)) continue;
        context.save();
        context.globalAlpha = item.opacity;
        if (item.multiply) context.globalCompositeOperation = 'multiply';
        const path = new Path2D(pathData(item.steps));
        if (item.fill !== null) {
          context.fillStyle = item.fill;
          context.fill(path);
        }
        if (item.stroke !== null) {
          context.strokeStyle = item.stroke;
          context.lineWidth = item.strokeWidth;
          context.lineCap = 'round';
          context.lineJoin = 'round';
          context.stroke(path);
        }
        context.restore();
        continue;
      }
      if (item.type === 'text') {
        if (item.text === '') continue;
        context.save();
        context.font = code`${item.bold ? '700 ' : ''}${item.size}px ${fontFamily(item.face, item.drawn)}`;
        context.textBaseline = 'alphabetic';
        context.fillStyle = item.color;
        const fitted = item.width > 0 && item.text.trim() !== '';
        if (fitted) context.fillText(item.text, item.x, item.y, item.width);
        else context.fillText(item.text, item.x, item.y);
        context.restore();
        continue;
      }
      if (item.png === undefined) continue;
      const bitmap = await bitmapOf(item.png);
      signal?.throwIfAborted();
      context.drawImage(bitmap, item.x, item.y, item.width, item.height);
    }
  } finally {
    context.restore();
  }
}
