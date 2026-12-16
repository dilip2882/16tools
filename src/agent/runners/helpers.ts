import { ToolError } from "@/lib/errors";
import { bytesToBlob, readBytes } from "@/lib/files";
import { formatBytes } from "@/lib/format";

import type { RunnerFile, RunnerInput } from "./types";

const SUMMARY_LIMIT = 4000;

/** Text result for the model, capped at 4,000 characters. */
export function clampSummary(text: string): string {
  if (text.length <= SUMMARY_LIMIT) return text;
  return `${text.slice(0, SUMMARY_LIMIT - 1)}…`;
}

/** The pasted text, or the contents of the single attached text file. */
export async function readInputText<V>(input: RunnerInput<V>): Promise<string> {
  if (input.text !== undefined) return input.text;
  const [file] = input.files;
  if (!file) throw new ToolError("Provide text to process, or attach a text file.");
  return await file.blob.text();
}

export function textFile(name: string, type: string, text: string): RunnerFile {
  return { name, type, blob: new Blob([text], { type }) };
}

export function binaryFile(name: string, type: string, bytes: Uint8Array): RunnerFile {
  return { name, type, blob: bytesToBlob(bytes, type) };
}

export async function fileBytes(file: RunnerFile): Promise<Uint8Array<ArrayBuffer>> {
  return readBytes(file.blob);
}

export function sizeChange(before: number, after: number): string {
  return `${formatBytes(before)} → ${formatBytes(after)}`;
}
