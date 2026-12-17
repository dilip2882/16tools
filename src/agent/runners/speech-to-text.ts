import {
  parseLanguage,
  parseModelId,
  parseTask,
  toSrt,
  transcribe,
} from "#/engines/speech-to-text";
import { ToolError } from "#/lib/errors";
import { outputName, progressFraction, progressLabel } from "#/tools/media/speech-to-text/logic";
import { fields } from "#/tools/media/speech-to-text/options";

import { defineRunner } from "./define";
import { clampSummary } from "./helpers";
import type { RunnerFile } from "./types";

export default defineRunner(fields, {
  slug: "speech-to-text",
  minFiles: 1,
  maxFiles: 1,

  async run({ values, files, signal, onProgress }) {
    const [file] = files;
    if (!file) throw new ToolError("This tool needs one audio or video file.");
    signal.throwIfAborted();
    onProgress?.(0, progressLabel(null));
    const output = await transcribe(file.blob, {
      model: parseModelId(values.model),
      language: parseLanguage(values.language),
      task: parseTask(values.task),
      signal,
      onProgress: (event) => {
        if (!onProgress) return;
        const fraction = event.stage === "done" ? 1 : (progressFraction(event) ?? 0);
        onProgress(fraction, progressLabel(event));
      },
    });
    const srt: RunnerFile = {
      name: outputName(file.name, "srt"),
      type: "application/x-subrip",
      blob: new Blob([toSrt(output.segments, output.duration)], {
        type: "application/x-subrip;charset=utf-8",
      }),
    };
    const text = output.text.trim();
    return {
      outputs: [srt],
      summary: clampSummary(text.length > 0 ? text : `No speech was detected in ${file.name}.`),
    };
  },
});
