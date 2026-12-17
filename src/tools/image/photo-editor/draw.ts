import {
  encodeCanvas,
  maxCanvasPixels,
  releaseCanvas,
  type EncodeType,
} from "#/engines/image-canvas";
import { ToolError } from "#/lib/errors";
import { code } from "#/lib/strings";
import {
  applyAdjustments,
  baseMatrix,
  exportSize,
  EXPORT_INFO,
  outputSize,
  type BoxLayer,
  type ExportFormat,
  type Layer,
  type LineLayer,
  type PaintLayer,
  type PhotoDoc,
  type Stroke,
  type TextLayer,
} from "./logic";
import { s } from "./strings";

const ROUND_CAP = "round";

function drawTextBox(ctx: CanvasRenderingContext2D, layer: TextLayer): void {
  ctx.font = code`${layer.weight} ${layer.size}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = "top";
  ctx.fillStyle = layer.color;
  ctx.fillText(layer.text, layer.x, layer.y);
}

function drawBox(ctx: CanvasRenderingContext2D, layer: BoxLayer): void {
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

function drawArrowHead(ctx: CanvasRenderingContext2D, layer: LineLayer): void {
  const dx = layer.to.x - layer.from.x;
  const dy = layer.to.y - layer.from.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.001) return;
  const dirX = dx / length;
  const dirY = dy / length;
  const head = Math.min(length * 0.45, Math.max(layer.strokeWidth * 2.6, 12));
  const half = Math.max(layer.strokeWidth * 0.85, head * 0.42);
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

function drawLine(ctx: CanvasRenderingContext2D, layer: LineLayer): void {
  if (layer.strokeWidth <= 0) return;
  ctx.strokeStyle = layer.stroke;
  ctx.lineWidth = layer.strokeWidth;
  ctx.lineCap = ROUND_CAP;
  ctx.beginPath();
  ctx.moveTo(layer.from.x, layer.from.y);
  ctx.lineTo(layer.to.x, layer.to.y);
  ctx.stroke();
  if (layer.kind === "arrow") drawArrowHead(ctx, layer);
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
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
  ctx: CanvasRenderingContext2D,
  layer: PaintLayer,
  targetW: number,
  targetH: number,
  scaleX: number,
  scaleY: number,
): void {
  const temp = document.createElement("canvas");
  temp.width = Math.max(1, targetW);
  temp.height = Math.max(1, targetH);
  const paintCtx = temp.getContext("2d");
  if (!paintCtx) {
    releaseCanvas(temp);
    return;
  }
  try {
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
  ctx: CanvasRenderingContext2D,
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
    if (layer.kind === "paint") {
      drawPaint(ctx, layer, targetW, targetH, scaleX, scaleY);
      continue;
    }
    ctx.save();
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    if (layer.kind === "text") drawTextBox(ctx, layer);
    else if (layer.kind === "rect" || layer.kind === "ellipse") drawBox(ctx, layer);
    else if (layer.kind === "line" || layer.kind === "arrow") drawLine(ctx, layer);
    ctx.restore();
  }
}

/**
 * Draws the oriented, cropped and straightened photo at `targetW × targetH` pixels. The target
 * size sets the resolution; the crop's own aspect ratio should match it.
 */
export function paintBase(
  ctx: CanvasRenderingContext2D,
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

export async function exportPhoto(
  bitmap: ImageBitmap,
  doc: PhotoDoc,
  format: ExportFormat,
  quality: number,
): Promise<ExportResult> {
  const logical = outputSize(doc);
  const size = exportSize(doc, maxCanvasPixels());
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ToolError(s.noDrawing);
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
