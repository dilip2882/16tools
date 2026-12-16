import { fields } from "@/tools/pdf/rotate-pdf/options";
import { rotatePdf } from "@/tools/pdf/rotate-pdf/logic";

import { defineRunner } from "./define";
import { binaryFile, fileBytes } from "./helpers";
import type { RunnerFile } from "./types";

export default defineRunner(fields, {
  slug: "rotate-pdf",
  minFiles: 1,
  maxFiles: 50,

  async run({ values, files, signal, onProgress }) {
    const outputs: RunnerFile[] = [];
    let rotated = 0;
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted();
      onProgress?.(index / files.length, file.name);
      const result = await rotatePdf(await fileBytes(file), file.name, values, { signal });
      outputs.push(binaryFile(result.name, "application/pdf", result.data));
      rotated += result.rotated;
      onProgress?.((index + 1) / files.length, file.name);
    }
    return {
      outputs,
      summary: `Rotated ${rotated} ${rotated === 1 ? "page" : "pages"} across ${files.length} ${files.length === 1 ? "PDF" : "PDFs"}.`,
    };
  },
});
