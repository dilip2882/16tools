import { abortError, ToolError } from "@/lib/errors";
import { canvasToBlob, maxCanvasPixels, readBytes, releaseCanvas } from "@/lib/files";
import type { FieldValues } from "@/lib/fields";
import { openPdf } from "@/lib/vendor/pdfjs";
import { fields } from "@/tools/pdf/pdf-to-images/options";
import {
  encoderQuality,
  FORMATS,
  pageFileName,
  pixelSize,
  scaleForDpi,
} from "@/tools/pdf/pdf-to-images/logic";
import { s } from "@/tools/pdf/pdf-to-images/strings";

import { defineRunner } from "./define";
import type { RunnerFile } from "./types";

type PdfToImageValues = FieldValues<typeof fields>;

async function renderPdf(
  file: RunnerFile,
  values: PdfToImageValues,
  signal: AbortSignal,
  onProgress: (fraction: number, label?: string) => void,
  baseFraction: number,
  span: number,
): Promise<RunnerFile[]> {
  const pdf = await openPdf(await readBytes(file.blob));
  try {
    const dpi = Number(values.dpi);
    const areaLimit = maxCanvasPixels();
    const outputs: RunnerFile[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      signal.throwIfAborted();
      const fraction = baseFraction + ((number - 1) / pdf.numPages) * span;
      onProgress(fraction, s.pageOf(number, pdf.numPages));
      const page = await pdf.getPage(number);
      let canvas: HTMLCanvasElement | null = null;
      try {
        const viewport = page.getViewport({ scale: scaleForDpi(dpi) });
        const base = page.getViewport({ scale: 1 });
        const size = pixelSize(base.width, base.height, dpi, areaLimit);

        canvas = document.createElement("canvas");
        canvas.width = size.width;
        canvas.height = size.height;
        const context = canvas.getContext("2d");
        if (!context) throw new ToolError(s.thisBrowserCouldNot);
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        signal.throwIfAborted();
        const task = page.render({ canvas, canvasContext: context, viewport });
        const stop = () => task.cancel();
        signal.addEventListener("abort", stop, { once: true });
        try {
          await task.promise;
        } catch (error) {
          if (signal.aborted) throw abortError();
          throw error;
        } finally {
          signal.removeEventListener("abort", stop);
        }
        signal.throwIfAborted();

        const format = FORMATS[values.format];
        outputs.push({
          name: pageFileName(file.name, number, pdf.numPages, values.format),
          type: format.mime,
          blob: await canvasToBlob(
            canvas,
            format.mime,
            encoderQuality(values.format, values.quality),
          ),
        });
      } finally {
        releaseCanvas(canvas);
        page.cleanup();
      }
    }
    return outputs;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

export default defineRunner(fields, {
  slug: "pdf-to-images",
  minFiles: 1,
  maxFiles: 500,

  async run({ values, files, signal, onProgress }) {
    onProgress?.(0, s.loadingPdfEngine);
    const outputs: RunnerFile[] = [];
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted();
      const rendered = await renderPdf(
        file,
        values,
        signal,
        (fraction, label) => onProgress?.(fraction, label),
        index / files.length,
        1 / files.length,
      );
      outputs.push(...rendered);
    }
    const extension = FORMATS[values.format].extension.toUpperCase();
    return {
      outputs,
      summary: `Converted ${files.length} ${files.length === 1 ? "PDF" : "PDFs"} to ${outputs.length} ${extension} ${outputs.length === 1 ? "image" : "images"}.`,
    };
  },
});
