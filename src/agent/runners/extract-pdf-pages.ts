import { ToolError } from "@/lib/errors";
import { fields } from "@/tools/pdf/extract-pdf-pages/options";
import { extractPages } from "@/tools/pdf/extract-pdf-pages/logic";

import { defineRunner } from "./define";
import { binaryFile, fileBytes } from "./helpers";

export default defineRunner(fields, {
  slug: "extract-pdf-pages",
  minFiles: 1,
  maxFiles: 1,

  async run({ values, files, signal, onProgress }) {
    const [file] = files;
    if (!file) throw new ToolError("Attach a PDF to extract pages from.");
    signal.throwIfAborted();
    onProgress?.(0.1, "Reading PDF");
    const output = await extractPages(await fileBytes(file), file.name, values, { signal });
    onProgress?.(1, "Done");
    return {
      outputs: [binaryFile(output.name, "application/pdf", output.data)],
      summary: `Created ${output.name} with ${output.pages} ${output.pages === 1 ? "page" : "pages"}.`,
    };
  },
});
