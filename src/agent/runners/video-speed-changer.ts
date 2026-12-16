import { inspectVideo, prepareJob, runVideoJob } from "@/engines/video-transcode";
import { ToolError } from "@/lib/errors";
import { fields } from "@/tools/media/video-speed-changer/options";
import {
  outputName,
  progressLabel,
  requestFor,
  speedOf,
} from "@/tools/media/video-speed-changer/logic";
import { s } from "@/tools/media/video-speed-changer/strings";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";

export default defineRunner(fields, {
  slug: "video-speed-changer",
  minFiles: 1,
  maxFiles: 1,

  async run({ values, files, signal, onProgress }) {
    const [file] = files;
    if (!file) throw new ToolError("Attach a video to change speed.");
    onProgress?.(0, s.opening);
    const facts = await inspectVideo(file.blob, { signal });
    signal.throwIfAborted();
    onProgress?.(0, s.checking);
    const speed = speedOf(values);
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
      outputs: [{ name: outputName(file.name, speed, plan.extension), type: plan.mime, blob }],
      summary: `Changed ${file.name} to ${speed}×: ${sizeChange(file.blob.size, blob.size)}.`,
    };
  },
});
