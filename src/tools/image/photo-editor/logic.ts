import {
  fitScale,
  MAX_SIDE,
  planRender,
  type EncodeType,
  type Size,
} from "#/engines/image-canvas";
import { ToolError } from "#/lib/errors";
import { baseName } from "#/lib/files";
import { clamp } from "#/lib/format";
import { s } from "./strings";

export type { Size };

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Pixels {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}

/* -------------------------------------------------------------------------- */
/* Adjustments and filters                                                    */
/* -------------------------------------------------------------------------- */

export interface Adjustments {
  exposure: number;
  brightness: number;
  contrast: number;
  highlights: number;
  shadows: number;
  saturation: number;
  vibrance: number;
  temperature: number;
  tint: number;
  sharpness: number;
  vignette: number;
}

export const ADJUSTMENT_KEYS = [
  "exposure",
  "brightness",
  "contrast",
  "highlights",
  "shadows",
  "saturation",
  "vibrance",
  "temperature",
  "tint",
  "sharpness",
  "vignette",
] as const;

export type AdjustmentKey = (typeof ADJUSTMENT_KEYS)[number];

export interface AdjustmentRange {
  min: number;
  max: number;
  step: number;
}

export const ADJUSTMENT_RANGES: Record<AdjustmentKey, AdjustmentRange> = {
  exposure: { min: -100, max: 100, step: 1 },
  brightness: { min: -100, max: 100, step: 1 },
  contrast: { min: -100, max: 100, step: 1 },
  highlights: { min: -100, max: 100, step: 1 },
  shadows: { min: -100, max: 100, step: 1 },
  saturation: { min: -100, max: 100, step: 1 },
  vibrance: { min: -100, max: 100, step: 1 },
  temperature: { min: -100, max: 100, step: 1 },
  tint: { min: -100, max: 100, step: 1 },
  sharpness: { min: 0, max: 100, step: 1 },
  vignette: { min: 0, max: 100, step: 1 },
};

export const DEFAULT_ADJUSTMENTS: Adjustments = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  saturation: 0,
  vibrance: 0,
  temperature: 0,
  tint: 0,
  sharpness: 0,
  vignette: 0,
};

export const FILTER_IDS = [
  "none",
  "mono",
  "sepia",
  "vivid",
  "warm",
  "cool",
  "fade",
  "high-contrast",
] as const;

export type FilterId = (typeof FILTER_IDS)[number];

export const ADJUSTMENT_LABELS: Record<AdjustmentKey, string> = {
  exposure: s.exposure,
  brightness: s.brightness,
  contrast: s.contrast,
  highlights: s.highlights,
  shadows: s.shadows,
  saturation: s.saturation,
  vibrance: s.vibrance,
  temperature: s.temperature,
  tint: s.tint,
  sharpness: s.sharpness,
  vignette: s.vignette,
};

export const FILTER_LABELS: Record<FilterId, string> = {
  none: s.filterNone,
  mono: s.filterMono,
  sepia: s.filterSepia,
  vivid: s.filterVivid,
  warm: s.filterWarm,
  cool: s.filterCool,
  fade: s.filterFade,
  "high-contrast": s.filterContrast,
};

export const BLEND_MODES = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
] as const;

export type BlendMode = (typeof BLEND_MODES)[number];

export const DEFAULT_LAYER_OPACITY = 100;
export const DEFAULT_BLEND_MODE: BlendMode = "normal";

export const BLEND_LABELS: Record<BlendMode, string> = {
  normal: s.blendNormal,
  multiply: s.blendMultiply,
  screen: s.blendScreen,
  overlay: s.blendOverlay,
  darken: s.blendDarken,
  lighten: s.blendLighten,
  "color-dodge": s.blendColorDodge,
  "color-burn": s.blendColorBurn,
  "hard-light": s.blendHardLight,
  "soft-light": s.blendSoftLight,
  difference: s.blendDifference,
};

export interface AutoEnhanceSettings {
  exposure: number;
  contrast: number;
  saturation: number;
}

export function autoEnhance(pixels: Pixels): AutoEnhanceSettings {
  const { data, width, height } = pixels;
  if (data.length !== width * height * 4) {
    throw new ToolError(s.noPixels);
  }
  const histogram = Array.from({ length: 256 }, () => 0);
  let count = 0;
  let chromaSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] ?? 0;
    if (alpha === 0) continue;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const bin = clamp(Math.round(luma), 0, 255);
    histogram[bin] = (histogram[bin] ?? 0) + 1;
    count += 1;
    chromaSum += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  }
  if (count === 0) return { exposure: 0, contrast: 0, saturation: 0 };
  let lumaSum = 0;
  for (const [bin, binCount] of histogram.entries()) {
    lumaSum += bin * binCount;
  }
  const mean = lumaSum / count / 255;
  const percentile = (share: number): number => {
    const target = count * share;
    let cumulative = 0;
    for (const [bin, binCount] of histogram.entries()) {
      cumulative += binCount;
      if (cumulative >= target) return bin / 255;
    }
    return 1;
  };
  const spread = percentile(0.98) - percentile(0.02);
  const meanChroma = chromaSum / count;
  const exposure =
    Math.abs(mean - 0.5) <= 0.04
      ? 0
      : clamp(Math.round(50 * Math.log2(0.5 / Math.max(mean, 0.02))), -50, 50);
  const contrast =
    Math.abs(0.85 - spread) <= 0.1 ? 0 : clamp(Math.round((0.85 - spread) * 80), -25, 40);
  const saturation =
    Math.abs(0.28 - meanChroma) <= 0.05
      ? 0
      : clamp(Math.round((0.28 - meanChroma) * 150), -20, 35);
  return { exposure, contrast, saturation };
}

export const FILTER_PRESETS: Record<FilterId, Adjustments> = {
  none: { ...DEFAULT_ADJUSTMENTS },
  mono: {
    ...DEFAULT_ADJUSTMENTS,
    saturation: -100,
    contrast: 12,
    sharpness: 12,
  },
  sepia: {
    ...DEFAULT_ADJUSTMENTS,
    saturation: -100,
    temperature: 38,
    tint: 8,
    brightness: 4,
    contrast: 6,
  },
  vivid: {
    ...DEFAULT_ADJUSTMENTS,
    saturation: 32,
    vibrance: 32,
    contrast: 14,
    sharpness: 10,
  },
  warm: {
    ...DEFAULT_ADJUSTMENTS,
    temperature: 38,
    saturation: 8,
    brightness: 3,
  },
  cool: {
    ...DEFAULT_ADJUSTMENTS,
    temperature: -38,
    tint: -6,
    saturation: 5,
  },
  fade: {
    ...DEFAULT_ADJUSTMENTS,
    contrast: -24,
    shadows: 28,
    highlights: -14,
    saturation: -20,
    brightness: 5,
  },
  "high-contrast": {
    ...DEFAULT_ADJUSTMENTS,
    contrast: 42,
    highlights: -8,
    shadows: -12,
    sharpness: 16,
  },
};

export function effectiveAdjustments(adjust: Adjustments, filter: FilterId): Adjustments {
  const preset = FILTER_PRESETS[filter];
  const result: Adjustments = { ...DEFAULT_ADJUSTMENTS };
  for (const key of ADJUSTMENT_KEYS) {
    const range = ADJUSTMENT_RANGES[key];
    const base = Number.isFinite(adjust[key]) ? adjust[key] : 0;
    result[key] = clamp(base + preset[key], range.min, range.max);
  }
  return result;
}

export function isNeutralAdjustments(adjust: Adjustments): boolean {
  for (const key of ADJUSTMENT_KEYS) {
    if (Math.abs(adjust[key]) > 0.0001) return false;
  }
  return true;
}

function clampByte(value: number): number {
  return value <= 0 ? 0 : value >= 255 ? 255 : Math.round(value);
}

/**
 * Applies Exposure, Highlights, Shadows, White balance, Saturation, Vibrance, Sharpness and
 * Vignette to straight RGBA pixels. Deterministic and DOM-free; returns new data and leaves the
 * input untouched. Adjustments and a filter preset are combined into one recipe first.
 */
export function applyAdjustments(
  pixels: Pixels,
  adjust: Adjustments,
  filter: FilterId = "none",
): Pixels {
  const { data, width, height } = pixels;
  if (data.length !== width * height * 4) {
    throw new ToolError(s.noPixels);
  }
  const out = new Uint8ClampedArray(data.length);
  out.set(data);
  const eff = effectiveAdjustments(adjust, filter);
  if (isNeutralAdjustments(eff)) return { data: out, width, height };

  const exposureFactor = 2 ** (eff.exposure / 50);
  const brightness = eff.brightness * 1.1;
  const contrast = 1 + eff.contrast / 100;
  const highlights = eff.highlights / 100;
  const shadows = eff.shadows / 100;
  const saturation = 1 + eff.saturation / 100;
  const vibrance = eff.vibrance / 100;
  const temperature = eff.temperature / 100;
  const tint = eff.tint / 100;
  const gainR = 1 + temperature * 0.28 + tint * 0.12;
  const gainG = 1 - tint * 0.16;
  const gainB = 1 - temperature * 0.28 + tint * 0.12;
  const vignette = eff.vignette / 100;
  const halfW = width / 2;
  const halfH = height / 2;

  for (let y = 0; y < height; y += 1) {
    const ny = halfH > 0 ? (y + 0.5 - halfH) / halfH : 0;
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const alpha = data[i + 3] ?? 0;
      if (alpha === 0) continue;
      let r = (data[i] ?? 0) * exposureFactor;
      let g = (data[i + 1] ?? 0) * exposureFactor;
      let b = (data[i + 2] ?? 0) * exposureFactor;

      r += brightness;
      g += brightness;
      b += brightness;

      r = (r - 128) * contrast + 128;
      g = (g - 128) * contrast + 128;
      b = (b - 128) * contrast + 128;

      let lumaValue = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const tone = clamp(lumaValue / 255, 0, 1);
      const shadowWeight = (1 - tone) * (1 - tone);
      const highlightWeight = tone * tone;
      const toneShift = shadows * 70 * shadowWeight + highlights * 70 * highlightWeight;
      r += toneShift;
      g += toneShift;
      b += toneShift;

      lumaValue = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = lumaValue + (r - lumaValue) * saturation;
      g = lumaValue + (g - lumaValue) * saturation;
      b = lumaValue + (b - lumaValue) * saturation;

      const hi = Math.max(r, g, b);
      const lo = Math.min(r, g, b);
      const chroma = clamp((hi - lo) / 255, 0, 1);
      const boost = 1 + vibrance * (1 - chroma) * 0.9;
      lumaValue = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = lumaValue + (r - lumaValue) * boost;
      g = lumaValue + (g - lumaValue) * boost;
      b = lumaValue + (b - lumaValue) * boost;

      r *= gainR;
      g *= gainG;
      b *= gainB;

      if (vignette > 0) {
        const nx = halfW > 0 ? (x + 0.5 - halfW) / halfW : 0;
        const distance = Math.sqrt((nx * nx + ny * ny) / 2);
        const t = clamp((distance - 0.35) / 0.65, 0, 1);
        const ease = t * t * (3 - 2 * t);
        const factor = 1 - vignette * 0.85 * ease;
        r *= factor;
        g *= factor;
        b *= factor;
      }

      out[i] = clampByte(r);
      out[i + 1] = clampByte(g);
      out[i + 2] = clampByte(b);
      out[i + 3] = alpha;
    }
  }

  const sharpness = eff.sharpness / 100;
  if (sharpness > 0 && width > 0 && height > 0) {
    const source = new Uint8ClampedArray(out);
    const amount = sharpness * 1.2;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        if ((source[i + 3] ?? 0) === 0) continue;
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          const ny = clamp(y + dy, 0, height - 1);
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = clamp(x + dx, 0, width - 1);
            const j = (ny * width + nx) * 4;
            sumR += source[j] ?? 0;
            sumG += source[j + 1] ?? 0;
            sumB += source[j + 2] ?? 0;
            count += 1;
          }
        }
        if (count === 0) continue;
        const avgR = sumR / count;
        const avgG = sumG / count;
        const avgB = sumB / count;
        out[i] = clampByte((source[i] ?? 0) + ((source[i] ?? 0) - avgR) * amount);
        out[i + 1] = clampByte((source[i + 1] ?? 0) + ((source[i + 1] ?? 0) - avgG) * amount);
        out[i + 2] = clampByte((source[i + 2] ?? 0) + ((source[i + 2] ?? 0) - avgB) * amount);
      }
    }
  }

  return { data: out, width, height };
}

/* -------------------------------------------------------------------------- */
/* Layers                                                                     */
/* -------------------------------------------------------------------------- */

export type TextWeight = 400 | 500 | 700;

export interface TextLayer {
  id: number;
  kind: "text";
  visible: boolean;
  opacity: number;
  blendMode: BlendMode;
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  weight: TextWeight;
}

export interface BoxLayer {
  id: number;
  kind: "rect" | "ellipse";
  visible: boolean;
  opacity: number;
  blendMode: BlendMode;
  x: number;
  y: number;
  width: number;
  height: number;
  stroke: string;
  fill: string | null;
  strokeWidth: number;
}

export interface LineLayer {
  id: number;
  kind: "line" | "arrow";
  visible: boolean;
  opacity: number;
  blendMode: BlendMode;
  from: Point;
  to: Point;
  stroke: string;
  strokeWidth: number;
}

export interface Stroke {
  kind: "brush" | "eraser";
  color: string;
  width: number;
  points: readonly Point[];
}

export interface PaintLayer {
  id: number;
  kind: "paint";
  visible: boolean;
  opacity: number;
  blendMode: BlendMode;
  strokes: readonly Stroke[];
}

export interface ImageLayer {
  id: number;
  kind: "image";
  visible: boolean;
  opacity: number;
  blendMode: BlendMode;
  x: number;
  y: number;
  width: number;
  height: number;
  src: string;
  prompt: string;
}

export type Layer = TextLayer | BoxLayer | LineLayer | PaintLayer | ImageLayer;
export type LayerKind = Layer["kind"];
export type LayerHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "from" | "to";

export const BOX_HANDLES: readonly LayerHandle[] = [
  "nw",
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
];
export const LINE_HANDLES: readonly LayerHandle[] = ["from", "to"];

export function textWidth(text: string, size: number, weight: TextWeight): number {
  const factor = weight >= 700 ? 0.64 : weight >= 500 ? 0.6 : 0.56;
  let units = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    units += code > 0x2e80 ? 1 : ch === " " ? 0.3 : 0.6;
  }
  return Math.max(1, units * size * (factor / 0.6));
}

export function textHeight(size: number): number {
  return Math.max(1, size * 1.2);
}

export function layerKindText(layer: Layer): string {
  switch (layer.kind) {
    case "text":
      return s.layerKindText;
    case "rect":
      return s.layerKindRect;
    case "ellipse":
      return s.layerKindEllipse;
    case "arrow":
      return s.layerKindArrow;
    case "line":
      return s.layerKindLine;
    case "paint":
      return s.layerKindPaint;
    case "image":
      return s.layerKindImage;
  }
}

export function layerSummary(layer: Layer): string {
  if (layer.kind === "text") {
    const trimmed = layer.text.trim();
    return s.layerTextSummary(trimmed.length > 28 ? `${trimmed.slice(0, 28)}…` : trimmed);
  }
  if (layer.kind === "image") {
    const trimmed = layer.prompt.trim();
    return s.layerImageSummary(trimmed.length > 28 ? `${trimmed.slice(0, 28)}…` : trimmed);
  }
  if (layer.kind === "paint") {
    return layer.strokes.length === 0 ? s.paintEmpty : s.layerPaintSummary(layer.strokes.length);
  }
  return "";
}

export function layerBounds(layer: Layer): Rect {
  switch (layer.kind) {
    case "text":
      return {
        x: layer.x,
        y: layer.y,
        width: textWidth(layer.text, layer.size, layer.weight),
        height: textHeight(layer.size),
      };
    case "rect":
    case "ellipse":
    case "image":
      return {
        x: Math.min(layer.x, layer.x + layer.width),
        y: Math.min(layer.y, layer.y + layer.height),
        width: Math.max(1, Math.abs(layer.width)),
        height: Math.max(1, Math.abs(layer.height)),
      };
    case "line":
    case "arrow": {
      const minX = Math.min(layer.from.x, layer.to.x);
      const maxX = Math.max(layer.from.x, layer.to.x);
      const minY = Math.min(layer.from.y, layer.to.y);
      const maxY = Math.max(layer.from.y, layer.to.y);
      return {
        x: minX,
        y: minY,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
      };
    }
    case "paint": {
      let minX = Number.POSITIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;
      let hasPoint = false;
      for (const stroke of layer.strokes) {
        const pad = stroke.width / 2;
        for (const point of stroke.points) {
          hasPoint = true;
          minX = Math.min(minX, point.x - pad);
          minY = Math.min(minY, point.y - pad);
          maxX = Math.max(maxX, point.x + pad);
          maxY = Math.max(maxY, point.y + pad);
        }
      }
      if (!hasPoint) return { x: 0, y: 0, width: 1, height: 1 };
      return {
        x: minX,
        y: minY,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
      };
    }
  }
}

export function handlesFor(layer: Layer): readonly LayerHandle[] {
  if (layer.kind === "rect" || layer.kind === "ellipse" || layer.kind === "image") {
    return BOX_HANDLES;
  }
  if (layer.kind === "line" || layer.kind === "arrow") return LINE_HANDLES;
  return [];
}

export function handlePosition(layer: Layer, handle: LayerHandle): Point {
  if (layer.kind === "line" || layer.kind === "arrow") {
    return handle === "from" ? layer.from : layer.to;
  }
  if (layer.kind === "rect" || layer.kind === "ellipse" || layer.kind === "image") {
    const bounds = layerBounds(layer);
    const west = handle.includes("w");
    const east = handle.includes("e");
    const north = handle.includes("n");
    const south = handle.includes("s");
    return {
      x: west ? bounds.x : east ? bounds.x + bounds.width : bounds.x + bounds.width / 2,
      y: north ? bounds.y : south ? bounds.y + bounds.height : bounds.y + bounds.height / 2,
    };
  }
  const bounds = layerBounds(layer);
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
}

function distanceToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq, 0, 1);
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
}

function strokeHit(stroke: Stroke, point: Point, tolerance: number): boolean {
  const reach = stroke.width / 2 + tolerance;
  if (stroke.points.length === 0) return false;
  if (stroke.points.length === 1) {
    const only = stroke.points[0];
    return only ? Math.hypot(point.x - only.x, point.y - only.y) <= reach : false;
  }
  for (let i = 1; i < stroke.points.length; i += 1) {
    const a = stroke.points[i - 1];
    const b = stroke.points[i];
    if (a && b && distanceToSegment(point, a, b) <= reach) return true;
  }
  return false;
}

export function layerContains(layer: Layer, point: Point, tolerance: number): boolean {
  if (!layer.visible) return false;
  if (layer.kind === "line" || layer.kind === "arrow") {
    return distanceToSegment(point, layer.from, layer.to) <= layer.strokeWidth / 2 + tolerance;
  }
  if (layer.kind === "paint") {
    for (const stroke of layer.strokes) {
      if (strokeHit(stroke, point, tolerance)) return true;
    }
    return false;
  }
  const bounds = layerBounds(layer);
  if (layer.kind === "ellipse") {
    const rx = bounds.width / 2 + tolerance;
    const ry = bounds.height / 2 + tolerance;
    if (rx <= 0 || ry <= 0) return false;
    const cx = bounds.x + bounds.width / 2;
    const cy = bounds.y + bounds.height / 2;
    const dx = (point.x - cx) / rx;
    const dy = (point.y - cy) / ry;
    return dx * dx + dy * dy <= 1;
  }
  return (
    point.x >= bounds.x - tolerance &&
    point.x <= bounds.x + bounds.width + tolerance &&
    point.y >= bounds.y - tolerance &&
    point.y <= bounds.y + bounds.height + tolerance
  );
}

export function hitLayer(
  layers: readonly Layer[],
  point: Point,
  tolerance: number,
): Layer | null {
  for (let i = layers.length - 1; i >= 0; i -= 1) {
    const layer = layers[i];
    if (layer && layerContains(layer, point, tolerance)) return layer;
  }
  return null;
}

export function replaceLayer(layers: readonly Layer[], next: Layer): readonly Layer[] {
  const index = layers.findIndex((layer) => layer.id === next.id);
  if (index === -1) return [...layers, next];
  const copy = [...layers];
  copy[index] = next;
  return copy;
}

export function removeLayer(layers: readonly Layer[], id: number): readonly Layer[] {
  return layers.filter((layer) => layer.id !== id);
}

export function reorderLayer(
  layers: readonly Layer[],
  id: number,
  direction: -1 | 1,
): readonly Layer[] {
  const index = layers.findIndex((layer) => layer.id === id);
  if (index === -1) return layers;
  const target = index + direction;
  if (target < 0 || target >= layers.length) return layers;
  const copy = [...layers];
  const current = copy[index];
  const other = copy[target];
  if (!current || !other) return layers;
  copy[index] = other;
  copy[target] = current;
  return copy;
}

export function toggleLayerVisible(layers: readonly Layer[], id: number): readonly Layer[] {
  const found = layers.find((layer) => layer.id === id);
  if (!found) return layers;
  return replaceLayer(layers, { ...found, visible: !found.visible });
}

export function nextLayerId(layers: readonly Layer[]): number {
  let max = 0;
  for (const layer of layers) max = Math.max(max, layer.id);
  return max + 1;
}

export function duplicateLayer(layers: readonly Layer[], id: number): readonly Layer[] {
  const index = layers.findIndex((layer) => layer.id === id);
  if (index === -1) return layers;
  const original = layers[index];
  if (!original) return layers;
  const copy: Layer = { ...original, id: nextLayerId(layers) };
  const next = [...layers];
  next.splice(index + 1, 0, copy);
  return next;
}

export function moveLayerTo(
  layers: readonly Layer[],
  id: number,
  targetIndex: number,
): readonly Layer[] {
  const index = layers.findIndex((layer) => layer.id === id);
  if (index === -1) return layers;
  const last = layers.length - 1;
  const target = clamp(Math.round(targetIndex), 0, last);
  if (target === index) return layers;
  const next = [...layers];
  const [item] = next.splice(index, 1);
  if (!item) return layers;
  next.splice(target, 0, item);
  return next;
}

function mapPoints(points: readonly Point[], map: (point: Point) => Point): Point[] {
  return points.map(map);
}

export function moveLayer(layer: Layer, dx: number, dy: number): Layer {
  switch (layer.kind) {
    case "text":
      return { ...layer, x: layer.x + dx, y: layer.y + dy };
    case "rect":
    case "ellipse":
    case "image":
      return { ...layer, x: layer.x + dx, y: layer.y + dy };
    case "line":
    case "arrow":
      return {
        ...layer,
        from: { x: layer.from.x + dx, y: layer.from.y + dy },
        to: { x: layer.to.x + dx, y: layer.to.y + dy },
      };
    case "paint":
      return {
        ...layer,
        strokes: layer.strokes.map((stroke) => ({
          ...stroke,
          points: mapPoints(stroke.points, (point) => ({ x: point.x + dx, y: point.y + dy })),
        })),
      };
  }
}

export function resizeLayer(layer: Layer, handle: LayerHandle, point: Point): Layer {
  if (layer.kind === "line" || layer.kind === "arrow") {
    if (handle === "from") return { ...layer, from: { x: point.x, y: point.y } };
    if (handle === "to") return { ...layer, to: { x: point.x, y: point.y } };
    return layer;
  }
  if (layer.kind !== "rect" && layer.kind !== "ellipse" && layer.kind !== "image") return layer;
  const bounds = layerBounds(layer);
  const minSize = 4;
  const west = handle.includes("w");
  const east = handle.includes("e");
  const north = handle.includes("n");
  const south = handle.includes("s");
  const right = bounds.x + bounds.width;
  const bottom = bounds.y + bounds.height;
  const left = west ? Math.min(point.x, right - minSize) : bounds.x;
  const nextRight = east ? Math.max(point.x, bounds.x + minSize) : right;
  const top = north ? Math.min(point.y, bottom - minSize) : bounds.y;
  const nextBottom = south ? Math.max(point.y, bounds.y + minSize) : bottom;
  return {
    ...layer,
    x: left,
    y: top,
    width: Math.max(minSize, nextRight - left),
    height: Math.max(minSize, nextBottom - top),
  };
}

export function appendStroke(
  layers: readonly Layer[],
  layerId: number,
  stroke: Stroke,
): readonly Layer[] {
  const layer = layers.find((item) => item.id === layerId);
  if (!layer || layer.kind !== "paint") return layers;
  return replaceLayer(layers, { ...layer, strokes: [...layer.strokes, stroke] });
}

export function scalePoint(point: Point, sx: number, sy: number): Point {
  return { x: point.x * sx, y: point.y * sy };
}

export function scaleLayer(layer: Layer, sx: number, sy: number): Layer {
  const scalar = (sx + sy) / 2;
  switch (layer.kind) {
    case "text":
      return {
        ...layer,
        x: Math.round(layer.x * sx),
        y: Math.round(layer.y * sy),
        size: Math.max(1, Math.round(layer.size * scalar)),
      };
    case "rect":
    case "ellipse":
      return {
        ...layer,
        x: Math.round(layer.x * sx),
        y: Math.round(layer.y * sy),
        width: Math.max(1, Math.round(layer.width * sx)),
        height: Math.max(1, Math.round(layer.height * sy)),
        strokeWidth: Math.max(1, Math.round(layer.strokeWidth * scalar)),
      };
    case "image":
      return {
        ...layer,
        x: Math.round(layer.x * sx),
        y: Math.round(layer.y * sy),
        width: Math.max(1, Math.round(layer.width * sx)),
        height: Math.max(1, Math.round(layer.height * sy)),
      };
    case "line":
    case "arrow":
      return {
        ...layer,
        from: scalePoint(layer.from, sx, sy),
        to: scalePoint(layer.to, sx, sy),
        strokeWidth: Math.max(1, Math.round(layer.strokeWidth * scalar)),
      };
    case "paint":
      return {
        ...layer,
        strokes: layer.strokes.map((stroke) => ({
          ...stroke,
          width: Math.max(1, Math.round(stroke.width * scalar)),
          points: mapPoints(stroke.points, (point) => scalePoint(point, sx, sy)),
        })),
      };
  }
}

export function replaceStroke(
  layers: readonly Layer[],
  layerId: number,
  strokeIndex: number,
  stroke: Stroke,
): readonly Layer[] {
  const layer = layers.find((item) => item.id === layerId);
  if (!layer || layer.kind !== "paint") return layers;
  const strokes = [...layer.strokes];
  strokes[strokeIndex] = stroke;
  return replaceLayer(layers, { ...layer, strokes });
}

export function clearPaint(layers: readonly Layer[], id: number): readonly Layer[] {
  const found = layers.find((layer) => layer.id === id);
  if (!found || found.kind !== "paint") return layers;
  return replaceLayer(layers, { ...found, strokes: [] });
}

/* -------------------------------------------------------------------------- */
/* Crop, geometry and documents                                               */
/* -------------------------------------------------------------------------- */

export type QuarterTurns = 0 | 1 | 2 | 3;

export interface Geometry {
  quarters: QuarterTurns;
  flipH: boolean;
  flipV: boolean;
}

export const UPRIGHT: Geometry = { quarters: 0, flipH: false, flipV: false };

export interface DocScale {
  x: number;
  y: number;
}

export interface PhotoDoc {
  source: Size;
  geometry: Geometry;
  crop: Rect;
  straighten: number;
  scale: DocScale;
  adjust: Adjustments;
  filter: FilterId;
  layers: readonly Layer[];
}

export const CROP_ASPECTS = ["free", "1:1", "4:3", "16:9", "9:16"] as const;
export type CropAspect = (typeof CROP_ASPECTS)[number];

export function aspectRatioOf(aspect: CropAspect): number | null {
  switch (aspect) {
    case "free":
      return null;
    case "1:1":
      return 1;
    case "4:3":
      return 4 / 3;
    case "16:9":
      return 16 / 9;
    case "9:16":
      return 9 / 16;
  }
}

export type ToolId =
  | "select"
  | "crop"
  | "adjust"
  | "filters"
  | "text"
  | "rect"
  | "ellipse"
  | "arrow"
  | "line"
  | "brush"
  | "eraser"
  | "layers";

export function orientedSize(source: Size, geometry: Geometry): Size {
  return geometry.quarters % 2 === 1
    ? { width: source.height, height: source.width }
    : { width: source.width, height: source.height };
}

export function fullCrop(source: Size, geometry: Geometry): Rect {
  const bounds = orientedSize(source, geometry);
  return { x: 0, y: 0, width: bounds.width, height: bounds.height };
}

export function clampCrop(rect: Rect, bounds: Size): Rect {
  const width = clamp(
    Number.isFinite(rect.width) ? rect.width : bounds.width,
    1,
    Math.max(1, bounds.width),
  );
  const height = clamp(
    Number.isFinite(rect.height) ? rect.height : bounds.height,
    1,
    Math.max(1, bounds.height),
  );
  const x = clamp(
    Number.isFinite(rect.x) ? rect.x : 0,
    0,
    Math.max(0, bounds.width - width),
  );
  const y = clamp(
    Number.isFinite(rect.y) ? rect.y : 0,
    0,
    Math.max(0, bounds.height - height),
  );
  return { x, y, width, height };
}

export function fitAspectCrop(bounds: Size, ratio: number | null): Rect {
  if (ratio === null || !(ratio > 0) || !Number.isFinite(ratio)) {
    return { x: 0, y: 0, width: bounds.width, height: bounds.height };
  }
  let width = bounds.width;
  let height = bounds.height;
  if (bounds.width / bounds.height > ratio) {
    width = bounds.height * ratio;
  } else {
    height = bounds.width / ratio;
  }
  width = clamp(Math.round(width), 1, bounds.width);
  height = clamp(Math.round(height), 1, bounds.height);
  return {
    x: Math.round((bounds.width - width) / 2),
    y: Math.round((bounds.height - height) / 2),
    width,
    height,
  };
}

export function moveCrop(rect: Rect, dx: number, dy: number, bounds: Size): Rect {
  const current = clampCrop(rect, bounds);
  return clampCrop({ ...current, x: current.x + dx, y: current.y + dy }, bounds);
}

export type CropField = "x" | "y" | "width" | "height";

export function cropWithField(
  rect: Rect,
  field: CropField,
  value: number,
  bounds: Size,
  ratio: number | null,
): Rect {
  const current = clampCrop(rect, bounds);
  if (!Number.isFinite(value)) return current;
  if (field === "x") return clampCrop({ ...current, x: value }, bounds);
  if (field === "y") return clampCrop({ ...current, y: value }, bounds);
  if (ratio === null || !(ratio > 0)) {
    return clampCrop(
      field === "width"
        ? { ...current, width: clamp(value, 1, bounds.width) }
        : { ...current, height: clamp(value, 1, bounds.height) },
      bounds,
    );
  }
  if (field === "width") {
    const maxWidth = Math.min(bounds.width, bounds.height * ratio);
    const width = clamp(value, 1, maxWidth);
    return clampCrop({ ...current, width, height: width / ratio }, bounds);
  }
  const maxHeight = Math.min(bounds.height, bounds.width / ratio);
  const height = clamp(value, 1, maxHeight);
  return clampCrop({ ...current, width: height * ratio, height }, bounds);
}

export type CropHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export const CROP_HANDLES: readonly CropHandle[] = [
  "nw",
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
];

export function resizeCrop(
  rect: Rect,
  handle: CropHandle,
  point: Point,
  bounds: Size,
  ratio: number | null,
): Rect {
  const current = clampCrop(rect, bounds);
  const min = Math.min(8, bounds.width, bounds.height);
  const left = current.x;
  const top = current.y;
  const right = current.x + current.width;
  const bottom = current.y + current.height;
  const west = handle.includes("w");
  const east = handle.includes("e");
  const north = handle.includes("n");
  const south = handle.includes("s");

  if (ratio !== null && ratio > 0 && Number.isFinite(ratio)) {
    if ((west || east) && (north || south)) {
      const anchorX = west ? right : left;
      const anchorY = north ? bottom : top;
      const roomX = west ? anchorX : bounds.width - anchorX;
      const roomY = north ? anchorY : bounds.height - anchorY;
      let width = Math.max(min, Math.abs(point.x - anchorX));
      let height = Math.max(min, Math.abs(point.y - anchorY));
      if (width / height > ratio) height = width / ratio;
      else width = height * ratio;
      if (width > roomX) {
        width = roomX;
        height = width / ratio;
      }
      if (height > roomY) {
        height = roomY;
        width = height * ratio;
      }
      return clampCrop(
        {
          x: west ? anchorX - width : anchorX,
          y: north ? anchorY - height : anchorY,
          width: Math.max(min, width),
          height: Math.max(min, height),
        },
        bounds,
      );
    }
    if (west || east) {
      const anchorX = west ? right : left;
      const maxWidth = Math.min(bounds.width, bounds.height * ratio);
      const width = clamp(Math.abs(point.x - anchorX), min, maxWidth);
      const height = width / ratio;
      const centerY = (top + bottom) / 2;
      const y = clamp(centerY - height / 2, 0, bounds.height - height);
      return clampCrop(
        { x: west ? anchorX - width : anchorX, y, width, height },
        bounds,
      );
    }
    const anchorY = north ? bottom : top;
    const maxHeight = Math.min(bounds.height, bounds.width / ratio);
    const height = clamp(Math.abs(point.y - anchorY), min, maxHeight);
    const width = height * ratio;
    const centerX = (left + right) / 2;
    const x = clamp(centerX - width / 2, 0, bounds.width - width);
    return clampCrop(
      { x, y: north ? anchorY - height : anchorY, width, height },
      bounds,
    );
  }

  const nextLeft = west ? clamp(point.x, 0, right - min) : left;
  const nextRight = east ? clamp(point.x, left + min, bounds.width) : right;
  const nextTop = north ? clamp(point.y, 0, bottom - min) : top;
  const nextBottom = south ? clamp(point.y, top + min, bounds.height) : bottom;
  return clampCrop(
    {
      x: nextLeft,
      y: nextTop,
      width: Math.max(min, nextRight - nextLeft),
      height: Math.max(min, nextBottom - nextTop),
    },
    bounds,
  );
}

export function cropHandlePoint(rect: Rect, handle: CropHandle): Point {
  const west = handle.includes("w");
  const east = handle.includes("e");
  const north = handle.includes("n");
  const south = handle.includes("s");
  return {
    x: west ? rect.x : east ? rect.x + rect.width : rect.x + rect.width / 2,
    y: north ? rect.y : south ? rect.y + rect.height : rect.y + rect.height / 2,
  };
}

export function initialDoc(source: Size): PhotoDoc {
  return {
    source: { width: source.width, height: source.height },
    geometry: UPRIGHT,
    crop: fullCrop(source, UPRIGHT),
    straighten: 0,
    scale: { x: 1, y: 1 },
    adjust: { ...DEFAULT_ADJUSTMENTS },
    filter: "none",
    layers: [],
  };
}

export function outputSize(doc: PhotoDoc): Size {
  return {
    width: Math.max(1, Math.round(doc.crop.width * doc.scale.x)),
    height: Math.max(1, Math.round(doc.crop.height * doc.scale.y)),
  };
}

export const MAX_RESIZE_SIDE = MAX_SIDE;

export function resizeDocument(doc: PhotoDoc, width: number, height: number): PhotoDoc {
  const current = outputSize(doc);
  const targetW = clamp(Math.round(width), 1, MAX_RESIZE_SIDE);
  const targetH = clamp(Math.round(height), 1, MAX_RESIZE_SIDE);
  const sx = targetW / Math.max(1, current.width);
  const sy = targetH / Math.max(1, current.height);
  return {
    ...doc,
    scale: { x: doc.scale.x * sx, y: doc.scale.y * sy },
    layers: doc.layers.map((layer) => scaleLayer(layer, sx, sy)),
  };
}

export function resetCrop(doc: PhotoDoc, source: Size): PhotoDoc {
  return { ...doc, crop: fullCrop(source, doc.geometry), straighten: 0 };
}

function nextQuarter(quarters: QuarterTurns): QuarterTurns {
  switch (quarters) {
    case 0:
      return 1;
    case 1:
      return 2;
    case 2:
      return 3;
    case 3:
      return 0;
  }
}

function previousQuarter(quarters: QuarterTurns): QuarterTurns {
  switch (quarters) {
    case 0:
      return 3;
    case 1:
      return 0;
    case 2:
      return 1;
    case 3:
      return 2;
  }
}

function rotatePointCW(point: Point, size: Size): Point {
  return { x: size.height - point.y, y: point.x };
}

function rotatePointCCW(point: Point, size: Size): Point {
  return { x: point.y, y: size.width - point.x };
}

function rotateRectCW(rect: Rect, size: Size): Rect {
  return {
    x: size.height - (rect.y + rect.height),
    y: rect.x,
    width: rect.height,
    height: rect.width,
  };
}

function rotateRectCCW(rect: Rect, size: Size): Rect {
  return {
    x: rect.y,
    y: size.width - (rect.x + rect.width),
    width: rect.height,
    height: rect.width,
  };
}

function rotateLayer(layer: Layer, oldSize: Size, direction: "cw" | "ccw"): Layer {
  const point = (p: Point): Point =>
    direction === "cw" ? rotatePointCW(p, oldSize) : rotatePointCCW(p, oldSize);
  const rotateRect = (rect: Rect): Rect =>
    direction === "cw" ? rotateRectCW(rect, oldSize) : rotateRectCCW(rect, oldSize);
  switch (layer.kind) {
    case "text": {
      const moved = point({ x: layer.x, y: layer.y });
      return { ...layer, x: moved.x, y: moved.y };
    }
    case "rect":
    case "ellipse":
    case "image": {
      const rect = rotateRect(layer);
      return { ...layer, ...rect };
    }
    case "line":
    case "arrow":
      return { ...layer, from: point(layer.from), to: point(layer.to) };
    case "paint":
      return {
        ...layer,
        strokes: layer.strokes.map((stroke) => ({
          ...stroke,
          points: mapPoints(stroke.points, point),
        })),
      };
  }
}

function flipPointH(point: Point, size: Size): Point {
  return { x: size.width - point.x, y: point.y };
}

function flipPointV(point: Point, size: Size): Point {
  return { x: point.x, y: size.height - point.y };
}

function flipRectH(rect: Rect, size: Size): Rect {
  return { ...rect, x: size.width - (rect.x + rect.width) };
}

function flipRectV(rect: Rect, size: Size): Rect {
  return { ...rect, y: size.height - (rect.y + rect.height) };
}

function flipLayer(layer: Layer, oldSize: Size, axis: "h" | "v"): Layer {
  const point = (p: Point): Point =>
    axis === "h" ? flipPointH(p, oldSize) : flipPointV(p, oldSize);
  const flipRect = (rect: Rect): Rect =>
    axis === "h" ? flipRectH(rect, oldSize) : flipRectV(rect, oldSize);
  switch (layer.kind) {
    case "text": {
      if (axis === "h") {
        const width = textWidth(layer.text, layer.size, layer.weight);
        return { ...layer, x: oldSize.width - layer.x - width };
      }
      const height = textHeight(layer.size);
      return { ...layer, y: oldSize.height - layer.y - height };
    }
    case "rect":
    case "ellipse":
    case "image":
      return { ...layer, ...flipRect(layer) };
    case "line":
    case "arrow":
      return { ...layer, from: point(layer.from), to: point(layer.to) };
    case "paint":
      return {
        ...layer,
        strokes: layer.strokes.map((stroke) => ({
          ...stroke,
          points: mapPoints(stroke.points, point),
        })),
      };
  }
}

export function rotateDocument(doc: PhotoDoc, source: Size, direction: "cw" | "ccw"): PhotoDoc {
  const bounds = orientedSize(source, doc.geometry);
  const out = outputSize(doc);
  const quarters =
    direction === "cw" ? nextQuarter(doc.geometry.quarters) : previousQuarter(doc.geometry.quarters);
  const geometry: Geometry = { ...doc.geometry, quarters };
  const crop = direction === "cw" ? rotateRectCW(doc.crop, bounds) : rotateRectCCW(doc.crop, bounds);
  const layers = doc.layers.map((layer) => rotateLayer(layer, out, direction));
  return {
    ...doc,
    geometry,
    crop: clampCrop(crop, orientedSize(source, geometry)),
    scale: { x: doc.scale.y, y: doc.scale.x },
    layers,
  };
}

export function flipDocument(doc: PhotoDoc, source: Size, axis: "h" | "v"): PhotoDoc {
  const bounds = orientedSize(source, doc.geometry);
  const out = outputSize(doc);
  const own = doc.geometry.quarters % 2 === 1 ? (axis === "h" ? "v" : "h") : axis;
  const geometry: Geometry =
    own === "h"
      ? { ...doc.geometry, flipH: !doc.geometry.flipH }
      : { ...doc.geometry, flipV: !doc.geometry.flipV };
  const crop = axis === "h" ? flipRectH(doc.crop, bounds) : flipRectV(doc.crop, bounds);
  const layers = doc.layers.map((layer) => flipLayer(layer, out, axis));
  const straighten = doc.straighten === 0 ? 0 : -doc.straighten;
  return { ...doc, geometry, crop: clampCrop(crop, bounds), straighten, layers };
}

/* -------------------------------------------------------------------------- */
/* History                                                                    */
/* -------------------------------------------------------------------------- */

export interface History {
  past: readonly PhotoDoc[];
  present: PhotoDoc;
  future: readonly PhotoDoc[];
  pastLabels: readonly string[];
  presentLabel: string;
  futureLabels: readonly string[];
}

export interface HistoryEntry {
  label: string;
  index: number;
  current: boolean;
  future: boolean;
}

export const HISTORY_LIMIT = 100;

export function initialHistory(doc: PhotoDoc, label: string = s.historyOriginal): History {
  return {
    past: [],
    present: doc,
    future: [],
    pastLabels: [],
    presentLabel: label,
    futureLabels: [],
  };
}

function sameDoc(a: PhotoDoc, b: PhotoDoc): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function commitDoc(
  history: History,
  next: PhotoDoc,
  label: string = s.historyEdit,
): History {
  if (sameDoc(history.present, next)) return history;
  const past = [...history.past, history.present];
  const pastLabels = [...history.pastLabels, history.presentLabel];
  return {
    past: past.length > HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT) : past,
    present: next,
    future: [],
    pastLabels:
      pastLabels.length > HISTORY_LIMIT
        ? pastLabels.slice(pastLabels.length - HISTORY_LIMIT)
        : pastLabels,
    presentLabel: label,
    futureLabels: [],
  };
}

export function amendDoc(history: History, next: PhotoDoc, label?: string): History {
  if (sameDoc(history.present, next)) return history;
  return {
    past: history.past,
    present: next,
    future: history.future,
    pastLabels: history.pastLabels,
    presentLabel: label ?? history.presentLabel,
    futureLabels: history.futureLabels,
  };
}

export function canUndo(history: History): boolean {
  return history.past.length > 0;
}

export function canRedo(history: History): boolean {
  return history.future.length > 0;
}

export function undoDoc(history: History): History {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    pastLabels: history.pastLabels.slice(0, -1),
    presentLabel: history.pastLabels.at(-1) ?? s.historyEdit,
    futureLabels: [history.presentLabel, ...history.futureLabels],
  };
}

export function redoDoc(history: History): History {
  const next = history.future[0];
  if (!next) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
    pastLabels: [...history.pastLabels, history.presentLabel],
    presentLabel: history.futureLabels[0] ?? s.historyEdit,
    futureLabels: history.futureLabels.slice(1),
  };
}

export function jumpToHistory(history: History, index: number): History {
  const current = history.past.length;
  const total = current + 1 + history.future.length;
  if (!Number.isInteger(index) || index < 0 || index >= total || index === current) {
    return history;
  }
  const docs = [...history.past, history.present, ...history.future];
  const labels = [...history.pastLabels, history.presentLabel, ...history.futureLabels];
  const present = docs[index];
  if (!present) return history;
  const nextPast = docs.slice(0, index);
  const nextPastLabels = labels.slice(0, index);
  while (nextPast.length > HISTORY_LIMIT) {
    nextPast.shift();
    nextPastLabels.shift();
  }
  return {
    past: nextPast,
    present,
    future: docs.slice(index + 1),
    pastLabels: nextPastLabels,
    presentLabel: labels[index] ?? s.historyEdit,
    futureLabels: labels.slice(index + 1),
  };
}

export function historyEntries(history: History): HistoryEntry[] {
  const labels = [...history.pastLabels, history.presentLabel, ...history.futureLabels];
  const current = history.past.length;
  return labels.map((label, index) => ({
    label,
    index,
    current: index === current,
    future: index > current,
  }));
}

function addedLayerLabel(layer: Layer): string {
  if (layer.kind === "text") return s.historyAddText;
  if (layer.kind === "paint") return s.historyAddPaint;
  if (layer.kind === "image") return s.historyAiEdit;
  return s.historyAddMark;
}

export function describeDocChange(before: PhotoDoc, after: PhotoDoc): string {
  for (const key of ADJUSTMENT_KEYS) {
    if (before.adjust[key] !== after.adjust[key]) {
      return s.historyAdjust(ADJUSTMENT_LABELS[key], after.adjust[key]);
    }
  }
  if (before.filter !== after.filter) {
    return s.historyFilter(FILTER_LABELS[after.filter]);
  }
  if (before.straighten !== after.straighten) {
    return s.historyStraighten(after.straighten);
  }
  if (
    before.crop.x !== after.crop.x ||
    before.crop.y !== after.crop.y ||
    before.crop.width !== after.crop.width ||
    before.crop.height !== after.crop.height
  ) {
    return s.historyCrop;
  }
  if (before.geometry.quarters !== after.geometry.quarters) return s.historyRotate;
  if (
    before.geometry.flipH !== after.geometry.flipH ||
    before.geometry.flipV !== after.geometry.flipV
  ) {
    return s.historyFlip;
  }
  if (before.scale.x !== after.scale.x || before.scale.y !== after.scale.y) {
    const size = outputSize(after);
    return s.historyResize(size.width, size.height);
  }
  if (after.layers.length !== before.layers.length) {
    if (after.layers.length > before.layers.length) {
      const added = after.layers.find(
        (layer) => !before.layers.some((previous) => previous.id === layer.id),
      );
      return added ? addedLayerLabel(added) : s.historyEdit;
    }
    return s.historyDeleteLayer;
  }
  if (
    before.layers.some((layer, index) => after.layers[index]?.id !== layer.id)
  ) {
    return s.historyReorderLayer;
  }
  for (let index = 0; index < before.layers.length; index += 1) {
    const previous = before.layers[index];
    const next = after.layers[index];
    if (!previous || !next || previous === next) continue;
    if (previous.opacity !== next.opacity) return s.historyOpacity(Math.round(next.opacity));
    if (previous.blendMode !== next.blendMode) {
      return s.historyBlend(BLEND_LABELS[next.blendMode]);
    }
    if (previous.visible !== next.visible) {
      return previous.visible ? s.historyHideLayer : s.historyShowLayer;
    }
    if (previous.kind === "text" && next.kind === "text" && previous.text !== next.text) {
      return s.historyEditText;
    }
    if (
      (previous.kind === "rect" || previous.kind === "ellipse") &&
      (next.kind === "rect" || next.kind === "ellipse") &&
      (previous.x !== next.x ||
        previous.y !== next.y ||
        previous.width !== next.width ||
        previous.height !== next.height ||
        previous.stroke !== next.stroke ||
        previous.fill !== next.fill ||
        previous.strokeWidth !== next.strokeWidth)
    ) {
      return s.historyEditMark;
    }
    if (
      (previous.kind === "line" || previous.kind === "arrow") &&
      (next.kind === "line" || next.kind === "arrow") &&
      (previous.from.x !== next.from.x ||
        previous.from.y !== next.from.y ||
        previous.to.x !== next.to.x ||
        previous.to.y !== next.to.y ||
        previous.stroke !== next.stroke ||
        previous.strokeWidth !== next.strokeWidth)
    ) {
      return s.historyEditMark;
    }
    if (previous.kind === "paint" && next.kind === "paint") {
      return s.historyEditPaint;
    }
    if (
      previous.kind === "image" &&
      next.kind === "image" &&
      (previous.x !== next.x ||
        previous.y !== next.y ||
        previous.width !== next.width ||
        previous.height !== next.height ||
        previous.src !== next.src)
    ) {
      return s.historyEditLayer;
    }
    if (previous.kind === "text" && next.kind === "text") return s.historyEditText;
    return s.historyEditLayer;
  }
  return s.historyEdit;
}

/* -------------------------------------------------------------------------- */
/* Geometry, scale and export                                                 */
/* -------------------------------------------------------------------------- */

export type Matrix = readonly [number, number, number, number, number, number];

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

function translation(x: number, y: number): Matrix {
  return [1, 0, 0, 1, x, y];
}

function rotation(degrees: number): Matrix {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [cos, sin, -sin, cos, 0, 0];
}

function scaling(x: number, y: number): Matrix {
  return [x, 0, 0, y, 0, 0];
}

export function orientationMatrix(source: Size, geometry: Geometry): Matrix {
  const oriented = orientedSize(source, geometry);
  const plan = planRender(source, {
    width: oriented.width,
    height: oriented.height,
    rotate: geometry.quarters * 90,
    flipH: geometry.flipH,
    flipV: geometry.flipV,
  });
  return plan.matrix;
}

/** How far the crop is enlarged so a straighten rotation leaves no empty corners. */
export function straightenZoom(width: number, height: number, degrees: number): number {
  if (!Number.isFinite(degrees) || Math.abs(degrees) < 0.0001) return 1;
  const radians = (Math.abs(degrees) * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  if (!(width > 0) || !(height > 0)) return 1;
  return Math.max((width * cos + height * sin) / width, (width * sin + height * cos) / height);
}

/**
 * Canvas matrix mapping raw source pixels to the target canvas: orientation (rotate and mirror),
 * then the crop, then straighten rotation with its zoom to fill. Used by the preview and the
 * full-resolution export, so both are the same picture.
 */
export function baseMatrix(
  source: Size,
  geometry: Geometry,
  crop: Rect,
  straighten: number,
  target: Size,
): Matrix {
  const bounds = orientedSize(source, geometry);
  const safeCrop = clampCrop(crop, bounds);
  const centerX = safeCrop.x + safeCrop.width / 2;
  const centerY = safeCrop.y + safeCrop.height / 2;
  const zoom = straightenZoom(safeCrop.width, safeCrop.height, straighten);
  const scaleX = target.width / safeCrop.width;
  const scaleY = target.height / safeCrop.height;
  const cropMatrix = multiply(
    translation(target.width / 2, target.height / 2),
    multiply(
      rotation(straighten),
      multiply(
        scaling(zoom * scaleX, zoom * scaleY),
        translation(-centerX, -centerY),
      ),
    ),
  );
  return multiply(cropMatrix, orientationMatrix(source, geometry));
}

export function applyPoint(matrix: Matrix, point: Point): Point {
  return {
    x: matrix[0] * point.x + matrix[2] * point.y + matrix[4],
    y: matrix[1] * point.x + matrix[3] * point.y + matrix[5],
  };
}

export const STAGE_PADDING = 32;

export function fitScaleFor(room: Size, image: Size): number {
  const width = Math.max(1, room.width - STAGE_PADDING);
  const height = Math.max(1, room.height - STAGE_PADDING);
  const scale = Math.min(
    width / Math.max(1, image.width),
    height / Math.max(1, image.height),
    4,
  );
  return scale > 0 && Number.isFinite(scale) ? scale : 1;
}

export function viewScale(room: Size | null, image: Size, zoom: number | "fit"): number {
  if (zoom !== "fit") return Math.max(0.05, zoom / 100);
  if (!room) return 0;
  return fitScaleFor(room, image);
}

export function stepZoom(currentPercent: number, direction: 1 | -1): number {
  const steps = [10, 25, 50, 75, 100, 150, 200, 300, 400];
  if (direction > 0) {
    return steps.find((value) => value > currentPercent) ?? 400;
  }
  return steps.toReversed().find((value) => value < currentPercent) ?? 10;
}

export const EXPORT_FORMATS = ["png", "jpeg", "webp"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface ExportInfo {
  type: EncodeType;
  extension: string;
}

export const EXPORT_INFO: Record<ExportFormat, ExportInfo> = {
  png: { type: "image/png", extension: "png" },
  jpeg: { type: "image/jpeg", extension: "jpg" },
  webp: { type: "image/webp", extension: "webp" },
};

export function exportName(inputName: string, format: ExportFormat): string {
  const name = inputName.trim() || "image";
  return `${baseName(name)}-edited.${EXPORT_INFO[format].extension}`;
}

export function exportSize(doc: PhotoDoc, maxPixels: number): Size {
  const logical = outputSize(doc);
  const scale = fitScale(logical, maxPixels, MAX_SIDE);
  return {
    width: Math.max(1, Math.round(logical.width * scale)),
    height: Math.max(1, Math.round(logical.height * scale)),
  };
}

export const DEFAULT_STROKE = "#e5484d";
export const DEFAULT_FILL = "#f7b500";
export const DEFAULT_TEXT_COLOR = "#ffffff";
