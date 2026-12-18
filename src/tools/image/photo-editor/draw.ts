import {
  encodeCanvas,
  maxCanvasPixels,
  releaseCanvas,
  type EncodeType,
} from "#/engines/image-canvas";
import { context2d, createCanvas } from "#/lib/files";
import { clamp } from "#/lib/format";
import { isString } from "#/lib/guards";
import { code } from "#/lib/strings";
import {
  applyAdjustments,
  baseMatrix,
  exportSize,
  EXPORT_INFO,
  outputSize,
  type BlendMode,
  type BoxLayer,
  type ExportFormat,
  type ImageLayer,
  type Layer,
  type LineLayer,
  type PaintLayer,
  type PhotoDoc,
  type Pixels,
  type Point,
  type Size,
  type Stroke,
  type TextLayer,
} from "./logic";
import { s } from "./strings";

const ROUND_CAP = "round";
const AI_PREVIEW_MAX_SIDE = 1536;
const layerImages = new Map<string, CanvasImageSource>();

/** Keeps the decoded pixels for an AI image layer, keyed by its data URL. */
export function registerLayerImage(src: string, image: CanvasImageSource): void {
  layerImages.set(src, image);
}

const BLEND_OPERATION: Record<BlendMode, GlobalCompositeOperation> = {
  normal: "source-over",
  multiply: "multiply",
  screen: "screen",
  overlay: "overlay",
  darken: "darken",
  lighten: "lighten",
  "color-dodge": "color-dodge",
  "color-burn": "color-burn",
  "hard-light": "hard-light",
  "soft-light": "soft-light",
  difference: "difference",
};

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function drawTextBox(ctx: Context2D, layer: TextLayer): void {
  ctx.font = code`${layer.weight} ${layer.size}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = "top";
  ctx.fillStyle = layer.color;
  ctx.fillText(layer.text, layer.x, layer.y);
}

function drawBox(ctx: Context2D, layer: BoxLayer): void {
  const x = Math.min(layer.x, layer.x + layer.width);
  const y = Math.min(layer.y, layer.y + layer.height);
  const width = Math.abs(layer.width);
  const height = Math.abs(layer.height);
  if (layer.kind === "rect") {
    if (layer.fill) {
      ctx.fillStyle = layer.fill;
      ctx.fillRect(x, y, width, height);
    }
    if (layer.strokeWidth > 0) {
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = layer.strokeWidth;
      ctx.lineJoin = ROUND_CAP;
      ctx.strokeRect(x, y, width, height);
    }
    return;
  }
  ctx.beginPath();
  ctx.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
  if (layer.fill) {
    ctx.fillStyle = layer.fill;
    ctx.fill();
  }
  if (layer.strokeWidth > 0) {
    ctx.strokeStyle = layer.stroke;
    ctx.lineWidth = layer.strokeWidth;
    ctx.stroke();
  }
}

function drawImageLayer(ctx: Context2D, layer: ImageLayer): void {
  const image = layerImages.get(layer.src);
  if (!image) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, layer.x, layer.y, layer.width, layer.height);
}

function drawArrowHead(ctx: Context2D, layer: LineLayer): void {
  const dx = layer.to.x - layer.from.x;
  const dy = layer.to.y - layer.from.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.001) return;
  const dirX = dx / length;
  const dirY = dy / length;
  const head = Math.min(length * 0.5, Math.max(layer.strokeWidth * 4, 16));
  const half = head * 0.5;
  const baseX = layer.to.x - dirX * head;
  const baseY = layer.to.y - dirY * head;
  ctx.beginPath();
  ctx.moveTo(layer.to.x, layer.to.y);
  ctx.lineTo(baseX - dirY * half, baseY + dirX * half);
  ctx.lineTo(baseX + dirY * half, baseY - dirX * half);
  ctx.closePath();
  ctx.fillStyle = layer.stroke;
  ctx.fill();
}

function shaftEnd(layer: LineLayer): Point {
  const dx = layer.to.x - layer.from.x;
  const dy = layer.to.y - layer.from.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.001) return layer.to;
  const back = Math.min(length * 0.5, Math.max(layer.strokeWidth * 4, 16)) * 0.6;
  return { x: layer.to.x - (dx / length) * back, y: layer.to.y - (dy / length) * back };
}

function drawLine(ctx: Context2D, layer: LineLayer): void {
  if (layer.strokeWidth <= 0) return;
  ctx.strokeStyle = layer.stroke;
  ctx.lineWidth = layer.strokeWidth;
  ctx.lineCap = ROUND_CAP;
  // An arrow's shaft stops inside its head: a round cap past the tip would blunt the point.
  const shaft = layer.kind === "arrow" ? shaftEnd(layer) : layer.to;
  ctx.beginPath();
  ctx.moveTo(layer.from.x, layer.from.y);
  ctx.lineTo(shaft.x, shaft.y);
  ctx.stroke();
  if (layer.kind === "arrow") drawArrowHead(ctx, layer);
}

function drawStroke(ctx: Context2D, stroke: Stroke): void {
  const { points } = stroke;
  if (points.length === 0 || stroke.width <= 0) return;
  const first = points[0];
  if (!first) return;
  const color = stroke.kind === "eraser" ? "#000000" : stroke.color;
  ctx.globalCompositeOperation = stroke.kind === "eraser" ? "destination-out" : "source-over";
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = ROUND_CAP;
  ctx.lineJoin = ROUND_CAP;
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(first.x, first.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < points.length - 1; i += 1) {
    const point = points[i];
    const next = points[i + 1];
    if (!point || !next) continue;
    const midX = (point.x + next.x) / 2;
    const midY = (point.y + next.y) / 2;
    ctx.quadraticCurveTo(point.x, point.y, midX, midY);
  }
  const last = points.at(-1);
  if (last) ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function drawPaint(
  ctx: Context2D,
  layer: PaintLayer,
  targetW: number,
  targetH: number,
  scaleX: number,
  scaleY: number,
): void {
  const temp = createCanvas(targetW, targetH);
  try {
    const paintCtx = context2d(temp);
    paintCtx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    for (const stroke of layer.strokes) drawStroke(paintCtx, stroke);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(temp, 0, 0);
    ctx.restore();
  } finally {
    releaseCanvas(temp);
  }
}

/** Draws the visible annotation layers onto a target canvas in its own pixel space. */
export function drawAnnotationLayers(
  ctx: Context2D,
  layers: readonly Layer[],
  targetW: number,
  targetH: number,
  logicalW: number,
  logicalH: number,
): void {
  const scaleX = targetW / Math.max(1, logicalW);
  const scaleY = targetH / Math.max(1, logicalH);
  for (const layer of layers) {
    if (!layer.visible) continue;
    ctx.save();
    ctx.globalAlpha = clamp(layer.opacity / 100, 0, 1);
    ctx.globalCompositeOperation = BLEND_OPERATION[layer.blendMode];
    if (layer.kind === "paint") {
      drawPaint(ctx, layer, targetW, targetH, scaleX, scaleY);
      ctx.restore();
      continue;
    }
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    if (layer.kind === "text") drawTextBox(ctx, layer);
    else if (layer.kind === "rect" || layer.kind === "ellipse") drawBox(ctx, layer);
    else if (layer.kind === "line" || layer.kind === "arrow") drawLine(ctx, layer);
    else if (layer.kind === "image") drawImageLayer(ctx, layer);
    ctx.restore();
  }
}

/** Samples a downscaled copy of a bitmap for histogram-based commands such as auto-enhance. */
export function samplePixels(bitmap: ImageBitmap, maxSide = 256): Pixels {
  const longest = Math.max(bitmap.width, bitmap.height, 1);
  const scale = Math.min(1, maxSide / longest);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = createCanvas(width, height);
  try {
    const ctx = context2d(canvas);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);
    const data = ctx.getImageData(0, 0, width, height);
    return { data: new Uint8ClampedArray(data.data), width, height };
  } finally {
    releaseCanvas(canvas);
  }
}

/**
 * Draws the oriented, cropped and straightened photo at `targetW × targetH` pixels. The target
 * size sets the resolution; the crop's own aspect ratio should match it.
 */
export function paintBase(
  ctx: Context2D,
  bitmap: ImageBitmap,
  doc: PhotoDoc,
  targetW: number,
  targetH: number,
  background: string | null,
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, targetW, targetH);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const source = { width: bitmap.width, height: bitmap.height };
  const matrix = baseMatrix(source, doc.geometry, doc.crop, doc.straighten, {
    width: targetW,
    height: targetH,
  });
  ctx.setTransform(matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5]);
  ctx.drawImage(bitmap, 0, 0);
  ctx.restore();
}

export interface ExportResult {
  blob: Blob;
  width: number;
  height: number;
}

async function renderDocument(
  bitmap: ImageBitmap,
  doc: PhotoDoc,
  size: Size,
  format: ExportFormat,
  quality: number,
): Promise<ExportResult> {
  const logical = outputSize(doc);
  const canvas = createCanvas(size.width, size.height);
  try {
    const ctx = context2d(canvas);
    paintBase(ctx, bitmap, doc, size.width, size.height, format === "jpeg" ? "#ffffff" : null);
    const pixels = ctx.getImageData(0, 0, size.width, size.height);
    const adjusted = applyAdjustments(pixels, doc.adjust, doc.filter);
    ctx.putImageData(new ImageData(adjusted.data, size.width, size.height), 0, 0);
    drawAnnotationLayers(ctx, doc.layers, size.width, size.height, logical.width, logical.height);
    const type: EncodeType = EXPORT_INFO[format].type;
    const blob =
      format === "png"
        ? await encodeCanvas(canvas, { type })
        : await encodeCanvas(canvas, { type, quality });
    return { blob, width: size.width, height: size.height };
  } finally {
    releaseCanvas(canvas);
  }
}

export async function exportPhoto(
  bitmap: ImageBitmap,
  doc: PhotoDoc,
  format: ExportFormat,
  quality: number,
): Promise<ExportResult> {
  return renderDocument(bitmap, doc, exportSize(doc, maxCanvasPixels()), format, quality);
}

/** Renders the flattened photo as a PNG no larger than 1536 px on its long edge for AI edits. */
export async function exportAiPreview(bitmap: ImageBitmap, doc: PhotoDoc): Promise<ExportResult> {
  const logical = outputSize(doc);
  const longest = Math.max(logical.width, logical.height, 1);
  const scale = Math.min(1, AI_PREVIEW_MAX_SIDE / longest);
  const size: Size = {
    width: Math.max(1, Math.round(logical.width * scale)),
    height: Math.max(1, Math.round(logical.height * scale)),
  };
  return renderDocument(bitmap, doc, size, "png", 100);
}

/** Encodes a blob as a data URL (used to send a layer or preview to the provider). */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (isString(reader.result)) resolve(reader.result);
      else reject(new Error(s.aiPrepareFailed));
    };
    reader.onerror = () => reject(new Error(s.aiPrepareFailed));
    reader.readAsDataURL(blob);
  });
}
