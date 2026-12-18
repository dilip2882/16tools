import { isToolError, ToolError } from "#/lib/errors";
import { clamp } from "#/lib/format";
import { isBoolean, isFiniteNumber, isRecord, isString } from "#/lib/guards";
import type { JsonValue } from "#/lib/json-value";
import {
  ADJUSTMENT_KEYS,
  ADJUSTMENT_RANGES,
  BLEND_MODES,
  CROP_ASPECTS,
  DEFAULT_BLEND_MODE,
  DEFAULT_LAYER_OPACITY,
  DEFAULT_STROKE,
  DEFAULT_TEXT_COLOR,
  FILTER_IDS,
  MAX_RESIZE_SIDE,
  aspectRatioOf,
  autoEnhance,
  clampCrop,
  duplicateLayer,
  fitAspectCrop,
  flipDocument,
  initialDoc,
  layerBounds,
  nextLayerId,
  orientedSize,
  outputSize,
  removeLayer,
  reorderLayer,
  replaceLayer,
  resizeDocument,
  rotateDocument,
  textHeight,
  textWidth,
  type Adjustments,
  type BlendMode,
  type BoxLayer,
  type CropAspect,
  type FilterId,
  type Geometry,
  type ImageLayer,
  type Layer,
  type LayerKind,
  type LineLayer,
  type PhotoDoc,
  type Pixels,
  type Rect,
  type Size,
  type TextLayer,
  type TextWeight,
} from "./logic";

export const COMMAND_NAMES = [
  "set_adjustment",
  "apply_filter",
  "crop",
  "rotate",
  "flip",
  "straighten",
  "add_text",
  "draw_shape",
  "update_layer",
  "delete_layer",
  "reorder_layer",
  "resize",
  "auto_enhance",
  "set_layer_opacity",
  "set_blend_mode",
  "duplicate_layer",
  "ai_edit",
  "reset",
] as const;

export type PhotoCommandName = (typeof COMMAND_NAMES)[number];

export const MAX_OPERATIONS = 30;

type JsonObject = Record<string, JsonValue>;
type CommandScalar = string | number | boolean;
export type CommandValues = ReadonlyMap<string, CommandScalar>;

export interface CommandField {
  type: "string" | "number" | "boolean";
  description: string;
  required?: boolean;
  default?: CommandScalar;
  enum?: readonly (string | number)[];
  minimum?: number;
  maximum?: number;
  multipleOf?: number;
  pattern?: string;
  clamp?: boolean;
}

export type CommandFields = Readonly<Record<string, CommandField>>;

export interface CommandSchemaProperty {
  type: "string" | "number" | "boolean";
  description: string;
  enum?: readonly (string | number)[];
  minimum?: number;
  maximum?: number;
  multipleOf?: number;
  pattern?: string;
  default?: CommandScalar;
}

export interface CommandJsonSchema {
  type: "object";
  properties: Record<string, CommandSchemaProperty>;
  required?: string[];
  additionalProperties: false;
}

export interface PhotoCommand {
  name: PhotoCommandName;
  description: string;
  fields: CommandFields;
  apply(doc: PhotoDoc, args: JsonValue | undefined, context?: CommandContext): PhotoDoc;
}

export interface AiEditImage {
  dataUrl: string;
  width: number;
  height: number;
}

export interface AiEditOutcome extends AiEditImage {
  prompt: string;
  model: string;
}

export interface CommandContext {
  pixels?: Pixels;
  aiEditImage?: AiEditImage;
}

export interface PhotoOperation {
  command: PhotoCommandName;
  args: JsonObject;
}

export interface PhotoLayerSummary {
  id: number;
  kind: LayerKind;
  visible: boolean;
  opacity: number;
  blendMode: BlendMode;
  bounds: Rect;
}

export interface PhotoStateSummary {
  width: number;
  height: number;
  source: Size;
  crop: Rect;
  straighten: number;
  geometry: Geometry;
  adjustments: Adjustments;
  filter: FilterId;
  layers: PhotoLayerSummary[];
}

const HEX_PATTERN = "^#[0-9a-fA-F]{6}$";
const HEX_COLOR = new RegExp(HEX_PATTERN);
const FLIP_AXES = ["horizontal", "vertical"] as const;
const REORDER_DIRECTIONS = ["up", "down", "front", "back"] as const;
const LAYER_PATCH_KEYS = [
  "visible",
  "text",
  "size",
  "color",
  "weight",
  "stroke",
  "fill",
  "strokeWidth",
  "x",
  "y",
  "width",
  "height",
  "to_x",
  "to_y",
] as const;

function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return isRecord<JsonObject>(value);
}

function showValue(value: JsonValue): string {
  return JSON.stringify(value) ?? "null";
}

function enumIncludes(values: readonly (string | number)[], value: string | number): boolean {
  return values.some((item) => item === value);
}

function parseCommandFields(fields: CommandFields, raw: JsonValue | undefined): CommandValues {
  const input: JsonValue = raw ?? {};
  if (!isJsonObject(input)) {
    throw new ToolError("Command arguments must be a JSON object.");
  }
  const keys = Object.keys(fields);
  for (const key of Object.keys(input)) {
    if (!Object.hasOwn(fields, key)) {
      throw new ToolError(
        keys.length > 0
          ? `Unknown option "${key}". Valid options: ${keys.join(", ")}.`
          : `Unknown option "${key}". This command takes no arguments.`,
      );
    }
  }
  const values = new Map<string, CommandScalar>();
  for (const key of keys) {
    const field = fields[key];
    if (!field) continue;
    if (!Object.hasOwn(input, key)) {
      if (field.default !== undefined) {
        values.set(key, field.default);
        continue;
      }
      if (field.required === true) throw new ToolError(`"${key}" is required.`);
      continue;
    }
    const rawValue = input[key] ?? null;
    switch (field.type) {
      case "string":
        if (!isString(rawValue)) {
          throw new ToolError(`"${key}" must be a string (got ${showValue(rawValue)}).`);
        }
        if (field.enum && !enumIncludes(field.enum, rawValue)) {
          throw new ToolError(
            `"${key}" must be one of ${field.enum.join(", ")} (got ${showValue(rawValue)}).`,
          );
        }
        if (field.pattern !== undefined && !new RegExp(field.pattern).test(rawValue)) {
          const hint =
            field.pattern === HEX_PATTERN
              ? "a hex colour like #ffffff"
              : `matching ${field.pattern}`;
          throw new ToolError(`"${key}" must be ${hint} (got ${showValue(rawValue)}).`);
        }
        values.set(key, rawValue);
        break;
      case "number": {
        if (!isFiniteNumber(rawValue)) {
          throw new ToolError(`"${key}" must be a number (got ${showValue(rawValue)}).`);
        }
        if (field.enum && !enumIncludes(field.enum, rawValue)) {
          throw new ToolError(
            `"${key}" must be one of ${field.enum.join(", ")} (got ${rawValue}).`,
          );
        }
        let value = rawValue;
        const min = field.minimum;
        const max = field.maximum;
        if (min !== undefined && value < min) {
          if (field.clamp === true) value = clamp(value, min, max ?? min);
          else {
            throw new ToolError(
              `"${key}" must be between ${min} and ${max ?? min} (got ${value}).`,
            );
          }
        }
        if (max !== undefined && value > max) {
          if (field.clamp === true) value = clamp(value, min ?? max, max);
          else {
            throw new ToolError(
              `"${key}" must be between ${min ?? max} and ${max} (got ${value}).`,
            );
          }
        }
        values.set(key, value);
        break;
      }
      case "boolean":
        if (!isBoolean(rawValue)) {
          throw new ToolError(`"${key}" must be true or false (got ${showValue(rawValue)}).`);
        }
        values.set(key, rawValue);
        break;
    }
  }
  return values;
}

function numberValue(values: CommandValues, key: string): number {
  const value = values.get(key);
  if (isFiniteNumber(value)) return value;
  throw new ToolError(`"${key}" must be a number.`);
}

function optionalNumberValue(values: CommandValues, key: string): number | undefined {
  const value = values.get(key);
  return isFiniteNumber(value) ? value : undefined;
}

function stringValue(values: CommandValues, key: string): string {
  const value = values.get(key);
  if (isString(value)) return value;
  throw new ToolError(`"${key}" must be a string.`);
}

function optionalStringValue(values: CommandValues, key: string): string | undefined {
  const value = values.get(key);
  return isString(value) ? value : undefined;
}

function optionalBooleanValue(values: CommandValues, key: string): boolean | undefined {
  const value = values.get(key);
  return isBoolean(value) ? value : undefined;
}

function idValue(values: CommandValues): number {
  const id = numberValue(values, "id");
  if (!Number.isInteger(id) || id <= 0) {
    throw new ToolError(`"id" must be a positive whole number (got ${id}).`);
  }
  return id;
}

function pickUnion<T extends string>(values: readonly T[], value: string, key: string): T {
  const match = values.find((item) => item === value);
  if (match !== undefined) return match;
  throw new ToolError(`"${key}" must be one of ${values.join(", ")} (got "${value}").`);
}

function colorValue(value: string, key: string): string {
  if (!HEX_COLOR.test(value)) {
    throw new ToolError(`"${key}" must be a hex colour like #ffffff (got "${value}").`);
  }
  return value;
}

function fillValue(value: string, key: string): string | null {
  if (value.toLowerCase() === "none") return null;
  return colorValue(value, key);
}

function weightValue(value: number, key: string): TextWeight {
  switch (value) {
    case 400:
      return 400;
    case 500:
      return 500;
    case 700:
      return 700;
    default:
      throw new ToolError(`"${key}" must be 400, 500 or 700 (got ${value}).`);
  }
}

function normalizedSize(value: number, extent: number, key: string): number {
  if (!(value > 0)) {
    throw new ToolError(`"${key}" must be greater than 0 (got ${value}).`);
  }
  return clamp(Math.round(value * extent), 1, Math.max(1, extent));
}

function missingLayerError(doc: PhotoDoc, id: number): ToolError {
  if (doc.layers.length === 0) {
    return new ToolError(`Layer ${id} does not exist. The document has no layers.`);
  }
  const listed = doc.layers.map((layer) => `${layer.id} (${layer.kind})`).join(", ");
  return new ToolError(`Layer ${id} does not exist. Available layers: ${listed}.`);
}

function appliesToLayer(kind: LayerKind, key: string): boolean {
  if (key === "visible") return true;
  if (kind === "text") {
    return key === "text" || key === "size" || key === "color" || key === "weight" || key === "x" || key === "y";
  }
  if (kind === "rect" || kind === "ellipse") {
    return (
      key === "x" ||
      key === "y" ||
      key === "width" ||
      key === "height" ||
      key === "stroke" ||
      key === "fill" ||
      key === "strokeWidth"
    );
  }
  if (kind === "line" || kind === "arrow") {
    return (
      key === "x" ||
      key === "y" ||
      key === "to_x" ||
      key === "to_y" ||
      key === "stroke" ||
      key === "strokeWidth"
    );
  }
  if (kind === "image") {
    return key === "x" || key === "y" || key === "width" || key === "height";
  }
  return false;
}

const addTextFields = {
  text: {
    type: "string",
    description: "Text to draw.",
    required: true,
  },
  x: {
    type: "number",
    description: "Left edge of the text as a fraction of image width (0 to 1).",
    required: true,
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  y: {
    type: "number",
    description: "Top edge of the text as a fraction of image height (0 to 1).",
    required: true,
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  size: {
    type: "number",
    description: "Font size in output pixels (12 to 240, default 64).",
    default: 64,
    minimum: 12,
    maximum: 240,
    clamp: true,
  },
  color: {
    type: "string",
    description: "Text colour as #rrggbb (default #ffffff).",
    default: DEFAULT_TEXT_COLOR,
    pattern: HEX_PATTERN,
  },
  weight: {
    type: "number",
    description: "Font weight: 400, 500 or 700 (default 700).",
    default: 700,
    enum: [400, 500, 700],
  },
} satisfies CommandFields;

const updateLayerFields = {
  id: {
    type: "number",
    description: "Layer id from get_state.",
    required: true,
  },
  visible: { type: "boolean", description: "Show or hide the layer." },
  text: { type: "string", description: "New text for a text layer." },
  size: {
    type: "number",
    description: "Font size in output pixels (12 to 240) for a text layer.",
    minimum: 12,
    maximum: 240,
    clamp: true,
  },
  color: {
    type: "string",
    description: "Text colour as #rrggbb for a text layer.",
    pattern: HEX_PATTERN,
  },
  weight: {
    type: "number",
    description: "Font weight 400, 500 or 700 for a text layer.",
    enum: [400, 500, 700],
  },
  stroke: {
    type: "string",
    description: "Stroke colour as #rrggbb for a shape or line layer.",
    pattern: HEX_PATTERN,
  },
  fill: {
    type: "string",
    description: 'Fill colour as #rrggbb, or "none", for a rectangle or ellipse layer.',
  },
  strokeWidth: {
    type: "number",
    description: "Stroke width in output pixels (1 to 200) for a shape or line layer.",
    minimum: 1,
    maximum: 200,
    clamp: true,
  },
  x: {
    type: "number",
    description: "X position as a fraction of image width (0 to 1).",
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  y: {
    type: "number",
    description: "Y position as a fraction of image height (0 to 1).",
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  width: {
    type: "number",
    description: "Width as a fraction of image width (0 to 1) for a rectangle or ellipse.",
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  height: {
    type: "number",
    description: "Height as a fraction of image height (0 to 1) for a rectangle or ellipse.",
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  to_x: {
    type: "number",
    description: "End x as a fraction of image width (0 to 1) for a line or arrow.",
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  to_y: {
    type: "number",
    description: "End y as a fraction of image height (0 to 1) for a line or arrow.",
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
} satisfies CommandFields;

const setAdjustmentFields = {
  adjustment: {
    type: "string",
    description: `Adjustment to set: ${ADJUSTMENT_KEYS.join(", ")}.`,
    required: true,
    enum: ADJUSTMENT_KEYS,
  },
  value: {
    type: "number",
    description:
      "New value (-100 to 100; sharpness and vignette are 0 to 100). Out-of-range values are clamped.",
    required: true,
    minimum: -100,
    maximum: 100,
    clamp: true,
  },
} satisfies CommandFields;

const applyFilterFields = {
  preset: {
    type: "string",
    description: `Filter preset: ${FILTER_IDS.join(", ")}.`,
    required: true,
    enum: FILTER_IDS,
  },
} satisfies CommandFields;

const cropFields = {
  aspect: {
    type: "string",
    description: `Centred aspect preset: ${CROP_ASPECTS.join(", ")}.`,
    enum: CROP_ASPECTS,
  },
  x: {
    type: "number",
    description: "Left edge in pixels of the oriented image. Clamped to the image.",
  },
  y: {
    type: "number",
    description: "Top edge in pixels of the oriented image. Clamped to the image.",
  },
  width: {
    type: "number",
    description: "Crop width in pixels. Clamped to the image.",
  },
  height: {
    type: "number",
    description: "Crop height in pixels. Clamped to the image.",
  },
} satisfies CommandFields;

const rotateFields = {
  degrees: {
    type: "number",
    description: "Rotation clockwise: 90, -90 or 180 degrees.",
    required: true,
    enum: [90, -90, 180],
  },
} satisfies CommandFields;

const flipFields = {
  axis: {
    type: "string",
    description: "Mirror axis: horizontal or vertical.",
    required: true,
    enum: FLIP_AXES,
  },
} satisfies CommandFields;

const straightenFields = {
  degrees: {
    type: "number",
    description: "Straighten angle in degrees (-45 to 45).",
    required: true,
    minimum: -45,
    maximum: 45,
  },
} satisfies CommandFields;

const drawMarkFields = {
  kind: {
    type: "string",
    description: "Mark kind: rect, ellipse, line or arrow.",
    required: true,
    enum: ["rect", "ellipse", "line", "arrow"],
  },
  x: {
    type: "number",
    description: "Left or starting x as a fraction of image width (0 to 1).",
    required: true,
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  y: {
    type: "number",
    description: "Top or starting y as a fraction of image height (0 to 1).",
    required: true,
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  width: {
    type: "number",
    description: "Rect/ellipse width as a fraction of image width (0 to 1).",
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  height: {
    type: "number",
    description: "Rect/ellipse height as a fraction of image height (0 to 1).",
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  to_x: {
    type: "number",
    description: "Line/arrow end x as a fraction of image width (0 to 1).",
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  to_y: {
    type: "number",
    description: "Line/arrow end y as a fraction of image height (0 to 1).",
    minimum: 0,
    maximum: 1,
    clamp: true,
  },
  stroke: {
    type: "string",
    description: "Stroke colour as #rrggbb (default #e5484d).",
    default: DEFAULT_STROKE,
    pattern: HEX_PATTERN,
  },
  fill: {
    type: "string",
    description: 'Fill colour as #rrggbb for rect/ellipse, or "none" for no fill.',
    default: "none",
  },
  strokeWidth: {
    type: "number",
    description: "Stroke width in output pixels (1 to 200, default 8).",
    default: 8,
    minimum: 1,
    maximum: 200,
    clamp: true,
  },
} satisfies CommandFields;

const deleteLayerFields = {
  id: {
    type: "number",
    description: "Layer id from get_state.",
    required: true,
  },
} satisfies CommandFields;

const reorderLayerFields = {
  id: {
    type: "number",
    description: "Layer id from get_state.",
    required: true,
  },
  direction: {
    type: "string",
    description: `Move direction: ${REORDER_DIRECTIONS.join(", ")}.`,
    required: true,
    enum: REORDER_DIRECTIONS,
  },
} satisfies CommandFields;

const resizeFields = {
  width: {
    type: "number",
    description: `New output width in pixels (1 to ${MAX_RESIZE_SIDE}).`,
    required: true,
    minimum: 1,
    maximum: MAX_RESIZE_SIDE,
    clamp: true,
  },
  height: {
    type: "number",
    description: `New output height in pixels (1 to ${MAX_RESIZE_SIDE}).`,
    required: true,
    minimum: 1,
    maximum: MAX_RESIZE_SIDE,
    clamp: true,
  },
} satisfies CommandFields;

const autoEnhanceFields = {} satisfies CommandFields;

const setLayerOpacityFields = {
  id: {
    type: "number",
    description: "Layer id from get_state.",
    required: true,
  },
  opacity: {
    type: "number",
    description: "Layer opacity from 0 to 100.",
    required: true,
    minimum: 0,
    maximum: 100,
    clamp: true,
  },
} satisfies CommandFields;

const setBlendModeFields = {
  id: {
    type: "number",
    description: "Layer id from get_state.",
    required: true,
  },
  mode: {
    type: "string",
    description: `Blend mode: ${BLEND_MODES.join(", ")}.`,
    required: true,
    enum: BLEND_MODES,
  },
} satisfies CommandFields;

const duplicateLayerFields = {
  id: {
    type: "number",
    description: "Layer id from get_state.",
    required: true,
  },
} satisfies CommandFields;

const aiEditFields = {
  prompt: {
    type: "string",
    description: "Editing instruction for the image model.",
    required: true,
  },
  model: {
    type: "string",
    description:
      "OpenRouter image-capable model id (default google/gemini-2.5-flash-image). Needs a saved OpenRouter key in chat settings.",
  },
} satisfies CommandFields;

const setAdjustmentCommand: PhotoCommand = {
  name: "set_adjustment",
  description:
    "Set one of the 11 adjustments (exposure, brightness, contrast, highlights, shadows, saturation, vibrance, temperature, tint, sharpness, vignette). The value is clamped to its range.",
  fields: setAdjustmentFields,
  apply(doc, raw) {
    const args = parseCommandFields(setAdjustmentFields, raw);
    const adjustment = pickUnion(ADJUSTMENT_KEYS, stringValue(args, "adjustment"), "adjustment");
    const range = ADJUSTMENT_RANGES[adjustment];
    const value = clamp(numberValue(args, "value"), range.min, range.max);
    const adjust: Adjustments = { ...doc.adjust };
    adjust[adjustment] = value;
    return { ...doc, adjust };
  },
};

const applyFilterCommand: PhotoCommand = {
  name: "apply_filter",
  description:
    "Apply a filter preset: none, mono, sepia, vivid, warm, cool, fade or high-contrast. The preset is layered on top of the adjustments.",
  fields: applyFilterFields,
  apply(doc, raw) {
    const args = parseCommandFields(applyFilterFields, raw);
    const preset = pickUnion(FILTER_IDS, stringValue(args, "preset"), "preset");
    return { ...doc, filter: preset };
  },
};

const cropCommand: PhotoCommand = {
  name: "crop",
  description:
    "Crop to x, y, width and height in pixels of the oriented image, or to a centred aspect preset (free, 1:1, 4:3, 16:9, 9:16). Pixel bounds are clamped to the image.",
  fields: cropFields,
  apply(doc, raw) {
    const args = parseCommandFields(cropFields, raw);
    const bounds = orientedSize(doc.source, doc.geometry);
    const aspectRaw = optionalStringValue(args, "aspect");
    const xRaw = optionalNumberValue(args, "x");
    const yRaw = optionalNumberValue(args, "y");
    const widthRaw = optionalNumberValue(args, "width");
    const heightRaw = optionalNumberValue(args, "height");
    const hasRect =
      xRaw !== undefined ||
      yRaw !== undefined ||
      widthRaw !== undefined ||
      heightRaw !== undefined;
    if (aspectRaw !== undefined && hasRect) {
      throw new ToolError(
        'Provide either "aspect" or "x", "y", "width" and "height", not both.',
      );
    }
    if (aspectRaw !== undefined) {
      const aspect: CropAspect = pickUnion(CROP_ASPECTS, aspectRaw, "aspect");
      return { ...doc, crop: fitAspectCrop(bounds, aspectRatioOf(aspect)) };
    }
    if (!hasRect) {
      throw new ToolError(
        'Provide "aspect" or at least one of "x", "y", "width" and "height".',
      );
    }
    if (widthRaw !== undefined && !(widthRaw > 0)) {
      throw new ToolError(`"width" must be greater than 0 (got ${widthRaw}).`);
    }
    if (heightRaw !== undefined && !(heightRaw > 0)) {
      throw new ToolError(`"height" must be greater than 0 (got ${heightRaw}).`);
    }
    const base = clampCrop(doc.crop, bounds);
    const next: Rect = {
      x: xRaw !== undefined ? Math.round(xRaw) : base.x,
      y: yRaw !== undefined ? Math.round(yRaw) : base.y,
      width: widthRaw !== undefined ? Math.round(widthRaw) : base.width,
      height: heightRaw !== undefined ? Math.round(heightRaw) : base.height,
    };
    return { ...doc, crop: clampCrop(next, bounds) };
  },
};

const rotateCommand: PhotoCommand = {
  name: "rotate",
  description: "Rotate the image by 90, -90 or 180 degrees clockwise.",
  fields: rotateFields,
  apply(doc, raw) {
    const args = parseCommandFields(rotateFields, raw);
    const degrees = numberValue(args, "degrees");
    if (degrees === 90) return rotateDocument(doc, doc.source, "cw");
    if (degrees === -90) return rotateDocument(doc, doc.source, "ccw");
    if (degrees === 180) {
      return rotateDocument(rotateDocument(doc, doc.source, "cw"), doc.source, "cw");
    }
    throw new ToolError(`"degrees" must be 90, -90 or 180 (got ${degrees}).`);
  },
};

const flipCommand: PhotoCommand = {
  name: "flip",
  description: "Mirror the image horizontally or vertically.",
  fields: flipFields,
  apply(doc, raw) {
    const args = parseCommandFields(flipFields, raw);
    const axis = pickUnion(FLIP_AXES, stringValue(args, "axis"), "axis");
    return flipDocument(doc, doc.source, axis === "horizontal" ? "h" : "v");
  },
};

const straightenCommand: PhotoCommand = {
  name: "straighten",
  description: "Set the straighten angle in degrees (-45 to 45).",
  fields: straightenFields,
  apply(doc, raw) {
    const args = parseCommandFields(straightenFields, raw);
    const degrees = numberValue(args, "degrees");
    return { ...doc, straighten: degrees };
  },
};

const addTextCommand: PhotoCommand = {
  name: "add_text",
  description:
    "Add a text layer. x and y are the top-left corner as fractions of the image (0 to 1). Optional size in pixels (12 to 240, default 64), colour #rrggbb (default #ffffff), weight 400, 500 or 700 (default 700).",
  fields: addTextFields,
  apply(doc, raw) {
    const args = parseCommandFields(addTextFields, raw);
    const text = stringValue(args, "text");
    if (text.trim().length === 0) {
      throw new ToolError('"text" must not be empty.');
    }
    const xNorm = numberValue(args, "x");
    const yNorm = numberValue(args, "y");
    const size = numberValue(args, "size");
    const color = colorValue(stringValue(args, "color"), "color");
    const weight = weightValue(numberValue(args, "weight"), "weight");
    const logical = outputSize(doc);
    const width = textWidth(text, size, weight);
    const height = textHeight(size);
    const x = clamp(Math.round(xNorm * logical.width), 0, Math.max(0, logical.width - width));
    const y = clamp(Math.round(yNorm * logical.height), 0, Math.max(0, logical.height - height));
    const layer: TextLayer = {
      id: nextLayerId(doc.layers),
      kind: "text",
      visible: true,
      opacity: DEFAULT_LAYER_OPACITY,
      blendMode: DEFAULT_BLEND_MODE,
      text,
      x,
      y,
      size,
      color,
      weight,
    };
    return { ...doc, layers: [...doc.layers, layer] };
  },
};

const drawMarkCommand: PhotoCommand = {
  name: "draw_shape",
  description:
    "Add a rectangle, ellipse, line or arrow layer. x, y, width and height (rect/ellipse) or x, y, to_x and to_y (line/arrow) are fractions of the image (0 to 1). stroke and fill are #rrggbb (fill \"none\" for no fill); strokeWidth is in output pixels (1 to 200).",
  fields: drawMarkFields,
  apply(doc, raw) {
    const args = parseCommandFields(drawMarkFields, raw);
    const kind = stringValue(args, "kind");
    const logical = outputSize(doc);
    const xNorm = numberValue(args, "x");
    const yNorm = numberValue(args, "y");
    const stroke = colorValue(stringValue(args, "stroke"), "stroke");
    const strokeWidth = numberValue(args, "strokeWidth");
    const id = nextLayerId(doc.layers);
    let layer: Layer;
    if (kind === "rect" || kind === "ellipse") {
      const widthNorm = optionalNumberValue(args, "width");
      const heightNorm = optionalNumberValue(args, "height");
      if (widthNorm === undefined || heightNorm === undefined) {
        throw new ToolError(`draw_shape with kind "${kind}" requires "width" and "height".`);
      }
      const width = normalizedSize(widthNorm, logical.width, "width");
      const height = normalizedSize(heightNorm, logical.height, "height");
      const x = clamp(Math.round(xNorm * logical.width), 0, Math.max(0, logical.width - width));
      const y = clamp(Math.round(yNorm * logical.height), 0, Math.max(0, logical.height - height));
      const box: BoxLayer = {
        id,
        kind,
        visible: true,
        opacity: DEFAULT_LAYER_OPACITY,
        blendMode: DEFAULT_BLEND_MODE,
        x,
        y,
        width,
        height,
        stroke,
        fill: fillValue(stringValue(args, "fill"), "fill"),
        strokeWidth,
      };
      layer = box;
    } else if (kind === "line" || kind === "arrow") {
      const toXNorm = optionalNumberValue(args, "to_x");
      const toYNorm = optionalNumberValue(args, "to_y");
      if (toXNorm === undefined || toYNorm === undefined) {
        throw new ToolError(`draw_shape with kind "${kind}" requires "to_x" and "to_y".`);
      }
      const from = {
        x: Math.round(xNorm * logical.width),
        y: Math.round(yNorm * logical.height),
      };
      const to = {
        x: Math.round(toXNorm * logical.width),
        y: Math.round(toYNorm * logical.height),
      };
      if (Math.hypot(to.x - from.x, to.y - from.y) < 0.5) {
        throw new ToolError("Line start and end must be different points.");
      }
      const line: LineLayer = {
        id,
        kind,
        visible: true,
        opacity: DEFAULT_LAYER_OPACITY,
        blendMode: DEFAULT_BLEND_MODE,
        from,
        to,
        stroke,
        strokeWidth,
      };
      layer = line;
    } else {
      throw new ToolError(`"kind" must be rect, ellipse, line or arrow (got "${kind}").`);
    }
    return { ...doc, layers: [...doc.layers, layer] };
  },
};

function updateTextLayer(layer: TextLayer, args: CommandValues, doc: PhotoDoc): TextLayer {
  const text = optionalStringValue(args, "text");
  if (text !== undefined && text.trim().length === 0) {
    throw new ToolError('"text" must not be empty.');
  }
  const sizeRaw = optionalNumberValue(args, "size");
  const colorRaw = optionalStringValue(args, "color");
  const weightRaw = optionalNumberValue(args, "weight");
  const xNorm = optionalNumberValue(args, "x");
  const yNorm = optionalNumberValue(args, "y");
  const nextText = text ?? layer.text;
  const nextSize = sizeRaw ?? layer.size;
  const nextWeight = weightRaw !== undefined ? weightValue(weightRaw, "weight") : layer.weight;
  const nextColor = colorRaw !== undefined ? colorValue(colorRaw, "color") : layer.color;
  const logical = outputSize(doc);
  const width = textWidth(nextText, nextSize, nextWeight);
  const height = textHeight(nextSize);
  let x = layer.x;
  let y = layer.y;
  if (xNorm !== undefined) x = Math.round(clamp(xNorm, 0, 1) * logical.width);
  if (yNorm !== undefined) y = Math.round(clamp(yNorm, 0, 1) * logical.height);
  x = clamp(x, 0, Math.max(0, logical.width - width));
  y = clamp(y, 0, Math.max(0, logical.height - height));
  return {
    ...layer,
    visible: optionalBooleanValue(args, "visible") ?? layer.visible,
    text: nextText,
    size: nextSize,
    color: nextColor,
    weight: nextWeight,
    x,
    y,
  };
}

function updateImageLayer(layer: ImageLayer, args: CommandValues, doc: PhotoDoc): ImageLayer {
  const logical = outputSize(doc);
  const widthRaw = optionalNumberValue(args, "width");
  const heightRaw = optionalNumberValue(args, "height");
  const width =
    widthRaw !== undefined ? normalizedSize(widthRaw, logical.width, "width") : layer.width;
  const height =
    heightRaw !== undefined ? normalizedSize(heightRaw, logical.height, "height") : layer.height;
  const xNorm = optionalNumberValue(args, "x");
  const yNorm = optionalNumberValue(args, "y");
  let x = xNorm !== undefined ? Math.round(clamp(xNorm, 0, 1) * logical.width) : layer.x;
  let y = yNorm !== undefined ? Math.round(clamp(yNorm, 0, 1) * logical.height) : layer.y;
  x = clamp(x, 0, Math.max(0, logical.width - width));
  y = clamp(y, 0, Math.max(0, logical.height - height));
  return {
    ...layer,
    visible: optionalBooleanValue(args, "visible") ?? layer.visible,
    x,
    y,
    width,
    height,
  };
}

function updateBoxLayer(layer: BoxLayer, args: CommandValues, doc: PhotoDoc): BoxLayer {
  const logical = outputSize(doc);
  const widthRaw = optionalNumberValue(args, "width");
  const heightRaw = optionalNumberValue(args, "height");
  const width =
    widthRaw !== undefined ? normalizedSize(widthRaw, logical.width, "width") : layer.width;
  const height =
    heightRaw !== undefined ? normalizedSize(heightRaw, logical.height, "height") : layer.height;
  const xNorm = optionalNumberValue(args, "x");
  const yNorm = optionalNumberValue(args, "y");
  let x = xNorm !== undefined ? Math.round(clamp(xNorm, 0, 1) * logical.width) : layer.x;
  let y = yNorm !== undefined ? Math.round(clamp(yNorm, 0, 1) * logical.height) : layer.y;
  x = clamp(x, 0, Math.max(0, logical.width - width));
  y = clamp(y, 0, Math.max(0, logical.height - height));
  const strokeRaw = optionalStringValue(args, "stroke");
  const fillRaw = optionalStringValue(args, "fill");
  const strokeWidthRaw = optionalNumberValue(args, "strokeWidth");
  return {
    ...layer,
    visible: optionalBooleanValue(args, "visible") ?? layer.visible,
    x,
    y,
    width,
    height,
    stroke: strokeRaw !== undefined ? colorValue(strokeRaw, "stroke") : layer.stroke,
    fill: fillRaw !== undefined ? fillValue(fillRaw, "fill") : layer.fill,
    strokeWidth: strokeWidthRaw ?? layer.strokeWidth,
  };
}

function updateLineLayer(layer: LineLayer, args: CommandValues, doc: PhotoDoc): LineLayer {
  const logical = outputSize(doc);
  const xNorm = optionalNumberValue(args, "x");
  const yNorm = optionalNumberValue(args, "y");
  const toXNorm = optionalNumberValue(args, "to_x");
  const toYNorm = optionalNumberValue(args, "to_y");
  const from = {
    x: xNorm !== undefined ? Math.round(clamp(xNorm, 0, 1) * logical.width) : layer.from.x,
    y: yNorm !== undefined ? Math.round(clamp(yNorm, 0, 1) * logical.height) : layer.from.y,
  };
  const to = {
    x: toXNorm !== undefined ? Math.round(clamp(toXNorm, 0, 1) * logical.width) : layer.to.x,
    y: toYNorm !== undefined ? Math.round(clamp(toYNorm, 0, 1) * logical.height) : layer.to.y,
  };
  const strokeRaw = optionalStringValue(args, "stroke");
  const strokeWidthRaw = optionalNumberValue(args, "strokeWidth");
  return {
    ...layer,
    visible: optionalBooleanValue(args, "visible") ?? layer.visible,
    from,
    to,
    stroke: strokeRaw !== undefined ? colorValue(strokeRaw, "stroke") : layer.stroke,
    strokeWidth: strokeWidthRaw ?? layer.strokeWidth,
  };
}

const updateLayerCommand: PhotoCommand = {
  name: "update_layer",
  description:
    "Update a layer by id. Use visible on any layer; text, size, color, weight (400/500/700) and x, y on a text layer; x, y, width, height, stroke, fill and strokeWidth on a rectangle or ellipse; x, y, to_x, to_y, stroke and strokeWidth on a line or arrow; x, y, width and height on an image layer. Coordinates are fractions (0 to 1) where noted.",
  fields: updateLayerFields,
  apply(doc, raw) {
    const args = parseCommandFields(updateLayerFields, raw);
    const id = idValue(args);
    const layer = doc.layers.find((item) => item.id === id);
    if (!layer) throw missingLayerError(doc, id);
    for (const key of LAYER_PATCH_KEYS) {
      if (!args.has(key)) continue;
      if (!appliesToLayer(layer.kind, key)) {
        throw new ToolError(`"${key}" does not apply to a ${layer.kind} layer.`);
      }
    }
    let next: Layer;
    if (layer.kind === "text") next = updateTextLayer(layer, args, doc);
    else if (layer.kind === "rect" || layer.kind === "ellipse") {
      next = updateBoxLayer(layer, args, doc);
    } else if (layer.kind === "line" || layer.kind === "arrow") {
      next = updateLineLayer(layer, args, doc);
    } else if (layer.kind === "image") {
      next = updateImageLayer(layer, args, doc);
    } else {
      next = { ...layer, visible: optionalBooleanValue(args, "visible") ?? layer.visible };
    }
    return { ...doc, layers: replaceLayer(doc.layers, next) };
  },
};

const deleteLayerCommand: PhotoCommand = {
  name: "delete_layer",
  description: "Delete the layer with the given id.",
  fields: deleteLayerFields,
  apply(doc, raw) {
    const args = parseCommandFields(deleteLayerFields, raw);
    const id = idValue(args);
    if (!doc.layers.some((layer) => layer.id === id)) throw missingLayerError(doc, id);
    return { ...doc, layers: removeLayer(doc.layers, id) };
  },
};

const reorderLayerCommand: PhotoCommand = {
  name: "reorder_layer",
  description:
    "Move a layer up (towards the top of the stack), down, to the front (top) or back (bottom).",
  fields: reorderLayerFields,
  apply(doc, raw) {
    const args = parseCommandFields(reorderLayerFields, raw);
    const id = idValue(args);
    const direction = pickUnion(
      REORDER_DIRECTIONS,
      stringValue(args, "direction"),
      "direction",
    );
    const index = doc.layers.findIndex((layer) => layer.id === id);
    if (index === -1) throw missingLayerError(doc, id);
    const last = doc.layers.length - 1;
    if (direction === "up") {
      if (index >= last) return { ...doc };
      return { ...doc, layers: reorderLayer(doc.layers, id, 1) };
    }
    if (direction === "down") {
      if (index <= 0) return { ...doc };
      return { ...doc, layers: reorderLayer(doc.layers, id, -1) };
    }
    if (direction === "front") {
      if (index === last) return { ...doc };
      const layers = [...doc.layers];
      const [item] = layers.splice(index, 1);
      if (item) layers.push(item);
      return { ...doc, layers };
    }
    if (index === 0) return { ...doc };
    const layers = [...doc.layers];
    const [item] = layers.splice(index, 1);
    if (item) layers.unshift(item);
    return { ...doc, layers };
  },
};

const resizeCommand: PhotoCommand = {
  name: "resize",
  description:
    "Resize the output canvas and scale every layer to width × height in pixels. Width and height are clamped to 1 to 16384.",
  fields: resizeFields,
  apply(doc, raw) {
    const args = parseCommandFields(resizeFields, raw);
    return resizeDocument(doc, numberValue(args, "width"), numberValue(args, "height"));
  },
};

const autoEnhanceCommand: PhotoCommand = {
  name: "auto_enhance",
  description:
    "Set exposure, contrast and saturation automatically from the photo's luminance histogram. Takes no arguments.",
  fields: autoEnhanceFields,
  apply(doc, raw, context) {
    parseCommandFields(autoEnhanceFields, raw);
    const pixels = context?.pixels;
    if (!pixels) {
      throw new ToolError("auto_enhance needs the photo pixels; run it on an open photo.");
    }
    const settings = autoEnhance(pixels);
    const adjust: Adjustments = { ...doc.adjust, ...settings };
    return { ...doc, adjust };
  },
};

const setLayerOpacityCommand: PhotoCommand = {
  name: "set_layer_opacity",
  description: "Set a layer's opacity from 0 to 100 by id. Out-of-range values are clamped.",
  fields: setLayerOpacityFields,
  apply(doc, raw) {
    const args = parseCommandFields(setLayerOpacityFields, raw);
    const id = idValue(args);
    const layer = doc.layers.find((item) => item.id === id);
    if (!layer) throw missingLayerError(doc, id);
    const opacity = clamp(Math.round(numberValue(args, "opacity")), 0, 100);
    return { ...doc, layers: replaceLayer(doc.layers, { ...layer, opacity }) };
  },
};

const setBlendModeCommand: PhotoCommand = {
  name: "set_blend_mode",
  description: `Set a layer's blend mode by id: ${BLEND_MODES.join(", ")}.`,
  fields: setBlendModeFields,
  apply(doc, raw) {
    const args = parseCommandFields(setBlendModeFields, raw);
    const id = idValue(args);
    const layer = doc.layers.find((item) => item.id === id);
    if (!layer) throw missingLayerError(doc, id);
    const mode: BlendMode = pickUnion(BLEND_MODES, stringValue(args, "mode"), "mode");
    return { ...doc, layers: replaceLayer(doc.layers, { ...layer, blendMode: mode }) };
  },
};

const duplicateLayerCommand: PhotoCommand = {
  name: "duplicate_layer",
  description: "Duplicate the layer with the given id directly above the original.",
  fields: duplicateLayerFields,
  apply(doc, raw) {
    const args = parseCommandFields(duplicateLayerFields, raw);
    const id = idValue(args);
    if (!doc.layers.some((layer) => layer.id === id)) throw missingLayerError(doc, id);
    return { ...doc, layers: duplicateLayer(doc.layers, id) };
  },
};

const aiEditCommand: PhotoCommand = {
  name: "ai_edit",
  description:
    "Run an AI image edit with a prompt and add the returned image as a new image layer above the others. Needs a saved OpenRouter key in the chat settings; in the editor use Image → AI edit…, and WebMCP/chat calls fail with a clear message when no key is saved.",
  fields: aiEditFields,
  apply(doc, raw, context) {
    const args = parseCommandFields(aiEditFields, raw);
    const prompt = stringValue(args, "prompt").trim();
    if (prompt.length === 0) throw new ToolError('"prompt" must not be empty.');
    const image = context?.aiEditImage;
    if (!image) {
      throw new ToolError(
        "ai_edit needs a saved OpenRouter key in the chat settings and the image returned by the provider; run it from Image → AI edit… or save a key in chat settings.",
      );
    }
    const logical = outputSize(doc);
    const sourceWidth = Math.max(1, image.width);
    const sourceHeight = Math.max(1, image.height);
    const scale = Math.min(logical.width / sourceWidth, logical.height / sourceHeight);
    const width = Math.max(1, Math.min(logical.width, Math.round(sourceWidth * scale)));
    const height = Math.max(1, Math.min(logical.height, Math.round(sourceHeight * scale)));
    const x = Math.round((logical.width - width) / 2);
    const y = Math.round((logical.height - height) / 2);
    const layer: ImageLayer = {
      id: nextLayerId(doc.layers),
      kind: "image",
      visible: true,
      opacity: DEFAULT_LAYER_OPACITY,
      blendMode: DEFAULT_BLEND_MODE,
      x,
      y,
      width,
      height,
      src: image.dataUrl,
      prompt,
    };
    return { ...doc, layers: [...doc.layers, layer] };
  },
};

const resetCommand: PhotoCommand = {
  name: "reset",
  description:
    "Reset all edits: crop, straighten angle, rotation, flips, adjustments, filter and layers.",
  fields: {},
  apply(doc) {
    return initialDoc(doc.source);
  },
};

export const COMMANDS: readonly PhotoCommand[] = [
  setAdjustmentCommand,
  applyFilterCommand,
  cropCommand,
  rotateCommand,
  flipCommand,
  straightenCommand,
  addTextCommand,
  drawMarkCommand,
  updateLayerCommand,
  deleteLayerCommand,
  reorderLayerCommand,
  resizeCommand,
  autoEnhanceCommand,
  setLayerOpacityCommand,
  setBlendModeCommand,
  duplicateLayerCommand,
  aiEditCommand,
  resetCommand,
];

const COMMAND_MAP = new Map<string, PhotoCommand>(COMMANDS.map((command) => [command.name, command]));

export function isCommandName(value: string): value is PhotoCommandName {
  return COMMAND_MAP.has(value);
}

/** One line per command with its argument names, for the model-facing schema and descriptions. */
export const COMMAND_REFERENCE = COMMANDS.map((command) => {
  const args = Object.keys(command.fields);
  const list = args.length > 0 ? `(${args.join(", ")})` : "(no args)";
  return `${command.name}${list}: ${command.description}`;
}).join(" ");

function requireCommand(name: string): PhotoCommand {
  const command = COMMAND_MAP.get(name);
  if (!command) {
    throw new ToolError(`Unknown command "${name}". Commands: ${COMMAND_NAMES.join(", ")}.`);
  }
  return command;
}

/** Validates one command's arguments without changing a document. Throws an actionable ToolError. */
export function validateCommandArgs(name: string, args: JsonValue | undefined): void {
  const command = requireCommand(name);
  parseCommandFields(command.fields, args);
}

/** Runs one command against a document and returns a new document. */
export function applyCommand(
  doc: PhotoDoc,
  name: string,
  args: JsonValue | undefined,
  context?: CommandContext,
): PhotoDoc {
  return requireCommand(name).apply(doc, args, context);
}

export function parseOperations(value: JsonValue | undefined): PhotoOperation[] {
  if (value === undefined || value === null) {
    throw new ToolError(
      '"operations" is required: an ordered list of { command, args } objects (1 to 30).',
    );
  }
  if (!Array.isArray(value)) {
    throw new ToolError('"operations" must be an array of { command, args } objects.');
  }
  if (value.length === 0) {
    throw new ToolError('"operations" must contain at least 1 command.');
  }
  if (value.length > MAX_OPERATIONS) {
    throw new ToolError(
      `At most ${MAX_OPERATIONS} operations are allowed (got ${value.length}).`,
    );
  }
  const operations: PhotoOperation[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const raw = value[index];
    const label = `Operation ${index + 1}`;
    if (!isJsonObject(raw)) {
      throw new ToolError(`${label} must be an object like {"command":"crop","args":{...}}.`);
    }
    for (const key of Object.keys(raw)) {
      if (key !== "command" && key !== "args") {
        throw new ToolError(`${label} has unknown key "${key}". Use only "command" and "args".`);
      }
    }
    const commandRaw = raw["command"];
    if (!isString(commandRaw)) {
      throw new ToolError(`${label} is missing a string "command".`);
    }
    if (!isCommandName(commandRaw)) {
      throw new ToolError(
        `${label} has unknown command "${commandRaw}". Commands: ${COMMAND_NAMES.join(", ")}.`,
      );
    }
    const argsRaw = raw["args"];
    let args: JsonObject = {};
    if (argsRaw !== undefined && argsRaw !== null) {
      if (!isJsonObject(argsRaw)) {
        throw new ToolError(`${label} ("${commandRaw}") "args" must be an object.`);
      }
      args = argsRaw;
    }
    try {
      validateCommandArgs(commandRaw, args);
    } catch (error) {
      if (isToolError(error)) {
        throw new ToolError(`${label} (${commandRaw}): ${error.message}`, { cause: error });
      }
      throw error;
    }
    operations.push({ command: commandRaw, args });
  }
  return operations;
}

/** Applies an ordered list of validated operations, returning the final new document. */
export function applyOperations(
  doc: PhotoDoc,
  operations: readonly PhotoOperation[],
  context?: CommandContext,
): PhotoDoc {
  let current = doc;
  for (const [index, operation] of operations.entries()) {
    try {
      current = applyCommand(current, operation.command, operation.args, context);
    } catch (error) {
      if (isToolError(error)) {
        throw new ToolError(
          `Operation ${index + 1} (${operation.command}): ${error.message}`,
          { cause: error },
        );
      }
      throw error;
    }
  }
  return current;
}

export function commandSchema(command: PhotoCommand): CommandJsonSchema {
  const properties: Record<string, CommandSchemaProperty> = {};
  const required: string[] = [];
  for (const [key, field] of Object.entries(command.fields)) {
    const property: CommandSchemaProperty = {
      type: field.type,
      description: field.description,
    };
    if (field.enum) property.enum = field.enum;
    if (field.minimum !== undefined) property.minimum = field.minimum;
    if (field.maximum !== undefined) property.maximum = field.maximum;
    if (field.multipleOf !== undefined) property.multipleOf = field.multipleOf;
    if (field.pattern !== undefined) property.pattern = field.pattern;
    if (field.default !== undefined) property.default = field.default;
    properties[key] = property;
    if (field.required === true) required.push(key);
  }
  const schema: CommandJsonSchema = {
    type: "object",
    properties,
    additionalProperties: false,
  };
  if (required.length > 0) schema.required = required;
  return schema;
}

/** Compact summary of the document for the model and WebMCP callers. */
export function getState(doc: PhotoDoc): PhotoStateSummary {
  const size = outputSize(doc);
  const layers: PhotoLayerSummary[] = doc.layers.map((layer) => {
    const bounds = layerBounds(layer);
    return {
      id: layer.id,
      kind: layer.kind,
      visible: layer.visible,
      opacity: layer.opacity,
      blendMode: layer.blendMode,
      bounds: {
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
      },
    };
  });
  return {
    width: size.width,
    height: size.height,
    source: { width: doc.source.width, height: doc.source.height },
    crop: { ...doc.crop },
    straighten: doc.straighten,
    geometry: { ...doc.geometry },
    adjustments: { ...doc.adjust },
    filter: doc.filter,
    layers,
  };
}
