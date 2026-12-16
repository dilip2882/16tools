import type { Outcome, PageImage, ProgressEvent } from "@/engines/pdf-recompress";
import { inspectPdf, pdfFromPageImages, recompressPdf } from "@/engines/pdf-recompress";
import { ToolError } from "@/lib/errors";
import { formatBytes } from "@/lib/format";
import { fields } from "@/tools/pdf/compress-pdf/options";
import { flattenPixels, outputName, percentSaved, planFor } from "@/tools/pdf/compress-pdf/logic";
import type { FlattenPlan } from "@/tools/pdf/compress-pdf/logic";
import { canvasCodec, canvasCodecAvailable } from "@/tools/pdf/compress-pdf/codec";
import { s } from "@/tools/pdf/compress-pdf/strings";

import { defineRunner } from "./define";
import { binaryFile, fileBytes, sizeChange } from "./helpers";

function reportProgress(
  event: ProgressEvent,
  onProgress?: (fraction: number, label?: string) => void,
): void {
  if (!onProgress) return;
  switch (event.stage) {
    case "reading":
      onProgress(0, s.reading);
      break;
    case "cleaning":
      onProgress(0, s.cleaning);
      break;
    case "images": {
      const total = event.total ?? 0;
      const done = event.done ?? 0;
      onProgress(total > 0 ? done / total : 0, s.imageOf(Math.min(done + 1, total), total));
      break;
    }
    case "saving":
      onProgress(0.9, s.saving);
      break;
    case "checking":
      onProgress(0.95, s.checking);
      break;
  }
}

async function drawPages(
  data: Uint8Array,
  plan: FlattenPlan,
  signal: AbortSignal,
  progress: (fraction: number, label?: string) => void,
): Promise<PageImage[]> {
  progress(0, s.loadingEngine);
  const [{ openPdf }, { canvasToBlob, releaseCanvas }] = await Promise.all([
    import("@/lib/vendor/pdfjs"),
    import("@/lib/files"),
  ]);
  signal.throwIfAborted();
  const pdf = await openPdf(data.slice());
  try {
    signal.throwIfAborted();
    const pages: PageImage[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      signal.throwIfAborted();
      progress((number - 1) / pdf.numPages, s.drawingPage(number, pdf.numPages));
      const page = await pdf.getPage(number);
      let canvas: HTMLCanvasElement | null = null;
      try {
        signal.throwIfAborted();
        const base = page.getViewport({ scale: 1 });
        const size = flattenPixels(number, base.width, base.height, plan.dpi);
        const viewport = page.getViewport({ scale: size.width / base.width });
        canvas = document.createElement("canvas");
        canvas.width = size.width;
        canvas.height = size.height;
        const context = canvas.getContext("2d");
        if (!context) throw new ToolError(s.noDrawingSurface);
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, size.width, size.height);
        const task = page.render({ canvas, canvasContext: context, viewport });
        const cancelRender = () => task.cancel();
        signal.addEventListener("abort", cancelRender, { once: true });
        try {
          await task.promise;
        } catch (error) {
          signal.throwIfAborted();
          throw error;
        } finally {
          signal.removeEventListener("abort", cancelRender);
        }
        signal.throwIfAborted();
        const blob = await canvasToBlob(canvas, "image/jpeg", plan.quality);
        signal.throwIfAborted();
        const jpeg = new Uint8Array(await blob.arrayBuffer());
        signal.throwIfAborted();
        pages.push({ width: base.width, height: base.height, jpeg });
      } finally {
        page.cleanup();
        releaseCanvas(canvas);
      }
    }
    return pages;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

function outcomeSummary(outcome: Outcome, before: number, after: number): string {
  if (outcome === "smaller") {
    return `${sizeChange(before, after)} (${percentSaved(before, after)} saved).`;
  }
  if (outcome === "not-smaller") {
    return `Already compact; original kept (${formatBytes(before)}).`;
  }
  return `Rewritten PDF failed its check; original kept (${formatBytes(before)}).`;
}

export default defineRunner(fields, {
  slug: "compress-pdf",
  minFiles: 1,
  maxFiles: 1,

  async run({ values, files, signal, onProgress }) {
    const [file] = files;
    if (!file) throw new ToolError("Attach a PDF to compress.");
    const data = await fileBytes(file);
    const plan = planFor(values);
    const before = file.blob.size;
    let outcome: Outcome;
    let bytes: Uint8Array;
    if (plan.kind === "optimize") {
      if (plan.images && !canvasCodecAvailable()) throw new ToolError(s.noBackgroundCanvas);
      const result = await recompressPdf(data, {
        structure: plan.structure,
        images: plan.images ? { ...plan.images, codec: canvasCodec } : null,
        signal,
        onProgress: (event) => reportProgress(event, onProgress),
      });
      outcome = result.report.outcome;
      bytes = result.bytes;
    } else {
      await inspectPdf(data);
      const pages = await drawPages(data, plan, signal, (fraction, label) =>
        onProgress?.(fraction, label),
      );
      onProgress?.(0.9, s.building);
      const result = await pdfFromPageImages(pages, data, { signal });
      outcome = result.report.outcome;
      bytes = result.bytes;
    }
    return {
      outputs:
        outcome === "smaller" ? [binaryFile(outputName(file.name), "application/pdf", bytes)] : [],
      summary: outcomeSummary(outcome, before, bytes.byteLength),
    };
  },
});
