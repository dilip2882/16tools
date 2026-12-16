import {
  assertDecodedCovers,
  checkOutputSize,
  decodeImage,
  encodeCanvas,
  hasTransparency,
  LARGE_CANVAS_PIXELS,
  maxCanvasPixels,
  releaseCanvas,
  renderToCanvas,
  supportedEncodeTypes,
} from "@/engines/image-canvas";
import type { EncodeType } from "@/engines/image-canvas";
import { context2d, createCanvas } from "@/lib/files";
import type { CanvasLike } from "@/lib/files";
import type { FieldValues } from "@/lib/fields";
import { fields } from "@/tools/image/image-resizer/options";
import {
  background,
  outputFormat,
  outputName,
  placement,
  targetSize,
} from "@/tools/image/image-resizer/logic";

import { defineRunner } from "./define";
import { sizeChange } from "./helpers";
import type { RunnerFile } from "./types";

type ResizeValues = FieldValues<typeof fields>;

function drawPlaced(
  bitmap: ImageBitmap,
  size: { width: number; height: number },
  mime: EncodeType,
  options: ResizeValues,
): CanvasLike {
  checkOutputSize(size, maxCanvasPixels());
  const { from, to } = placement(bitmap, size, options.fit);
  const canvas = createCanvas(size.width, size.height);
  const context = context2d(canvas);
  const fill = background(mime, size, to, options);
  if (fill) {
    context.fillStyle = fill.color;
    for (const rect of fill.rects) context.fillRect(rect.x, rect.y, rect.width, rect.height);
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    bitmap,
    from.x,
    from.y,
    from.width,
    from.height,
    to.x,
    to.y,
    to.width,
    to.height,
  );
  return canvas;
}

export default defineRunner(fields, {
  slug: "image-resizer",
  minFiles: 1,
  maxFiles: 300,

  async run({ values, files, signal, onProgress }) {
    const outputs: RunnerFile[] = [];
    const writable = await supportedEncodeTypes();
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted();
      onProgress?.(index / files.length, file.name);
      const image = await decodeImage(file.blob, {
        allowReduced: true,
        maxPixels: LARGE_CANVAS_PIXELS,
        signal,
      });
      let canvas: CanvasLike | null = null;
      try {
        const size = targetSize(image.reducedFrom ?? image, values);
        assertDecodedCovers(image, size);
        const asked = outputFormat(file.type, values.format, writable, () => false);
        const fallback = asked.mime !== outputFormat(file.type, values.format).mime;
        const drawn =
          values.mode === "exact" && values.fit !== "stretch"
            ? drawPlaced(image.bitmap, size, fallback ? "image/png" : asked.mime, values)
            : renderToCanvas(image.bitmap, {
                width: size.width,
                height: size.height,
                background: asked.mime === "image/jpeg" && !fallback ? "#ffffff" : undefined,
              });
        canvas = drawn;
        const resolved = outputFormat(file.type, values.format, writable, () =>
          hasTransparency(drawn),
        );
        signal.throwIfAborted();
        const blob = await encodeCanvas(drawn, {
          type: resolved.mime,
          quality: values.quality,
        });
        signal.throwIfAborted();
        outputs.push({
          name: outputName(file.name, size, resolved.extension),
          type: resolved.mime,
          blob,
        });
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
      summary: `${files.length} ${files.length === 1 ? "image" : "images"} resized: ${sizeChange(before, after)}.`,
    };
  },
});
