import { inspectVideo, prepareJob, runVideoJob } from "@/engines/video-transcode";
import { ToolError } from "@/lib/errors";
import { fields } from "@/tools/media/video-converter/options";
import { outputName, progressLabel, requestFor } from "@/tools/media/video-converter/logic";
import { s } from "@/tools/media/video-converter/strings";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";

export default defineRunner(fields, {
  slug: "video-converter",
  minFiles: 1,
  maxFiles: 1,

  async run({ values, files, signal, onProgress }) {
    const [file] = files;
    if (!file) throw new ToolError("Attach a video to convert.");
    onProgress?.(0, s.opening);
    const facts = await inspectVideo(file.blob, { signal });
    signal.throwIfAborted();
    onProgress?.(0, s.checking);
    const plan = await prepareJob(file.blob, facts, requestFor(values), { signal });
    signal.throwIfAborted();
    const label = progressLabel(plan);
    onProgress?.(0, label);
    const blob = await runVideoJob(file.blob, facts, plan, {
      signal,
      onProgress: (fraction) => onProgress?.(fraction, label),
    });
    signal.throwIfAborted();
    return {
      outputs: [{ name: outputName(file.name, plan.extension), type: plan.mime, blob }],
      summary: `Converted ${file.name} to ${plan.container.toUpperCase()}: ${sizeChange(file.blob.size, blob.size)}.`,
    };
  },
});
