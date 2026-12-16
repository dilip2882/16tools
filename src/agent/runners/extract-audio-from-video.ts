import {
  applyOps,
  decodeAudio,
  downmixToStereo,
  probeDuration,
  processAudioFile,
} from "@/engines/audio-buffer";
import { bytesToBlob } from "@/lib/files";
import { fields } from "@/tools/media/extract-audio-from-video/options";
import { planExtraction } from "@/tools/media/extract-audio-from-video/logic";
import { s } from "@/tools/media/extract-audio-from-video/strings";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";
import type { RunnerFile } from "./types";

export default defineRunner(fields, {
  slug: "extract-audio-from-video",
  minFiles: 1,
  maxFiles: 500,

  async run({ values, files, signal, onProgress }) {
    const { encodeMp3 } = await import("@/lib/vendor/mp3");
    const outputs: RunnerFile[] = [];
    const total = files.length;
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted();
      const report = (fraction: number | null, label?: string) => {
        const local = fraction === null ? 0 : Math.min(1, Math.max(0, fraction));
        onProgress?.((index + local) / total, label);
      };
      const duration = await probeDuration(file.blob, signal);
      signal.throwIfAborted();
      const plan = planExtraction(file.name, values, duration);
      signal.throwIfAborted();
      if (plan.kind === "wav") {
        const { blob } = await processAudioFile(file.blob, plan.ops, plan.output, {
          signal,
          onStage: (stage) => report(null, stage === "decoding" ? s.decoding : s.working),
        });
        signal.throwIfAborted();
        outputs.push({ name: plan.name, type: "audio/wav", blob });
        continue;
      }
      report(null, s.decoding);
      const decoded = await decodeAudio(file.blob, { expectedSeconds: duration, signal });
      signal.throwIfAborted();
      report(null, s.preparing);
      const { audio } = applyOps(decoded, plan.ops);
      const prepared = audio.channels.length > 2 ? downmixToStereo(audio) : audio;
      signal.throwIfAborted();
      report(0, s.encodingMp3);
      const mp3 = await encodeMp3({
        channels: prepared.channels,
        sampleRate: prepared.sampleRate,
        bitrateKbps: plan.bitrateKbps,
        signal,
        onProgress: (fraction) => report(fraction, s.encodingMp3),
      });
      signal.throwIfAborted();
      outputs.push({
        name: plan.name,
        type: "audio/mpeg",
        blob: bytesToBlob(mp3, "audio/mpeg"),
      });
    }
    const before = files.reduce((sum, file) => sum + file.blob.size, 0);
    const after = outputs.reduce((sum, file) => sum + file.blob.size, 0);
    return {
      outputs,
      summary: `Extracted audio from ${total} ${total === 1 ? "video" : "videos"}: ${sizeChange(before, after)}.`,
    };
  },
});
