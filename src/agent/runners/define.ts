import { parseToolArguments } from "@/agent/schema";
import { ToolError } from "@/lib/errors";
import type { FieldValue, Fields, FieldValues } from "@/lib/fields";

import type { Runner, RunnerFile } from "./types";

function checkFileCount(files: readonly RunnerFile[], minFiles: number, maxFiles: number): void {
  if (files.length < minFiles) {
    const noun = minFiles === 1 ? "file" : "files";
    throw new ToolError(`This tool needs at least ${minFiles} ${noun} (got ${files.length}).`);
  }
  if (files.length > maxFiles) {
    if (maxFiles === 0) throw new ToolError("This tool does not take files.");
    const noun = maxFiles === 1 ? "file" : "files";
    throw new ToolError(`This tool accepts at most ${maxFiles} ${noun} (got ${files.length}).`);
  }
}

/**
 * Widens a runner typed against its tool's option fields into one the chat can call with plain
 * JSON values. Arguments are validated and defaulted with the same parser the model schema uses.
 */
export function defineRunner<F extends Fields>(
  fields: F,
  runner: Runner<FieldValues<F>>,
): Runner<Record<string, FieldValue>> {
  return {
    slug: runner.slug,
    minFiles: runner.minFiles,
    maxFiles: runner.maxFiles,
    async run(input) {
      input.signal.throwIfAborted();
      checkFileCount(input.files, runner.minFiles, runner.maxFiles);
      const parsed = parseToolArguments(fields, input.values);
      if ("problems" in parsed) throw new ToolError(parsed.problems.join(" "));
      return await runner.run({ ...input, values: parsed.values });
    },
  };
}
