import { parseJson } from "#/agent/json";
import { ToolError } from "#/lib/errors";
import { isString } from "#/lib/guards";
import type { JsonValue } from "#/lib/json-value";
import {
  applyOperations,
  createStudioDoc,
  createStudioMeasure,
  exportStudio,
  parseOperations,
  type PdfCommandContext,
  type PdfOperation,
} from "#/tools/pdf/pdf-editor/commands";

import { binaryFile, fileBytes, sizeChange } from "./helpers";
import type { Runner, RunnerFile } from "./types";

function readOperationsValue(values: Record<string, JsonValue>): JsonValue | undefined {
  for (const key of Object.keys(values)) {
    if (key !== "operations") {
      throw new ToolError(`Unknown option "${key}". Valid options: operations.`);
    }
  }
  return values["operations"];
}

function parseOperationsValue(raw: JsonValue | undefined): PdfOperation[] {
  if (raw === undefined || raw === null) {
    throw new ToolError(
      '"operations" is required: an ordered list of { command, args } objects (1 to 30).',
    );
  }
  if (isString(raw)) {
    const parsed = parseJson(raw);
    if (parsed === null) {
      throw new ToolError(
        '"operations" must be valid JSON: an array of { command, args } objects.',
      );
    }
    return parseOperations(parsed);
  }
  return parseOperations(raw);
}

function pageLine(width: number, height: number, rotation: number): string {
  const size = `${Math.round(width * 10) / 10}×${Math.round(height * 10) / 10} pt`;
  return rotation === 0 ? size : `${size} rotated ${rotation}°`;
}

const pdfEditorRunner: Runner<Record<string, JsonValue>> = {
  slug: "pdf-editor",
  minFiles: 1,
  maxFiles: 1,

  async run({ values, files, signal, onProgress }) {
    signal.throwIfAborted();
    if (files.length === 0) {
      throw new ToolError("Attach one PDF to edit (got 0 files).");
    }
    if (files.length > 1) {
      throw new ToolError(`PDF Studio takes one PDF at a time (got ${files.length} files).`);
    }
    const file = files[0];
    if (!file) throw new ToolError("Attach one PDF to edit (got 0 files).");
    const operations = parseOperationsValue(readOperationsValue(values));
    onProgress?.(0.05, file.name);
    const bytes = await fileBytes(file);
    signal.throwIfAborted();
    const start = await createStudioDoc(bytes);
    const measure = await createStudioMeasure();
    const context: PdfCommandContext = { fileName: file.name, measure, signal };
    const doc = await applyOperations(start, operations, context);
    signal.throwIfAborted();
    onProgress?.(0.85, file.name);
    const result = await exportStudio(doc, context);
    signal.throwIfAborted();
    onProgress?.(1, file.name);
    const output: RunnerFile = binaryFile(result.name, "application/pdf", result.bytes);
    const commandList = operations.map((operation) => operation.command).join(", ");
    const commandCount = operations.length;
    const commands = commandCount === 1 ? "command" : "commands";
    const pages = doc.pages.length === 1 ? "page" : "pages";
    const pageDetails = doc.pages
      .map((page) => `p${page.page} ${pageLine(page.width, page.height, page.rotation)}`)
      .join(", ");
    const edits = result.edits === 1 ? "1 edit" : `${result.edits} edits`;
    const summary = `Edited ${file.name} with ${commandCount} ${commands} (${commandList}) → ${doc.pages.length} ${pages}, ${edits}, ${sizeChange(file.blob.size, result.bytes.byteLength)}. Pages: ${pageDetails}.`;
    return { outputs: [output], summary };
  },
};

export default pdfEditorRunner;
