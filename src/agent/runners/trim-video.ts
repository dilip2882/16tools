import {
  inspectVideo,
  makeRequest,
  NO_CAPABILITIES,
  planJob,
  runVideoJob,
  videoCapabilities,
} from "@/engines/video-transcode";
import { ToolError } from "@/lib/errors";
import { formatDuration } from "@/lib/format";
import { fields } from "@/tools/media/trim-video/options";
import { clipName, progressLabel, requestFor } from "@/tools/media/trim-video/logic";
import { s } from "@/tools/media/trim-video/strings";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";

export default defineRunner(fields, {
  slug: "trim-video",
  minFiles: 1,
  maxFiles: 1,

  async run({ values, files, signal, onProgress }) {
    const [file] = files;
    if (!file) throw new ToolError("Attach a video to trim.");
    onProgress?.(0, s.opening);
    const facts = await inspectVideo(file.blob, { signal });
    signal.throwIfAborted();
    const caps = await videoCapabilities(file.blob, facts, makeRequest({ cut: "exact" }), {
      signal,
    }).catch(() => NO_CAPABILITIES);
    signal.throwIfAborted();
    const plan = planJob(facts, requestFor(values), caps);
    const label = progressLabel(plan);
    onProgress?.(0, label);
    const blob = await runVideoJob(file.blob, facts, plan, {
      signal,
      onProgress: (fraction) => onProgress?.(fraction, label),
    });
    signal.throwIfAborted();
    return {
      outputs: [{ name: clipName(file.name, plan.extension), type: plan.mime, blob }],
      summary: `Trimmed ${file.name} to ${formatDuration(plan.outputDuration)}: ${sizeChange(file.blob.size, blob.size)}.`,
    };
  },
});
