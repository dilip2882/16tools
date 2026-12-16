import { fields } from "@/tools/pdf/merge-pdf/options";
import { mergePdfs, mergedFileName } from "@/tools/pdf/merge-pdf/logic";

import { defineRunner } from "./define";
import { binaryFile, fileBytes, sizeChange } from "./helpers";

export default defineRunner(fields, {
  slug: "merge-pdf",
  minFiles: 2,
  maxFiles: 500,

  async run({ files, signal, onProgress }) {
    const inputs = [];
    for (const file of files) {
      signal.throwIfAborted();
      inputs.push({ name: file.name, data: await fileBytes(file) });
    }

    let leftOut = 0;
    const merged = await mergePdfs(inputs, {
      signal,
      leaveOutEncrypted: true,
      minFiles: 2,
      onProgress: (done, total, name) => onProgress?.(done / total, `Adding ${name}`),
      onLeftOut: () => {
        leftOut += 1;
      },
    });
    const before = files.reduce((sum, file) => sum + file.blob.size, 0);
    const used = files.length - leftOut;
    let summary = `Merged ${used} PDFs: ${sizeChange(before, merged.byteLength)}.`;
    if (leftOut > 0) {
      summary += ` Left out ${leftOut} encrypted ${leftOut === 1 ? "file" : "files"}.`;
    }
    return {
      outputs: [
        binaryFile(mergedFileName(files.map((file) => file.name)), "application/pdf", merged),
      ],
      summary,
    };
  },
});
