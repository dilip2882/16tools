import { ToolError } from "#/lib/errors";
import { isFunction, isRecord } from "#/lib/guards";
import type { JsonValue } from "#/lib/json-value";
import {
  COMMAND_NAMES,
  COMMAND_REFERENCE,
  MAX_OPERATIONS,
  type PdfStateSummary,
} from "./commands";

export interface PdfExportSummary {
  name: string;
  type: string;
  size: number;
  pageCount: number;
  edits: number;
}

export interface PdfEditorController {
  getState(): Promise<PdfStateSummary>;
  runOperations(operations: JsonValue): Promise<PdfStateSummary>;
  exportPdf(): Promise<PdfExportSummary>;
}

export interface PdfToolFailure {
  ok: false;
  error: string;
}

export interface PdfStateToolResult {
  ok: true;
  state: PdfStateSummary;
}

export interface PdfRunToolResult {
  ok: true;
  applied: number;
  state: PdfStateSummary;
}

export interface PdfExportToolResult extends PdfExportSummary {
  ok: true;
}

export type PdfToolResult =
  | PdfToolFailure
  | PdfStateToolResult
  | PdfRunToolResult
  | PdfExportToolResult;

export interface WebMcpAnnotations {
  readOnlyHint?: boolean;
  untrustedContentHint?: boolean;
  consequentialHint?: boolean;
}

export interface WebMcpNaturalLanguageProperties {
  title: string;
  description: string;
  inputSchema: JsonValue;
  outputSchema: JsonValue;
  annotations: WebMcpAnnotations;
}

export interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: JsonValue;
  outputSchema: JsonValue;
  annotations: WebMcpAnnotations;
  naturalLanguageProperties: WebMcpNaturalLanguageProperties;
  execute: (input: JsonValue | undefined) => Promise<PdfToolResult>;
}

interface RegisterOptions {
  signal?: AbortSignal;
}

type RegisterResult = Promise<void> | void;

interface RegisterTool {
  (tool: WebMcpToolDefinition, options?: RegisterOptions): RegisterResult;
}

interface UnregisterTool {
  (name: string): RegisterResult;
}

interface ModelContext {
  registerTool: RegisterTool;
  unregisterTool?: UnregisterTool;
}

type JsonObject = Record<string, JsonValue>;

function isRegisterTool(value: unknown): value is RegisterTool {
  return isFunction(value);
}

function isUnregisterTool(value: unknown): value is UnregisterTool {
  return isFunction(value);
}

function isModelContext(value: unknown): value is ModelContext {
  if (!isRecord(value)) return false;
  const register = value["registerTool"];
  const unregister = value["unregisterTool"];
  if (!isRegisterTool(register)) return false;
  if (unregister !== undefined && !isUnregisterTool(unregister)) return false;
  return true;
}

interface ToolManagerHolder {
  toolManager: ModelContext;
}

function hasToolManager(value: unknown): value is ToolManagerHolder {
  if (!isRecord(value)) return false;
  return isModelContext(value["toolManager"]);
}

function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return isRecord<JsonObject>(value);
}

function findModelContext(): ModelContext | null {
  const scope = globalThis;
  if ("document" in scope) {
    const documentObject = scope.document;
    if (isRecord(documentObject)) {
      const candidate = documentObject["modelContext"];
      if (isModelContext(candidate)) return candidate;
    }
  }
  if ("navigator" in scope) {
    const navigatorObject = scope.navigator;
    if (isRecord(navigatorObject)) {
      const candidate = navigatorObject["modelContext"];
      if (isModelContext(candidate)) return candidate;
    }
  }
  if (hasToolManager(scope)) return scope.toolManager;
  return null;
}

const EMPTY_INPUT_SCHEMA: JsonValue = {
  type: "object",
  properties: {},
  additionalProperties: false,
};

const STATE_OUTPUT_SCHEMA: JsonValue = {
  type: "object",
  properties: {
    ok: { type: "boolean" },
    state: { type: "object" },
    error: { type: "string" },
  },
  required: ["ok"],
};

const RUN_OUTPUT_SCHEMA: JsonValue = {
  type: "object",
  properties: {
    ok: { type: "boolean" },
    applied: { type: "number" },
    state: { type: "object" },
    error: { type: "string" },
  },
  required: ["ok"],
};

const EXPORT_OUTPUT_SCHEMA: JsonValue = {
  type: "object",
  properties: {
    ok: { type: "boolean" },
    name: { type: "string" },
    type: { type: "string" },
    size: { type: "number" },
    pageCount: { type: "number" },
    edits: { type: "number" },
    error: { type: "string" },
  },
  required: ["ok"],
};

function runInputSchema(): JsonValue {
  return {
    type: "object",
    properties: {
      operations: {
        type: "array",
        description: COMMAND_REFERENCE,
        minItems: 1,
        maxItems: MAX_OPERATIONS,
        items: {
          type: "object",
          properties: {
            command: { type: "string", enum: [...COMMAND_NAMES] },
            args: { type: "object", description: "Arguments for the command." },
          },
          required: ["command"],
          additionalProperties: false,
        },
      },
    },
    required: ["operations"],
    additionalProperties: false,
  };
}

interface RunInputResult {
  operations: JsonValue;
  count: number;
}

function parseRunInput(input: JsonValue | undefined): RunInputResult {
  const value: JsonValue = input ?? {};
  if (!isJsonObject(value)) throw new ToolError("Arguments must be a JSON object.");
  for (const key of Object.keys(value)) {
    if (key !== "operations") {
      throw new ToolError(`Unknown option "${key}". Valid options: operations.`);
    }
  }
  const operations = value["operations"];
  if (operations === undefined) {
    throw new ToolError(
      '"operations" is required: an ordered list of { command, args } objects (1 to 30).',
    );
  }
  if (!Array.isArray(operations)) {
    throw new ToolError('"operations" must be an array of { command, args } objects.');
  }
  return { operations, count: operations.length };
}

function parseEmptyInput(input: JsonValue | undefined): void {
  const value: JsonValue = input ?? {};
  if (!isJsonObject(value)) throw new ToolError("Arguments must be a JSON object.");
  for (const key of Object.keys(value)) {
    throw new ToolError(`Unknown option "${key}". This tool takes no arguments.`);
  }
}

function defineTool(options: {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonValue;
  outputSchema: JsonValue;
  annotations: WebMcpAnnotations;
  execute: (input: JsonValue | undefined) => Promise<PdfToolResult>;
}): WebMcpToolDefinition {
  return {
    name: options.name,
    description: options.description,
    inputSchema: options.inputSchema,
    outputSchema: options.outputSchema,
    annotations: options.annotations,
    naturalLanguageProperties: {
      title: options.title,
      description: options.description,
      inputSchema: options.inputSchema,
      outputSchema: options.outputSchema,
      annotations: options.annotations,
    },
    execute: options.execute,
  };
}

function createPdfEditorTools(controller: PdfEditorController): WebMcpToolDefinition[] {
  const readAnnotations: WebMcpAnnotations = {
    readOnlyHint: true,
    consequentialHint: false,
  };
  const writeAnnotations: WebMcpAnnotations = {
    readOnlyHint: false,
    consequentialHint: false,
  };
  const exportAnnotations: WebMcpAnnotations = {
    readOnlyHint: true,
    consequentialHint: true,
  };
  const getStateTool = defineTool({
    name: "pdf_editor_get_state",
    title: "Read PDF Studio state",
    description:
      "Read the open PDF Studio document's page count, each page's displayed size in points, rotation and edit count, plus whether undo and redo are available.",
    inputSchema: EMPTY_INPUT_SCHEMA,
    outputSchema: STATE_OUTPUT_SCHEMA,
    annotations: readAnnotations,
    async execute(input) {
      try {
        parseEmptyInput(input);
        return { ok: true, state: await controller.getState() };
      } catch (error) {
        const message =
          error instanceof Error && error.message.length > 0
            ? error.message
            : "The PDF Studio state could not be read.";
        return { ok: false, error: message };
      }
    },
  });
  const runTool = defineTool({
    name: "pdf_editor_run",
    title: "Edit the PDF",
    description: `Apply an ordered list of PDF Studio commands (max ${MAX_OPERATIONS}) to the open PDF. ${COMMAND_REFERENCE}`,
    inputSchema: runInputSchema(),
    outputSchema: RUN_OUTPUT_SCHEMA,
    annotations: writeAnnotations,
    async execute(input) {
      try {
        const parsed = parseRunInput(input);
        const state = await controller.runOperations(parsed.operations);
        return { ok: true, applied: parsed.count, state };
      } catch (error) {
        const message =
          error instanceof Error && error.message.length > 0
            ? error.message
            : "The PDF Studio command failed.";
        return { ok: false, error: message };
      }
    },
  });
  const exportTool = defineTool({
    name: "pdf_editor_export",
    title: "Export the PDF",
    description:
      "Export the open PDF with the current edits and download it with the edited file name.",
    inputSchema: EMPTY_INPUT_SCHEMA,
    outputSchema: EXPORT_OUTPUT_SCHEMA,
    annotations: exportAnnotations,
    async execute(input) {
      try {
        parseEmptyInput(input);
        const summary = await controller.exportPdf();
        return { ok: true, ...summary };
      } catch (error) {
        const message =
          error instanceof Error && error.message.length > 0
            ? error.message
            : "The PDF could not be exported.";
        return { ok: false, error: message };
      }
    },
  });
  return [getStateTool, runTool, exportTool];
}

/**
 * Registers the PDF Studio WebMCP tools while a PDF is open. Returns a cleanup function;
 * when the browser has no WebMCP model context this is a no-op.
 */
export function registerPdfEditorTools(controller: PdfEditorController): () => void {
  const context = findModelContext();
  if (!context) return () => {};
  const abort = new AbortController();
  const tools = createPdfEditorTools(controller);
  for (const tool of tools) {
    try {
      const result = context.registerTool(tool, { signal: abort.signal });
      if (result instanceof Promise) void result.catch(() => undefined);
    } catch {
      // Registration is best-effort; the editor works without it.
    }
  }
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    abort.abort();
    const unregister = context.unregisterTool;
    if (unregister) {
      for (const tool of tools) {
        try {
          const result = unregister(tool.name);
          if (result instanceof Promise) void result.catch(() => undefined);
        } catch {
          // Ignore cleanup failures from the browser WebMCP API.
        }
      }
    }
  };
}
