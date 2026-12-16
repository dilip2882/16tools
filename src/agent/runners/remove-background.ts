import { removeBackground } from "@/engines/background-removal";
import { ToolError } from "@/lib/errors";
import { fields } from "@/tools/image/remove-background/options";
import {
  outputName,
  progressFraction,
  progressLabel,
  resolveBackground,
} from "@/tools/image/remove-background/logic";
import { s } from "@/tools/image/remove-background/strings";

import { defineRunner } from "./define";
import type { RunnerFile } from "./types";

export default defineRunner(fields, {
  slug: "remove-background",
  minFiles: 1,
  maxFiles: 1,

  async run({ values, files, signal, onProgress }) {
    const [file] = files;
    if (!file) throw new ToolError("This tool needs one image.");
    signal.throwIfAborted();
    const background = resolveBackground(values.background, values.color);
    onProgress?.(0, progressLabel(null));
    const output = await removeBackground(file.blob, {
      model: values.model,
      background,
      signal,
      onProgress: (event) => {
        if (!onProgress) return;
        const fraction = event.stage === "done" ? 1 : (progressFraction(event) ?? 0);
        onProgress(fraction, progressLabel(event));
      },
    });
    const result: RunnerFile = {
      name: outputName(file.name),
      type: "image/png",
      blob: output.blob,
    };
    const model = s.modelName(output.model);
    const backend = s.backendName(output.backend);
    return {
      outputs: [result],
      summary: `Background removed from ${file.name} (${output.width} × ${output.height} px) with ${model} on ${backend}.`,
    };
  },
});
