import { decodeAudio, probeDuration } from "@/engines/audio-buffer";
import { bytesToBlob } from "@/lib/files";
import { fields } from "@/tools/media/audio-to-mp3/options";
import { outputName, planMp3, prepareAudio } from "@/tools/media/audio-to-mp3/logic";
import { s } from "@/tools/media/audio-to-mp3/strings";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";
import type { RunnerFile } from "./types";

export default defineRunner(fields, {
  slug: "audio-to-mp3",
  minFiles: 1,
  maxFiles: 500,

  async run({ values, files, signal, onProgress }) {
    const plan = planMp3(values);
    const { encodeMp3 } = await import("@/lib/vendor/mp3");
    const outputs: RunnerFile[] = [];
    const total = files.length;
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted();
      const report = (fraction: number | null, label?: string) => {
        const local = fraction === null ? 0 : Math.min(1, Math.max(0, fraction));
        onProgress?.((index + local) / total, label);
      };
      report(0, s.decoding);
      const expectedSeconds = await probeDuration(file.blob, signal);
      signal.throwIfAborted();
      const decoded = await decodeAudio(file.blob, {
        sampleRate: plan.sampleRate,
        expectedSeconds,
        signal,
      });
      signal.throwIfAborted();
      if (plan.sampleRate !== undefined && decoded.sampleRate !== plan.sampleRate) {
        report(null, s.resampling);
      }
      const prepared = prepareAudio(decoded, plan);
      signal.throwIfAborted();
      report(0, s.encoding);
      const mp3 = await encodeMp3({
        channels: prepared.channels,
        sampleRate: prepared.sampleRate,
        ...(plan.quality !== undefined
          ? { quality: plan.quality }
          : { bitrateKbps: plan.bitrateKbps }),
        signal,
        onProgress: (fraction) => report(fraction, s.encoding),
      });
      signal.throwIfAborted();
      outputs.push({
        name: outputName(file.name),
        type: "audio/mpeg",
        blob: bytesToBlob(mp3, "audio/mpeg"),
      });
    }
    const before = files.reduce((sum, file) => sum + file.blob.size, 0);
    const after = outputs.reduce((sum, file) => sum + file.blob.size, 0);
    return {
      outputs,
      summary: `Converted ${total} ${total === 1 ? "audio file" : "audio files"} to MP3: ${sizeChange(before, after)}.`,
    };
  },
});
