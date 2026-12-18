import { decodeBitmap } from '#/engines/image-canvas';
import { ToolError } from '#/lib/errors';
import {
  canvasToBlob,
  context2d,
  createCanvas,
  releaseCanvas,
  type CanvasLike,
} from '#/lib/files';
import { code } from '#/lib/strings';
import { s } from './strings';

export interface PreparedPicture {
  png: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
}

export type SignatureStyle = 'script' | 'hand' | 'serif' | 'clean';
export type SignatureInk = 'black' | 'navy' | 'grey';

interface StyleFace {
  family: string;
  italic: boolean;
  weight: number;
}

const STYLES: Record<SignatureStyle, StyleFace> = {
  script: {
    family: code`"Snell Roundhand", "Apple Chancery", "Segoe Script", "Lucida Handwriting", "URW Chancery L", "Z003", cursive`,
    italic: false,
    weight: 400,
  },
  hand: {
    family: code`"Bradley Hand", "Segoe Print", "Ink Free", "Noteworthy", "Comic Sans MS", "Comic Neue", cursive`,
    italic: false,
    weight: 400,
  },
  serif: {
    family: code`"Baskerville", "Palatino Linotype", "Book Antiqua", "Palatino", Georgia, "Times New Roman", serif`,
    italic: true,
    weight: 500,
  },
  clean: {
    family: code`"Helvetica Neue", "Segoe UI", "Roboto", Arial, sans-serif`,
    italic: true,
    weight: 300,
  },
};

const INKS: Record<SignatureInk, string> = {
  black: '#111111',
  navy: '#1b2a6b',
  grey: '#4a4a4a',
};

const SIGNATURE_HEIGHT = 320;
const SIGNATURE_WIDTH = 2400;
const PAD_WIDTH = 1000;
const PAD_HEIGHT = 400;
const MAX_IMAGE_SIDE = 1600;
const MAX_IMAGE_BYTES = 50 * 1024 * 1024;

function fontOf(style: SignatureStyle, pixels: number): string {
  const face = STYLES[style];
  return code`${face.italic ? 'italic ' : ''}${face.weight} ${pixels}px ${face.family}`;
}

async function toPicture(canvas: CanvasLike): Promise<PreparedPicture> {
  const blob = await canvasToBlob(canvas, 'image/png');
  const picture: PreparedPicture = {
    png: new Uint8Array(await blob.arrayBuffer()),
    width: canvas.width,
    height: canvas.height,
  };
  releaseCanvas(canvas);
  return picture;
}

interface TextPlan {
  pixels: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

function measureTextPlan(name: string, style: SignatureStyle, pixels: number): TextPlan {
  const probe = context2d(createCanvas(1, 1));
  probe.font = fontOf(style, pixels);
  const metrics = probe.measureText(name);
  const pad = Math.ceil(pixels * 0.35);
  const left = Math.ceil(Math.max(0, metrics.actualBoundingBoxLeft || 0));
  const right = Math.ceil(Math.max(metrics.width, metrics.actualBoundingBoxRight || 0));
  const ascent = Math.ceil(metrics.actualBoundingBoxAscent || pixels * 0.8);
  const descent = Math.ceil(metrics.actualBoundingBoxDescent || pixels * 0.25);
  return {
    pixels,
    x: pad + left,
    y: pad + ascent,
    width: left + right + 2 * pad,
    height: ascent + descent + 2 * pad,
  };
}

/** A typed name as a transparent PNG, in one of the handwriting-like device faces. */
export async function typedSignature(
  raw: string,
  style: SignatureStyle,
  ink: SignatureInk,
): Promise<PreparedPicture> {
  const name = raw.normalize('NFC').replaceAll(/\s+/g, ' ').trim();
  if (name === '') throw new ToolError(s.signatureEmpty);
  let plan = measureTextPlan(name, style, Math.round(SIGNATURE_HEIGHT * 0.66));
  if (plan.width > SIGNATURE_WIDTH) {
    plan = measureTextPlan(
      name,
      style,
      Math.max(8, Math.floor((plan.pixels * SIGNATURE_WIDTH) / plan.width)),
    );
  }
  const canvas = createCanvas(plan.width, plan.height);
  const context = context2d(canvas);
  context.font = fontOf(style, plan.pixels);
  context.textBaseline = 'alphabetic';
  context.fillStyle = INKS[ink];
  context.fillText(name, plan.x, plan.y);
  return toPicture(canvas);
}

export interface InkPadPoint {
  x: number;
  y: number;
}

/** Loose pointer strokes, in fractions of the pad, as a transparent PNG trimmed to the ink. */
export async function drawnSignature(
  strokes: readonly (readonly InkPadPoint[])[],
  ink: SignatureInk,
  thickness: number,
): Promise<PreparedPicture> {
  const drawn: { x: number; y: number }[][] = [];
  for (const stroke of strokes) {
    if (stroke.length === 0) continue;
    drawn.push(stroke.map((point) => ({ x: point.x * PAD_WIDTH, y: point.y * PAD_HEIGHT })));
  }
  if (drawn.length === 0) throw new ToolError(s.signatureEmpty);
  const flat = drawn.flat();
  const level = Math.min(8, Math.max(1, Number.isFinite(thickness) ? thickness : 3));
  const lineWidth = 1 + 1.5 * level;
  const margin = 10 + lineWidth * 2;
  const xs = flat.map((point) => point.x);
  const ys = flat.map((point) => point.y);
  const left = Math.max(0, Math.min(...xs) - margin);
  const top = Math.max(0, Math.min(...ys) - margin);
  const right = Math.min(PAD_WIDTH, Math.max(...xs) + margin);
  const bottom = Math.min(PAD_HEIGHT, Math.max(...ys) + margin);
  const boxWidth = Math.max(1, right - left);
  const boxHeight = Math.max(1, bottom - top);
  const scale = Math.min(SIGNATURE_HEIGHT / boxHeight, SIGNATURE_WIDTH / boxWidth);
  const width = Math.max(1, Math.round(boxWidth * scale));
  const height = Math.max(1, Math.round(boxHeight * scale));
  const canvas = createCanvas(width, height);
  const context = context2d(canvas);
  context.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
  context.strokeStyle = INKS[ink];
  context.fillStyle = INKS[ink];
  context.lineWidth = lineWidth;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const stroke of drawn) {
    if (stroke.length === 1) {
      const point = stroke[0]!;
      context.beginPath();
      context.arc(point.x, point.y, lineWidth / 2, 0, Math.PI * 2);
      context.fill();
      continue;
    }
    context.beginPath();
    const first = stroke[0]!;
    context.moveTo(first.x, first.y);
    for (const point of stroke.slice(1)) context.lineTo(point.x, point.y);
    context.stroke();
  }
  return toPicture(canvas);
}

/** Any picture a person chose, scaled down to a safe side and saved as a PNG. */
export async function prepareImage(file: File, signal?: AbortSignal): Promise<PreparedPicture> {
  if (file.size > MAX_IMAGE_BYTES) throw new ToolError(s.imageTooLarge);
  const bitmap = await decodeBitmap(file, { signal });
  try {
    signal?.throwIfAborted();
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(1, bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = createCanvas(width, height);
    const context = context2d(canvas);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, width, height);
    signal?.throwIfAborted();
    return await toPicture(canvas);
  } finally {
    bitmap.close();
  }
}
