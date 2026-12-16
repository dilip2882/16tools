import { fields } from "@/tools/pdf/split-pdf/options";
import { splitPdf } from "@/tools/pdf/split-pdf/logic";

import { defineRunner } from "./define";
import { binaryFile, fileBytes } from "./helpers";
import type { RunnerFile } from "./types";

export default defineRunner(fields, {
  slug: "split-pdf",
  minFiles: 1,
  maxFiles: 500,

  async run({ values, files, signal, onProgress }) {
    const outputs: RunnerFile[] = [];
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted();
      onProgress?.(index / files.length, file.name);
      const parts = await splitPdf(await fileBytes(file), file.name, values, {
        signal,
        onProgress: (done, total) => {
          const part = total > 0 ? done / total : 0;
          onProgress?.((index + part) / files.length, file.name);
        },
      });
      for (const part of parts) {
        outputs.push(binaryFile(part.name, "application/pdf", part.data));
      }
    }
    return {
      outputs,
      summary: `Split ${files.length} ${files.length === 1 ? "PDF" : "PDFs"} into ${outputs.length} ${outputs.length === 1 ? "PDF" : "PDFs"}.`,
    };
  },
});
