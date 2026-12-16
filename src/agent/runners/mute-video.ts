import { inspectVideo, prepareJob, runVideoJob } from "@/engines/video-transcode";
import { fields } from "@/tools/media/mute-video/options";
import {
  checkHasSound,
  MUTE_REQUEST,
  mutedName,
  progressLabel,
} from "@/tools/media/mute-video/logic";
import { s } from "@/tools/media/mute-video/strings";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";
import type { RunnerFile } from "./types";

export default defineRunner(fields, {
  slug: "mute-video",
  minFiles: 1,
  maxFiles: 500,

  async run({ files, signal, onProgress }) {
    const outputs: RunnerFile[] = [];
    const total = files.length;
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted();
      const report = (fraction: number | null, label?: string) => {
        const local = fraction === null ? 0 : Math.min(1, Math.max(0, fraction));
        onProgress?.((index + local) / total, label);
      };
      report(null, s.reading);
      const facts = await inspectVideo(file.blob, { signal });
      signal.throwIfAborted();
      checkHasSound(facts);
      report(null, s.checking);
      const plan = await prepareJob(file.blob, facts, MUTE_REQUEST, { signal });
      signal.throwIfAborted();
      const label = progressLabel(plan);
      report(0, label);
      const blob = await runVideoJob(file.blob, facts, plan, {
        signal,
        onProgress: (fraction) => report(fraction, label),
      });
      signal.throwIfAborted();
      outputs.push({ name: mutedName(file.name, plan.extension), type: plan.mime, blob });
    }
    const before = files.reduce((sum, file) => sum + file.blob.size, 0);
    const after = outputs.reduce((sum, file) => sum + file.blob.size, 0);
    return {
      outputs,
      summary: `Muted ${total} ${total === 1 ? "video" : "videos"}: ${sizeChange(before, after)}.`,
    };
  },
});
