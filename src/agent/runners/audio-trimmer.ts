import { decodeAudio, probeDuration, renderInWorker } from "@/engines/audio-buffer";
import { ToolError } from "@/lib/errors";
import { bytesToBlob } from "@/lib/files";
import { fields } from "@/tools/media/audio-trimmer/options";
import { planTrim } from "@/tools/media/audio-trimmer/logic";
import { s } from "@/tools/media/audio-trimmer/strings";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";

export default defineRunner(fields, {
  slug: "audio-trimmer",
  minFiles: 1,
  maxFiles: 1,

  async run({ values, files, signal, onProgress }) {
    const [file] = files;
    if (!file) throw new ToolError("Attach an audio file to trim.");
    const duration = await probeDuration(file.blob, signal);
    signal.throwIfAborted();
    const plan = planTrim(file.name, values, duration);
    signal.throwIfAborted();
    onProgress?.(0, s.decoding);
    const audio = await decodeAudio(file.blob, { expectedSeconds: duration, signal });
    signal.throwIfAborted();
    onProgress?.(0.7, s.trimming);
    const { wav } = await renderInWorker(audio, plan.ops, plan.output, signal);
    signal.throwIfAborted();
    const blob = bytesToBlob(wav, "audio/wav");
    return {
      outputs: [{ name: plan.downloadName, type: "audio/wav", blob }],
      summary: `Trimmed ${file.name}: ${sizeChange(file.blob.size, blob.size)}.`,
    };
  },
});
