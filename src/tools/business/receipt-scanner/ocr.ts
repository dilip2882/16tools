import { decodeBitmap, releaseCanvas } from '@/engines/image-canvas';
import { canvasToBlob, readBytes, renderScaled } from '@/lib/files';
import { createOcrWorker, type OcrWorker } from '@/lib/vendor/tesseract';
import { recognitionError, recognitionSize } from './logic';
import { s } from './strings';

export interface OcrWorkerLike {
  recognize(
    image: Parameters<OcrWorker['recognize']>[0],
  ): Promise<{ data: { text: string; confidence: number } }>;
  terminate(): Promise<{ jobId: string }>;
}

export interface ReceiptDeps {
  decodeBitmap?: (
    file: File,
    options?: { signal?: AbortSignal },
  ) => Promise<{ width: number; height: number; close: () => void }>;
  renderScaled?: typeof renderScaled;
  canvasToBlob?: typeof canvasToBlob;
  createOcrWorker?: (options?: {
    onProgress?: (fraction: number, label: string) => void;
  }) => Promise<OcrWorkerLike>;
}

/*
 * The engine takes a moment to start, so one instance is kept for the visit
 * and reused for every receipt. Its progress goes to whichever read is current.
 */
let engine: Promise<OcrWorkerLike> | null = null;
let report: (fraction: number, label: string) => void = () => undefined;

function getEngine(makeWorker: NonNullable<ReceiptDeps['createOcrWorker']>): Promise<OcrWorkerLike> {
  engine ??= makeWorker({ onProgress: (fraction, label) => report(fraction, label) }).catch(
    (error) => {
      engine = null;
      throw error;
    },
  );
  return engine;
}

export type Progress = (fraction: number | null, label: string) => void;
export interface Recognition { text: string; confidence: number }

/**
 * The engine is given a PNG the browser drew, never the file: the browser turns
 * the photo upright as the camera recorded it, opens every format it can, and
 * the picture is scaled down to a size a phone can hold.
 */
async function drawForEngine(
  file: File,
  signal: AbortSignal,
  deps: ReceiptDeps,
): Promise<Uint8Array> {
  const bitmap = await (deps.decodeBitmap ?? decodeBitmap)(file, { signal });
  try {
    signal.throwIfAborted();
    const size = recognitionSize(bitmap);
    // White behind transparent areas, like the paper.
    const canvas = (deps.renderScaled ?? renderScaled)(bitmap, size.width, size.height, {
      background: '#ffffff',
    });
    try {
      return await readBytes(
        await (deps.canvasToBlob ?? canvasToBlob)(canvas, 'image/png'),
      );
    } finally {
      // A phone counts a canvas against its budget until it is collected; free it now, so
      // that a queue of photos does not run out of canvas memory.
      releaseCanvas(canvas);
    }
  } finally {
    bitmap.close();
  }
}

export async function readReceipt(
  file: File,
  signal: AbortSignal,
  progress: Progress,
  deps: ReceiptDeps = {},
): Promise<Recognition> {
  progress(null, s.preparingPhoto);
  const image = await drawForEngine(file, signal, deps);
  signal.throwIfAborted();

  report = (fraction, label) => progress(fraction, label);
  progress(null, s.loadingEngine);
  const worker = await getEngine(deps.createOcrWorker ?? createOcrWorker);
  signal.throwIfAborted();

  // The engine cannot drop a picture part-way, so stopping a read stops the
  // engine itself. The next read starts a fresh one.
  const stop = () => {
    engine = null;
    void worker.terminate();
  };
  signal.addEventListener('abort', stop, { once: true });
  try {
    // Bytes go to the engine's worker at once; a Blob would first be read there,
    // and stopping during that read throws where nothing can catch it.
    // SAFETY: tesseract.js types the bytes only by the Node name Buffer, but accepts them as-is.
    const { data } = await worker.recognize(image as Buffer);
    signal.throwIfAborted();
    return { text: data.text, confidence: data.confidence };
  } catch (error) {
    signal.throwIfAborted();
    throw recognitionError(error);
  } finally {
    signal.removeEventListener('abort', stop);
    report = () => undefined;
  }
}
