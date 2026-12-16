import { canRetry, describeError, isAbortError, ToolError } from "@/lib/errors";
import { fields } from "@/tools/pdf/images-to-pdf/options";
import { buildImagesPdf } from "@/tools/pdf/images-to-pdf/build";
import { checkImage, pdfName, planPages, uprightSize } from "@/tools/pdf/images-to-pdf/logic";
import type { ImageBlock } from "@/engines/pdf-compose";

import { defineRunner } from "./define";
import { binaryFile, fileBytes, sizeChange } from "./helpers";

export default defineRunner(fields, {
  slug: "images-to-pdf",
  minFiles: 1,
  maxFiles: 200,

  async run({ values, files, signal, onProgress }) {
    const { imageBlock } = await import("@/engines/pdf-compose");
    const images: ImageBlock[] = [];
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted();
      onProgress?.((index / files.length) * 0.5, `Reading image ${index + 1} of ${files.length}`);
      let image: ImageBlock;
      try {
        image = await imageBlock(await fileBytes(file), { signal });
      } catch (error) {
        if (isAbortError(error) || canRetry(error)) throw error;
        throw new ToolError(`Could not read "${file.name}".`, {
          detail: describeError(error).message,
          cause: error,
        });
      }
      checkImage(image, file.name);
      images.push(image);
    }
    const plan = planPages(images.map(uprightSize), values);
    onProgress?.(0.5, "Writing PDF");
    const bytes = await buildImagesPdf(images, plan, (fraction) =>
      onProgress?.(0.5 + fraction * 0.5, "Writing PDF"),
    );
    const before = files.reduce((sum, file) => sum + file.blob.size, 0);
    return {
      outputs: [binaryFile(pdfName(files.map((file) => file.name)), "application/pdf", bytes)],
      summary: `Created PDF from ${files.length} ${files.length === 1 ? "image" : "images"}: ${sizeChange(before, bytes.byteLength)}.`,
    };
  },
});
