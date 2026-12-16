import {
  convertImage,
  decodeImage,
  renderToCanvas,
  supportedEncodeTypes,
} from "@/engines/image-canvas";
import { bytesToBlob, context2d, releaseCanvas } from "@/lib/files";
import type { FieldValues } from "@/lib/fields";
import { fields } from "@/tools/image/image-converter/options";
import {
  assertWritable,
  checkGifSource,
  conversionOptions,
  outputFileName,
} from "@/tools/image/image-converter/logic";
import { checkGifSize, encodeStillGif } from "@/tools/image/image-converter/gif";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";
import type { RunnerFile } from "./types";

type ConverterValues = FieldValues<typeof fields>;

async function toGif(
  file: RunnerFile,
  values: ConverterValues,
  signal: AbortSignal,
): Promise<Blob> {
  await checkGifSource(file.blob);
  const image = await decodeImage(file.blob, { signal });
  const { width, height } = image;
  let rgba: Uint8ClampedArray<ArrayBuffer>;
  try {
    checkGifSize(width, height);
    const canvas = renderToCanvas(image.bitmap);
    try {
      rgba = context2d(canvas).getImageData(0, 0, canvas.width, canvas.height).data;
    } finally {
      releaseCanvas(canvas);
    }
  } finally {
    image.close();
  }
  signal.throwIfAborted();
  const { bytes } = await encodeStillGif(rgba, width, height, {
    colors: values.colors,
    dither: values.dither,
  });
  return bytesToBlob(bytes, "image/gif");
}

export default defineRunner(fields, {
  slug: "image-converter",
  minFiles: 1,
  maxFiles: 300,

  async run({ values, files, signal, onProgress }) {
    const outputs: RunnerFile[] = [];
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted();
      const name = outputFileName(file.name, values.format);
      let blob: Blob;
      if (values.format === "gif") {
        onProgress?.(index / files.length, `Encoding ${file.name} as GIF`);
        blob = await toGif(file, values, signal);
      } else {
        onProgress?.(index / files.length, file.name);
        assertWritable(values.format, await supportedEncodeTypes());
        const result = await convertImage(file.blob, {
          ...conversionOptions({ ...values, format: values.format }),
          signal,
        });
        blob = result.blob;
      }
      signal.throwIfAborted();
      outputs.push({
        name,
        type: values.format === "gif" ? "image/gif" : blob.type,
        blob,
      });
      onProgress?.((index + 1) / files.length, file.name);
    }
    const before = files.reduce((sum, file) => sum + file.blob.size, 0);
    const after = outputs.reduce((sum, file) => sum + file.blob.size, 0);
    return {
      outputs,
      summary: `Converted ${files.length} ${files.length === 1 ? "image" : "images"} to ${values.format.toUpperCase()}: ${sizeChange(before, after)}.`,
    };
  },
});
