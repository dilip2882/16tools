import { clamp } from "#/lib/format";
import { isToolError, ToolError } from "#/lib/errors";
import { defaultValues } from "#/lib/fields";
import { isBoolean, isFiniteNumber, isRecord, isString } from "#/lib/guards";
import type { JsonValue } from "#/lib/json-value";
import { context2d, createCanvas } from "#/lib/files";
import { code } from "#/lib/strings";
import {
  openPdf,
  parsePageRanges,
  rotatePages,
  savePdf,
  writeDocuments,
  type PDFDocument,
  type PlannedPage,
  type Rotation,
} from "#/engines/pdf-pages";
import { clampMark, type Size } from "#/engines/page-marks";
import { readGeometry } from "#/engines/pdf-page-geometry";
import { canvasTextRasterizer, displaySize, type TextRasterizer } from "#/engines/pdf-stamp";
import { fields as headerFooterFields, type Options as HeaderOptions } from "#/tools/pdf/pdf-header-footer/options";
import { addHeaderFooter } from "#/tools/pdf/pdf-header-footer/logic";
import {
  MOST_UNDO,
  MOST_TEXT,
  countByPage,
  drawPages,
  editedName,
  editPdf,
  fitText,
  measureWith,
  rasterizeRuns,
  readFontTable,
  LINE_HEIGHT,
  TEXT_PAD,
  minTextWidth,
  type Annotation,
  type Face,
  type Highlight,
  type HighlightColor,
  type Measure,
  type Outline,
  type TextNote,
} from "./logic";
import {
  DOC_SOURCE,
  deletePagesAnnotations,
  deletePagesPlan,
  duplicatePageAnnotations,
  duplicatePagePlan,
  insertBlankAnnotations,
  insertBlankPlan,
  movePageAnnotations,
  movePagePlan,
} from "./studio";
import { s } from "./strings";

export const COMMAND_NAMES = [
  "rotate_pages",
  "delete_pages",
  "move_page",
  "duplicate_page",
  "insert_blank_page",
  "add_text",
  "add_rectangle",
  "highlight",
  "add_page_numbers",
  "list_pages",
  "undo",
  "redo",
] as const;

export type PdfCommandName = (typeof COMMAND_NAMES)[number];

export const MAX_OPERATIONS = 30;
export const DEFAULT_PAGE_SIZE: Size = { width: 595, height: 842 };

type JsonObject = Record<string, JsonValue>;
type CommandScalar = string | number | boolean;

export interface PageSize {
  width: number;
  height: number;
}

type CommandValue = CommandScalar | PageSize;
export type CommandValues = ReadonlyMap<string, CommandValue>;

export interface CommandField {
  type: "string" | "number" | "boolean" | "size";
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
  type: "string" | "number" | "boolean" | "object";
  description: string;
  enum?: readonly (string | number)[];
  minimum?: number;
  maximum?: number;
  multipleOf?: number;
  pattern?: string;
  default?: CommandScalar;
  properties?: Record<string, CommandSchemaProperty>;
  required?: readonly string[];
}

export interface CommandJsonSchema {
  type: "object";
  properties: Record<string, CommandSchemaProperty>;
  required?: string[];
  additionalProperties: false;
}

export interface PdfPageInfo {
  page: number;
  width: number;
  height: number;
  rotation: number;
}

export interface PdfPageSummary extends PdfPageInfo {
  edits: number;
}

export interface PdfStateSummary {
  pageCount: number;
  pages: PdfPageSummary[];
  edits: number;
  canUndo: boolean;
  canRedo: boolean;
}

export interface PdfDocSnapshot {
  bytes: Uint8Array<ArrayBuffer>;
  annotations: readonly Annotation[];
  pages: readonly PdfPageInfo[];
  minted: number;
}

export interface PdfStudioDoc extends PdfDocSnapshot {
  past: readonly PdfDocSnapshot[];
  future: readonly PdfDocSnapshot[];
}

export interface PdfCommandContext {
  fileName?: string;
  measure?: Measure;
  rasterizer?: TextRasterizer;
  signal?: AbortSignal;
  now?: Date;
}

export interface PdfCommand {
  name: PdfCommandName;
  description: string;
  fields: CommandFields;
  apply(
    doc: PdfStudioDoc,
    args: JsonValue | undefined,
    context?: PdfCommandContext,
  ): Promise<PdfStudioDoc>;
}

export interface PdfOperation {
  command: PdfCommandName;
  args: JsonObject;
}

export interface PdfExportResult {
  bytes: Uint8Array<ArrayBuffer>;
  name: string;
  pageCount: number;
  edits: number;
  hadDigitalSignature: boolean;
}

const HEX_PATTERN = "^#[0-9a-fA-F]{6}$";
const HEX_COLOR = new RegExp(HEX_PATTERN);
const FONT_FACES = ["sans", "serif", "mono"] as const;
const HIGHLIGHT_COLORS = ["yellow", "green", "pink", "blue"] as const satisfies readonly HighlightColor[];
const PAGE_NUMBER_POSITIONS = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;
type PageNumberPosition = (typeof PAGE_NUMBER_POSITIONS)[number];

const DEVICE_FACES: Record<Face, string> = {
  sans: code`sans-serif`,
  serif: code`serif`,
  mono: code`monospace`,
};

function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return isRecord<JsonObject>(value);
}

function isPageSize(value: unknown): value is PageSize {
  return (
    isRecord(value) &&
    isFiniteNumber(value["width"]) &&
    isFiniteNumber(value["height"])
  );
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
  const values = new Map<string, CommandValue>();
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
          if (field.clamp === true) {
            value = clamp(value, min, max ?? min);
          } else if (max !== undefined) {
            throw new ToolError(`"${key}" must be between ${min} and ${max} (got ${value}).`);
          } else {
            throw new ToolError(`"${key}" must be at least ${min} (got ${value}).`);
          }
        }
        if (max !== undefined && value > max) {
          if (field.clamp === true) {
            value = clamp(value, min ?? max, max);
          } else if (min !== undefined) {
            throw new ToolError(`"${key}" must be between ${min} and ${max} (got ${value}).`);
          } else {
            throw new ToolError(`"${key}" must be at most ${max} (got ${value}).`);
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
      case "size": {
        if (!isJsonObject(rawValue)) {
          throw new ToolError(
            `"${key}" must be an object like {"width": 612, "height": 792} (got ${showValue(rawValue)}).`,
          );
        }
        for (const part of Object.keys(rawValue)) {
          if (part !== "width" && part !== "height") {
            throw new ToolError(
              `Unknown option "${key}.${part}". Valid options: ${key}.width, ${key}.height.`,
            );
          }
        }
        const width = rawValue["width"];
        const height = rawValue["height"];
        if (!isFiniteNumber(width)) {
          throw new ToolError(
            `"${key}.width" must be a number (got ${showValue(width ?? null)}).`,
          );
        }
        if (!isFiniteNumber(height)) {
          throw new ToolError(
            `"${key}.height" must be a number (got ${showValue(height ?? null)}).`,
          );
        }
        values.set(key, { width, height });
        break;
      }
    }
  }
  return values;
}

function numberValue(values: CommandValues, key: string): number {
  const value = values.get(key);
  if (isFiniteNumber(value)) return value;
  throw new ToolError(`"${key}" must be a number.`);
}

function stringValue(values: CommandValues, key: string): string {
  const value = values.get(key);
  if (isString(value)) return value;
  throw new ToolError(`"${key}" must be a string.`);
}

function booleanValue(values: CommandValues, key: string): boolean {
  const value = values.get(key);
  if (isBoolean(value)) return value;
  throw new ToolError(`"${key}" must be true or false.`);
}

function sizeValue(values: CommandValues, key: string): PageSize | undefined {
  const value = values.get(key);
  return isPageSize(value) ? value : undefined;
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
  return value.toLowerCase();
}

function wholeNumberValue(values: CommandValues, key: string): number {
  const value = numberValue(values, key);
  if (!Number.isInteger(value)) {
    throw new ToolError(`"${key}" must be a whole number (got ${value}).`);
  }
  return value;
}

function pageNumberValue(values: CommandValues, key: string, pageCount: number): number {
  const value = wholeNumberValue(values, key);
  if (value < 1 || value > pageCount) {
    throw new ToolError(`"${key}" must be between 1 and ${pageCount} (got ${value}).`);
  }
  return value;
}

function rotationValue(value: number): Rotation {
  if (value === 90) return 90;
  if (value === 180) return 180;
  if (value === 270) return 270;
  throw new ToolError(`"degrees" must be one of 90, 180, 270 (got ${value}).`);
}

function pageInfoOf(doc: PdfStudioDoc, page: number): PdfPageInfo {
  const info = doc.pages[page - 1];
  if (!info) throw new ToolError(s.noSuchPage(page, doc.pages.length));
  return info;
}

function shownSizeOf(info: PdfPageInfo): Size {
  return { width: info.width, height: info.height };
}

function describePages(document: PDFDocument): PdfPageInfo[] {
  return document.getPages().map((page, index) => {
    const geometry = readGeometry(page);
    const shown = displaySize({ ...geometry.visible, rotation: geometry.rotation });
    return { page: index + 1, width: shown.width, height: shown.height, rotation: geometry.rotation };
  });
}

export async function readPageInfos(bytes: Uint8Array<ArrayBuffer>): Promise<PdfPageInfo[]> {
  const document = await openPdf(bytes);
  return describePages(document);
}

export async function createStudioDoc(bytes: Uint8Array<ArrayBuffer>): Promise<PdfStudioDoc> {
  return {
    bytes,
    annotations: [],
    pages: await readPageInfos(bytes),
    minted: 0,
    past: [],
    future: [],
  };
}

export function getState(doc: PdfStudioDoc): PdfStateSummary {
  const byPage = countByPage(doc.annotations);
  return {
    pageCount: doc.pages.length,
    pages: doc.pages.map((page) => ({ ...page, edits: byPage.get(page.page) ?? 0 })),
    edits: doc.annotations.length,
    canUndo: doc.past.length > 0,
    canRedo: doc.future.length > 0,
  };
}

function snapshotOf(doc: PdfStudioDoc): PdfDocSnapshot {
  return {
    bytes: doc.bytes,
    annotations: doc.annotations,
    pages: doc.pages,
    minted: doc.minted,
  };
}

function commitDoc(doc: PdfStudioDoc, patch: Partial<PdfDocSnapshot>): PdfStudioDoc {
  return {
    ...doc,
    ...patch,
    past: [...doc.past, snapshotOf(doc)].slice(-MOST_UNDO),
    future: [],
  };
}

function fallbackDevice(text: string, _face: Face, _bold: boolean, size: number): number {
  return Array.from(text).length * size * 0.5;
}

function hasCanvasDocument(): boolean {
  if (!("document" in globalThis)) return false;
  const scope: unknown = globalThis.document;
  if (!isRecord(scope)) return false;
  return "createElement" in scope;
}

function deviceMeasure(): Measure["device"] {
  if (!hasCanvasDocument()) return fallbackDevice;
  try {
    const context = context2d(createCanvas(1, 1));
    return (text, face, bold, size) => {
      context.font = code`${bold ? "700 " : ""}100px ${DEVICE_FACES[face]}`;
      return (context.measureText(text).width * size) / 100;
    };
  } catch {
    // A document without canvas support (or a test stub) measures with the fallback.
    return fallbackDevice;
  }
}

let studioMeasure: Promise<Measure> | null = null;

export function createStudioMeasure(): Promise<Measure> {
  studioMeasure ??= (async () => measureWith(await readFontTable(), deviceMeasure()))();
  return studioMeasure;
}

async function writePlanBytes(
  doc: PdfStudioDoc,
  plan: PlannedPage[],
  context: PdfCommandContext | undefined,
): Promise<Uint8Array<ArrayBuffer>> {
  context?.signal?.throwIfAborted();
  const written = await writeDocuments(
    [{ id: DOC_SOURCE, name: context?.fileName, data: doc.bytes }],
    [plan],
    { signal: context?.signal },
  );
  const bytes = written[0];
  if (!bytes) throw new ToolError(s.onlyPage);
  return bytes;
}

const rotatePagesFields = {
  pages: {
    type: "string",
    description: 'Pages to rotate: "all" or a list such as "1,3-5".',
    required: true,
  },
  degrees: {
    type: "number",
    description: "Clockwise rotation in degrees: 90, 180 or 270.",
    required: true,
    enum: [90, 180, 270],
  },
} satisfies CommandFields;

const deletePagesFields = {
  pages: {
    type: "string",
    description: 'Pages to delete: "all" or a list such as "1,3-5". At least one page must remain.',
    required: true,
  },
} satisfies CommandFields;

const movePageFields = {
  from: {
    type: "number",
    description: "1-based page number to move.",
    required: true,
    minimum: 1,
  },
  to: {
    type: "number",
    description: "1-based position to move the page to.",
    required: true,
    minimum: 1,
  },
} satisfies CommandFields;

const duplicatePageFields = {
  page: {
    type: "number",
    description: "1-based page number to duplicate.",
    required: true,
    minimum: 1,
  },
} satisfies CommandFields;

const insertBlankPageFields = {
  after: {
    type: "number",
    description: "1-based page number to insert after; 0 inserts at the front.",
    required: true,
    minimum: 0,
  },
  size: {
    type: "size",
    description:
      'Page size in PDF points, {"width": 612, "height": 792}. Defaults to the size of the page it follows, or A4.',
  },
} satisfies CommandFields;

const addTextFields = {
  page: {
    type: "number",
    description: "1-based page number to add the text to.",
    required: true,
    minimum: 1,
  },
  x: {
    type: "number",
    description: "Left edge of the text box in PDF points from the page's left edge, as displayed.",
    required: true,
    minimum: 0,
  },
  y: {
    type: "number",
    description: "Top edge of the text box in PDF points from the page's top edge, as displayed.",
    required: true,
    minimum: 0,
  },
  text: {
    type: "string",
    description: "Text to draw.",
    required: true,
  },
  size: {
    type: "number",
    description: "Font size in PDF points (6 to 96, default 12).",
    default: 12,
    minimum: 6,
    maximum: 96,
    clamp: true,
  },
  color: {
    type: "string",
    description: "Text colour as #rrggbb (default #111111).",
    default: "#111111",
    pattern: HEX_PATTERN,
  },
  font: {
    type: "string",
    description: "Font family: sans (Helvetica), serif (Times) or mono (Courier) (default sans).",
    default: "sans",
    enum: FONT_FACES,
  },
  bold: {
    type: "boolean",
    description: "Draw the text in bold (default false).",
    default: false,
  },
} satisfies CommandFields;

const addRectangleFields = {
  page: {
    type: "number",
    description: "1-based page number to draw the rectangle on.",
    required: true,
    minimum: 1,
  },
  x: {
    type: "number",
    description: "Left edge in PDF points from the page's left edge, as displayed.",
    required: true,
    minimum: 0,
  },
  y: {
    type: "number",
    description: "Top edge in PDF points from the page's top edge, as displayed.",
    required: true,
    minimum: 0,
  },
  width: {
    type: "number",
    description: "Rectangle width in PDF points.",
    required: true,
    minimum: 0,
  },
  height: {
    type: "number",
    description: "Rectangle height in PDF points.",
    required: true,
    minimum: 0,
  },
  color: {
    type: "string",
    description: "Outline colour as #rrggbb (default #d92d20).",
    default: "#d92d20",
    pattern: HEX_PATTERN,
  },
} satisfies CommandFields;

const highlightFields = {
  page: {
    type: "number",
    description: "1-based page number to highlight on.",
    required: true,
    minimum: 1,
  },
  x: {
    type: "number",
    description: "Left edge in PDF points from the page's left edge, as displayed.",
    required: true,
    minimum: 0,
  },
  y: {
    type: "number",
    description: "Top edge in PDF points from the page's top edge, as displayed.",
    required: true,
    minimum: 0,
  },
  width: {
    type: "number",
    description: "Highlight width in PDF points.",
    required: true,
    minimum: 0,
  },
  height: {
    type: "number",
    description: "Highlight height in PDF points.",
    required: true,
    minimum: 0,
  },
  color: {
    type: "string",
    description: `Highlight colour: ${HIGHLIGHT_COLORS.join(", ")} (default yellow).`,
    default: "yellow",
    enum: HIGHLIGHT_COLORS,
  },
} satisfies CommandFields;

const addPageNumbersFields = {
  position: {
    type: "string",
    description: `Where each page number goes: ${PAGE_NUMBER_POSITIONS.join(", ")} (default bottom-center).`,
    default: "bottom-center",
    enum: PAGE_NUMBER_POSITIONS,
  },
  start: {
    type: "number",
    description: "Number printed on the first page (default 1).",
    default: 1,
    minimum: 0,
    maximum: 999_999,
  },
} satisfies CommandFields;

const rotatePagesCommand: PdfCommand = {
  name: "rotate_pages",
  description:
    'Rotate one or more pages clockwise by 90, 180 or 270 degrees. "pages" is "all" or a list such as "1,3-5".',
  fields: rotatePagesFields,
  async apply(doc, raw, context) {
    const args = parseCommandFields(rotatePagesFields, raw);
    const pages = stringValue(args, "pages");
    const degrees = rotationValue(numberValue(args, "degrees"));
    const indices = parsePageRanges(pages, doc.pages.length);
    context?.signal?.throwIfAborted();
    const document = await openPdf(doc.bytes);
    await rotatePages(document, indices, degrees);
    const pagesInfo = describePages(document);
    const bytes = await savePdf(document);
    return commitDoc(doc, { bytes, pages: pagesInfo });
  },
};

const deletePagesCommand: PdfCommand = {
  name: "delete_pages",
  description:
    'Delete one or more pages. "pages" is "all" or a list such as "1,3-5". The document must keep at least one page.',
  fields: deletePagesFields,
  async apply(doc, raw, context) {
    const args = parseCommandFields(deletePagesFields, raw);
    const spec = stringValue(args, "pages");
    const selected = parsePageRanges(spec, doc.pages.length).map((index) => index + 1);
    if (selected.length >= doc.pages.length) throw new ToolError(s.onlyPage);
    const plan = deletePagesPlan(doc.pages.length, selected);
    const bytes = await writePlanBytes(doc, plan, context);
    const pages = await readPageInfos(bytes);
    const annotations = deletePagesAnnotations(doc.annotations, selected);
    return commitDoc(doc, { bytes, pages, annotations });
  },
};

const movePageCommand: PdfCommand = {
  name: "move_page",
  description: "Move the page at 1-based page number from to the 1-based position to.",
  fields: movePageFields,
  async apply(doc, raw, context) {
    const args = parseCommandFields(movePageFields, raw);
    const pageCount = doc.pages.length;
    const from = pageNumberValue(args, "from", pageCount);
    const to = pageNumberValue(args, "to", pageCount);
    if (from === to) return doc;
    const plan = movePagePlan(pageCount, from, to);
    const bytes = await writePlanBytes(doc, plan, context);
    const pages = await readPageInfos(bytes);
    const annotations = movePageAnnotations(doc.annotations, from, to);
    return commitDoc(doc, { bytes, pages, annotations });
  },
};

const duplicatePageCommand: PdfCommand = {
  name: "duplicate_page",
  description: "Duplicate the 1-based page number, placing the copy right after it.",
  fields: duplicatePageFields,
  async apply(doc, raw, context) {
    const args = parseCommandFields(duplicatePageFields, raw);
    const pageCount = doc.pages.length;
    const page = pageNumberValue(args, "page", pageCount);
    const plan = duplicatePagePlan(pageCount, page);
    const bytes = await writePlanBytes(doc, plan, context);
    const pages = await readPageInfos(bytes);
    const copied = duplicatePageAnnotations(doc.annotations, page, doc.minted);
    return commitDoc(doc, {
      bytes,
      pages,
      annotations: copied.annotations,
      minted: copied.minted,
    });
  },
};

const insertBlankPageCommand: PdfCommand = {
  name: "insert_blank_page",
  description:
    "Insert a blank page after the 1-based page number after (0 inserts at the front). Optional size in PDF points defaults to the page it follows, or A4.",
  fields: insertBlankPageFields,
  async apply(doc, raw, context) {
    const args = parseCommandFields(insertBlankPageFields, raw);
    const pageCount = doc.pages.length;
    const after = wholeNumberValue(args, "after");
    if (after < 0 || after > pageCount) {
      throw new ToolError(`"after" must be between 0 and ${pageCount} (got ${after}).`);
    }
    const requested = sizeValue(args, "size");
    if (requested && (!(requested.width > 0) || !(requested.height > 0))) {
      throw new ToolError(
        `"size" needs a positive width and height (got ${requested.width} × ${requested.height}).`,
      );
    }
    const fallback = doc.pages[after - 1];
    const size: Size = requested ?? (fallback ? shownSizeOf(fallback) : DEFAULT_PAGE_SIZE);
    const plan = insertBlankPlan(pageCount, after, size);
    const bytes = await writePlanBytes(doc, plan, context);
    const pages = await readPageInfos(bytes);
    const annotations = insertBlankAnnotations(doc.annotations, after);
    return commitDoc(doc, { bytes, pages, annotations });
  },
};

interface NextAnnotationId {
  id: string;
  minted: number;
}

function nextAnnotationId(doc: PdfStudioDoc): NextAnnotationId {
  const minted = doc.minted + 1;
  return { id: code`e${minted}`, minted };
}

const addTextCommand: PdfCommand = {
  name: "add_text",
  description:
    "Add a text box on a 1-based page. x and y are the top-left corner of the box in PDF points from the page's top-left corner as displayed (y grows downwards). Optional size in points (6 to 96, default 12), colour #rrggbb (default #111111), font sans/serif/mono and bold. Text is kept inside the page.",
  fields: addTextFields,
  async apply(doc, raw, context) {
    const args = parseCommandFields(addTextFields, raw);
    const page = pageNumberValue(args, "page", doc.pages.length);
    const info = pageInfoOf(doc, page);
    const shown = shownSizeOf(info);
    const sourceText = stringValue(args, "text");
    if (sourceText.trim().length === 0) {
      throw new ToolError('"text" must not be empty.');
    }
    if (sourceText.length > MOST_TEXT) throw new ToolError(s.textTooLong(MOST_TEXT));
    const text = sourceText;
    const x = numberValue(args, "x");
    const y = numberValue(args, "y");
    const size = numberValue(args, "size");
    const color = colorValue(stringValue(args, "color"), "color");
    const face = pickUnion(FONT_FACES, stringValue(args, "font"), "font");
    const bold = booleanValue(args, "bold");
    const measure = context?.measure ?? (await createStudioMeasure());
    const { id, minted } = nextAnnotationId(doc);
    const note: TextNote = {
      id,
      page,
      kind: "text",
      text,
      face,
      size,
      bold,
      color,
      auto: true,
      mark: {
        x: x / shown.width,
        y: y / shown.height,
        width: minTextWidth(size) / shown.width,
        height: (size * LINE_HEIGHT + 2 * TEXT_PAD.y) / shown.height,
      },
    };
    const annotation = fitText(note, shown, measure);
    return commitDoc(doc, { annotations: [...doc.annotations, annotation], minted });
  },
};

function boxMark(info: PdfPageInfo, x: number, y: number, width: number, height: number) {
  if (!(width > 0)) throw new ToolError(`"width" must be greater than 0 (got ${width}).`);
  if (!(height > 0)) throw new ToolError(`"height" must be greater than 0 (got ${height}).`);
  const shown = shownSizeOf(info);
  return clampMark({
    x: x / shown.width,
    y: y / shown.height,
    width: width / shown.width,
    height: height / shown.height,
  });
}

const addRectangleCommand: PdfCommand = {
  name: "add_rectangle",
  description:
    "Draw an outlined rectangle on a 1-based page. x, y, width and height are in PDF points from the page's top-left corner as displayed (y grows downwards); colour is the outline #rrggbb.",
  fields: addRectangleFields,
  async apply(doc, raw) {
    const args = parseCommandFields(addRectangleFields, raw);
    const page = pageNumberValue(args, "page", doc.pages.length);
    const info = pageInfoOf(doc, page);
    const mark = boxMark(
      info,
      numberValue(args, "x"),
      numberValue(args, "y"),
      numberValue(args, "width"),
      numberValue(args, "height"),
    );
    const { id, minted } = nextAnnotationId(doc);
    const annotation: Outline = {
      id,
      page,
      kind: "rect",
      mark,
      color: colorValue(stringValue(args, "color"), "color"),
      width: 2,
      fill: null,
    };
    return commitDoc(doc, { annotations: [...doc.annotations, annotation], minted });
  },
};

const highlightCommand: PdfCommand = {
  name: "highlight",
  description:
    "Add a translucent highlight box on a 1-based page. x, y, width and height are in PDF points from the page's top-left corner as displayed (y grows downwards); colour is yellow, green, pink or blue.",
  fields: highlightFields,
  async apply(doc, raw) {
    const args = parseCommandFields(highlightFields, raw);
    const page = pageNumberValue(args, "page", doc.pages.length);
    const info = pageInfoOf(doc, page);
    const mark = boxMark(
      info,
      numberValue(args, "x"),
      numberValue(args, "y"),
      numberValue(args, "width"),
      numberValue(args, "height"),
    );
    const color = pickUnion(HIGHLIGHT_COLORS, stringValue(args, "color"), "color");
    const { id, minted } = nextAnnotationId(doc);
    const annotation: Highlight = { id, page, kind: "highlight", mark, color };
    return commitDoc(doc, { annotations: [...doc.annotations, annotation], minted });
  },
};

const SLOT_BY_POSITION: Record<PageNumberPosition, keyof HeaderOptions> = {
  "top-left": "headerLeft",
  "top-center": "headerCenter",
  "top-right": "headerRight",
  "bottom-left": "footerLeft",
  "bottom-center": "footerCenter",
  "bottom-right": "footerRight",
};

const addPageNumbersCommand: PdfCommand = {
  name: "add_page_numbers",
  description:
    'Write "Page {page} of {pages}" on every page at the chosen position (top-left, top-center, top-right, bottom-left, bottom-center or bottom-right; default bottom-center), starting from start (default 1).',
  fields: addPageNumbersFields,
  async apply(doc, raw, context) {
    const args = parseCommandFields(addPageNumbersFields, raw);
    const position = pickUnion(
      PAGE_NUMBER_POSITIONS,
      stringValue(args, "position"),
      "position",
    );
    const start = wholeNumberValue(args, "start");
    const defaults = defaultValues(headerFooterFields);
    const slot = SLOT_BY_POSITION[position];
    const options: HeaderOptions = {
      ...defaults,
      headerLeft: slot === "headerLeft" ? s.hfPageTemplate : "",
      headerCenter: slot === "headerCenter" ? s.hfPageTemplate : "",
      headerRight: slot === "headerRight" ? s.hfPageTemplate : "",
      footerLeft: slot === "footerLeft" ? s.hfPageTemplate : "",
      footerCenter: slot === "footerCenter" ? s.hfPageTemplate : "",
      footerRight: slot === "footerRight" ? s.hfPageTemplate : "",
      firstNumber: start,
    };
    context?.signal?.throwIfAborted();
    const result = await addHeaderFooter(
      doc.bytes,
      context?.fileName ?? "document.pdf",
      options,
      { signal: context?.signal, now: context?.now },
    );
    return commitDoc(doc, { bytes: result.data });
  },
};

const listPagesCommand: PdfCommand = {
  name: "list_pages",
  description:
    "Report the page count and each page's displayed size in PDF points, rotation and edit count. Takes no arguments and changes nothing.",
  fields: {},
  async apply(doc, raw) {
    parseCommandFields({}, raw);
    return doc;
  },
};

const undoCommand: PdfCommand = {
  name: "undo",
  description: "Undo the last edit in this session. Takes no arguments.",
  fields: {},
  async apply(doc, raw) {
    parseCommandFields({}, raw);
    const previous = doc.past.at(-1);
    if (!previous) return doc;
    return {
      ...doc,
      ...previous,
      past: doc.past.slice(0, -1),
      future: [snapshotOf(doc), ...doc.future],
    };
  },
};

const redoCommand: PdfCommand = {
  name: "redo",
  description: "Redo the last undone edit in this session. Takes no arguments.",
  fields: {},
  async apply(doc, raw) {
    parseCommandFields({}, raw);
    const [next, ...rest] = doc.future;
    if (!next) return doc;
    return {
      ...doc,
      ...next,
      past: [...doc.past, snapshotOf(doc)],
      future: rest,
    };
  },
};

export const COMMANDS: readonly PdfCommand[] = [
  rotatePagesCommand,
  deletePagesCommand,
  movePageCommand,
  duplicatePageCommand,
  insertBlankPageCommand,
  addTextCommand,
  addRectangleCommand,
  highlightCommand,
  addPageNumbersCommand,
  listPagesCommand,
  undoCommand,
  redoCommand,
];

const COMMAND_MAP = new Map<string, PdfCommand>(
  COMMANDS.map((command) => [command.name, command]),
);

export function isCommandName(value: string): value is PdfCommandName {
  return COMMAND_MAP.has(value);
}

/** One line per command with its argument names, for the model-facing schema and descriptions. */
export const COMMAND_REFERENCE = COMMANDS.map((command) => {
  const args = Object.keys(command.fields);
  const list = args.length > 0 ? `(${args.join(", ")})` : "(no args)";
  return `${command.name}${list}: ${command.description}`;
}).join(" ");

function requireCommand(name: string): PdfCommand {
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
export async function applyCommand(
  doc: PdfStudioDoc,
  name: string,
  args: JsonValue | undefined,
  context?: PdfCommandContext,
): Promise<PdfStudioDoc> {
  context?.signal?.throwIfAborted();
  return await requireCommand(name).apply(doc, args, context);
}

export function parseOperations(value: JsonValue | undefined): PdfOperation[] {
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
    throw new ToolError(`At most ${MAX_OPERATIONS} operations are allowed (got ${value.length}).`);
  }
  const operations: PdfOperation[] = [];
  for (const [index, raw] of value.entries()) {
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
export async function applyOperations(
  doc: PdfStudioDoc,
  operations: readonly PdfOperation[],
  context?: PdfCommandContext,
): Promise<PdfStudioDoc> {
  let current = doc;
  for (const [index, operation] of operations.entries()) {
    context?.signal?.throwIfAborted();
    try {
      current = await applyCommand(current, operation.command, operation.args, context);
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

export function commandSchema(command: PdfCommand): CommandJsonSchema {
  const properties: Record<string, CommandSchemaProperty> = {};
  const required: string[] = [];
  for (const [key, field] of Object.entries(command.fields)) {
    let property: CommandSchemaProperty;
    if (field.type === "size") {
      property = {
        type: "object",
        description: field.description,
        properties: {
          width: { type: "number", description: "Width in PDF points." },
          height: { type: "number", description: "Height in PDF points." },
        },
        required: ["width", "height"],
      };
    } else {
      property = {
        type: field.type,
        description: field.description,
      };
      if (field.enum) property.enum = field.enum;
      if (field.minimum !== undefined) property.minimum = field.minimum;
      if (field.maximum !== undefined) property.maximum = field.maximum;
      if (field.multipleOf !== undefined) property.multipleOf = field.multipleOf;
      if (field.pattern !== undefined) property.pattern = field.pattern;
      if (field.default !== undefined) property.default = field.default;
    }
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

/** Exports the document with its annotations baked into the PDF bytes. */
export async function exportStudio(
  doc: PdfDocSnapshot,
  context: PdfCommandContext = {},
): Promise<PdfExportResult> {
  const name = editedName(context.fileName ?? "document.pdf");
  const edits = doc.annotations.filter((item) => item.kind !== "text" || item.text.trim() !== "");
  if (edits.length === 0) {
    return {
      bytes: doc.bytes,
      name,
      pageCount: doc.pages.length,
      edits: 0,
      hadDigitalSignature: false,
    };
  }
  context.signal?.throwIfAborted();
  const measure = context.measure ?? (await createStudioMeasure());
  const sizes = new Map<number, Size>();
  for (const page of doc.pages) sizes.set(page.page, { width: page.width, height: page.height });
  const laid = drawPages(edits, sizes, measure);
  const rasterizer = context.rasterizer ?? canvasTextRasterizer();
  const ready = await rasterizeRuns(laid, rasterizer, context.signal);
  const result = await editPdf(doc.bytes, ready.drawings, ready.images, { signal: context.signal });
  return {
    bytes: result.bytes,
    name,
    pageCount: doc.pages.length,
    edits: edits.length,
    hadDigitalSignature: result.hadDigitalSignature,
  };
}
