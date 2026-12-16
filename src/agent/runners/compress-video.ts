import { inspectVideo, runVideoJob, videoCapabilities } from "@/engines/video-transcode";
import { ToolError } from "@/lib/errors";
import { fields } from "@/tools/media/compress-video/options";
import {
  outputName,
  outputRequest,
  planCompression,
  progressLabel,
} from "@/tools/media/compress-video/logic";
import { s } from "@/tools/media/compress-video/strings";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";

export default defineRunner(fields, {
  slug: "compress-video",
  minFiles: 1,
  maxFiles: 1,

  async run({ values, files, signal, onProgress }) {
    const [file] = files;
    if (!file) throw new ToolError("Attach a video to compress.");
    onProgress?.(0, s.opening);
    const facts = await inspectVideo(file.blob, { signal });
    signal.throwIfAborted();
    onProgress?.(0, s.checking);
    const caps = await videoCapabilities(file.blob, facts, outputRequest(facts, values), {
      signal,
    });
    signal.throwIfAborted();
    const { plan } = planCompression(facts, values, caps);
    const label = progressLabel(plan);
    onProgress?.(0, label);
    const blob = await runVideoJob(file.blob, facts, plan, {
      signal,
      onProgress: (fraction) => onProgress?.(fraction, label),
    });
    signal.throwIfAborted();
    return {
      outputs: [{ name: outputName(file.name, plan.extension), type: plan.mime, blob }],
      summary: `Compressed ${file.name}: ${sizeChange(file.blob.size, blob.size)}.`,
    };
  },
});
