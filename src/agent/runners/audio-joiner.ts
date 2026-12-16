import { joinAudioFiles } from "@/engines/audio-buffer";
import { fields } from "@/tools/media/audio-joiner/options";
import { OUTPUT_NAME, plan } from "@/tools/media/audio-joiner/logic";
import { s } from "@/tools/media/audio-joiner/strings";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";

export default defineRunner(fields, {
  slug: "audio-joiner",
  minFiles: 2,
  maxFiles: 100,

  async run({ values, files, signal, onProgress }) {
    const { transition, output } = plan(values);
    let fraction = 0;
    const { blob } = await joinAudioFiles(
      files.map((file) => file.blob),
      transition,
      output,
      {
        signal,
        onFile: (index, count) => {
          fraction = index / count;
          onProgress?.(fraction, s.decodingFile(index + 1, count));
        },
        onStage: (stage) => {
          if (stage === "processing") onProgress?.(fraction, s.working);
        },
      },
    );
    signal.throwIfAborted();
    const before = files.reduce((sum, file) => sum + file.blob.size, 0);
    return {
      outputs: [{ name: OUTPUT_NAME, type: "audio/wav", blob }],
      summary: `Joined ${files.length} audio files: ${sizeChange(before, blob.size)}.`,
    };
  },
});
