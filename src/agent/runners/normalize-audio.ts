import { processAudioFile } from "@/engines/audio-buffer";
import { fields } from "@/tools/media/normalize-audio/options";
import { outputName, plan } from "@/tools/media/normalize-audio/logic";
import { s } from "@/tools/media/normalize-audio/strings";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";
import type { RunnerFile } from "./types";

export default defineRunner(fields, {
  slug: "normalize-audio",
  minFiles: 1,
  maxFiles: 500,

  async run({ values, files, signal, onProgress }) {
    const outputs: RunnerFile[] = [];
    const total = files.length;
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted();
      const report = (fraction: number | null, label?: string) => {
        const local = fraction === null ? 0 : Math.min(1, Math.max(0, fraction));
        onProgress?.((index + local) / total, label);
      };
      const { ops, output } = plan(values);
      const { blob } = await processAudioFile(file.blob, ops, output, {
        signal,
        onStage: (stage) => report(null, stage === "decoding" ? s.decoding : s.working),
      });
      signal.throwIfAborted();
      outputs.push({ name: outputName(file.name), type: "audio/wav", blob });
    }
    const before = files.reduce((sum, file) => sum + file.blob.size, 0);
    const after = outputs.reduce((sum, file) => sum + file.blob.size, 0);
    return {
      outputs,
      summary: `Normalized ${total} ${total === 1 ? "file" : "files"}: ${sizeChange(before, after)}.`,
    };
  },
});
