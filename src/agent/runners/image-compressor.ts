import {
  assertDecodedCovers,
  decodeImage,
  ENCODE_INFO,
  encodeCanvas,
  LARGE_CANVAS_PIXELS,
  releaseCanvas,
  renderToCanvas,
  sniffBlob,
  supportedEncodeTypes,
} from "@/engines/image-canvas";
import type { CanvasLike } from "@/lib/files";
import { fields } from "@/tools/image/image-compressor/options";
import {
  chosenFormat,
  fitLongestSide,
  FORMATS,
  outputName,
} from "@/tools/image/image-compressor/logic";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";
import type { RunnerFile } from "./types";

export default defineRunner(fields, {
  slug: "image-compressor",
  minFiles: 1,
  maxFiles: 300,

  async run({ values, files, signal, onProgress }) {
    const outputs: RunnerFile[] = [];
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted();
      onProgress?.(index / files.length, file.name);
      const target =
        values.format === "same"
          ? chosenFormat(
              "same",
              (await sniffBlob(file.blob))?.format ?? null,
              await supportedEncodeTypes(),
            )
          : values.format;
      const image = await decodeImage(file.blob, {
        allowReduced: true,
        maxPixels: LARGE_CANVAS_PIXELS,
        signal,
      });
      let canvas: CanvasLike | null = null;
      try {
        const type = FORMATS[target].mime;
        const size = fitLongestSide(image.reducedFrom ?? image, values.maxSide);
        assertDecodedCovers(image, size);
        const drawn = renderToCanvas(image.bitmap, {
          width: size.width,
          height: size.height,
          background: ENCODE_INFO[type].alpha ? undefined : values.background,
        });
        canvas = drawn;
        signal.throwIfAborted();
        const blob = await encodeCanvas(drawn, { type, quality: values.quality });
        signal.throwIfAborted();
        outputs.push({ name: outputName(file.name, target), type, blob });
      } finally {
        image.close();
        if (canvas) releaseCanvas(canvas);
      }
      onProgress?.((index + 1) / files.length, file.name);
    }
    const before = files.reduce((sum, file) => sum + file.blob.size, 0);
    const after = outputs.reduce((sum, file) => sum + file.blob.size, 0);
    return {
      outputs,
      summary: `${files.length} ${files.length === 1 ? "image" : "images"} compressed: ${sizeChange(before, after)}.`,
    };
  },
});
