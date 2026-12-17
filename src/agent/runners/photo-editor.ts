import { parseJson } from "#/agent/json";
import { decodeImage, type ImageFormat } from "#/engines/image-canvas";
import { ToolError } from "#/lib/errors";
import { isString } from "#/lib/guards";
import type { JsonValue } from "#/lib/json-value";
import {
  applyOperations,
  parseOperations,
  type PhotoOperation,
} from "#/tools/image/photo-editor/commands";
import { exportPhoto, samplePixels } from "#/tools/image/photo-editor/draw";
import {
  EXPORT_INFO,
  exportName,
  initialDoc,
  type ExportFormat,
} from "#/tools/image/photo-editor/logic";

import { sizeChange } from "./helpers";
import type { Runner, RunnerFile } from "./types";

const QUALITY = 92;

const FORMAT_LABEL: Record<ExportFormat, string> = {
  png: "PNG",
  jpeg: "JPEG",
  webp: "WebP",
};

function readOperationsValue(values: Record<string, JsonValue>): JsonValue | undefined {
  for (const key of Object.keys(values)) {
    if (key !== "operations") {
      throw new ToolError(`Unknown option "${key}". Valid options: operations.`);
    }
  }
  return values["operations"];
}

function parseOperationsValue(raw: JsonValue | undefined): PhotoOperation[] {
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

function outputFormatOf(format: ImageFormat | null): ExportFormat {
  if (format === "jpeg") return "jpeg";
  if (format === "webp") return "webp";
  return "png";
}

const photoEditorRunner: Runner<Record<string, JsonValue>> = {
  slug: "photo-editor",
  minFiles: 1,
  maxFiles: 1,

  async run({ values, files, signal, onProgress }) {
    signal.throwIfAborted();
    if (files.length === 0) {
      throw new ToolError("Attach one image to edit (got 0 files).");
    }
    if (files.length > 1) {
      throw new ToolError(`Photo Editor takes one image at a time (got ${files.length} files).`);
    }
    const file = files[0];
    if (!file) throw new ToolError("Attach one image to edit (got 0 files).");
    const operations = parseOperationsValue(readOperationsValue(values));
    onProgress?.(0.05, file.name);
    const image = await decodeImage(file.blob, { signal });
    try {
      signal.throwIfAborted();
      const format = outputFormatOf(image.format);
      const start = initialDoc({ width: image.width, height: image.height });
      const needsPixels = operations.some((operation) => operation.command === "auto_enhance");
      const context = needsPixels ? { pixels: samplePixels(image.bitmap) } : undefined;
      const doc = applyOperations(start, operations, context);
      const result = await exportPhoto(image.bitmap, doc, format, QUALITY);
      signal.throwIfAborted();
      onProgress?.(1, file.name);
      const output: RunnerFile = {
        name: exportName(file.name, format),
        type: EXPORT_INFO[format].type,
        blob: result.blob,
      };
      const commandList = operations.map((operation) => operation.command).join(", ");
      const count = operations.length === 1 ? "operation" : "operations";
      const summary = `Edited ${file.name} with ${operations.length} ${count} (${commandList}) → ${result.width} × ${result.height} ${FORMAT_LABEL[format]}, ${sizeChange(file.blob.size, result.blob.size)}.`;
      return { outputs: [output], summary };
    } finally {
      image.close();
    }
  },
};

export default photoEditorRunner;
