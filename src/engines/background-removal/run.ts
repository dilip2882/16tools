import { decodeImage, encodeCanvas, releaseCanvas, renderToCanvas } from '@/engines/image-canvas';
import { abortError, isAbortError, throwIfAborted, ToolError } from '@/lib/errors';
import { context2d, type CanvasLike } from '@/lib/files';
import {
  applyMaskAlpha,
  compositeOnBackground,
  INPUT_SIZE,
  logitsToMask,
  normalizeImageNet,
  resizeMask,
} from './mask';
import { modelSpec } from './models';
import { planRuns } from './plan';
import { probeHardware } from '#/engines/transformers-runtime';
import type { WorkerFailureKind, WorkerMessage, WorkerRunRequest } from './protocol';
import { s } from './strings';
import type {
  RemoveBackgroundOptions,
  RemovalProgress,
  RemovalResult,
  RunPlan,
} from './types';

/** Keeps memory for the decoded picture and the mask within what a 40 MP image takes. */
export const MAX_REMOVAL_PIXELS = 40_000_000;

class WorkerFailure extends Error {
  readonly kind: WorkerFailureKind;

  constructor(kind: WorkerFailureKind, reason: string) {
    super(reason);
    this.name = 'WorkerFailure';
    this.kind = kind;
  }
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function failureToToolError(failure: WorkerFailure, plan: RunPlan): ToolError {
  const spec = modelSpec(plan.model);
  if (failure.kind === 'model' && isOffline()) {
    const megabytes = Math.round(spec.bytes / (1024 * 1024));
    const label = `${spec.label} (${megabytes} MB)`;
    return new ToolError(s.offlineFirstUse(label), {
      detail: failure.message,
      retry: true,
      cause: failure,
    });
  }
  const message = failure.kind === 'model' ? s.modelFailed : s.runtimeFailed;
  return new ToolError(message, { detail: failure.message, retry: true, cause: failure });
}

function runWorkerAttempt(
  request: WorkerRunRequest,
  options: {
    signal?: AbortSignal;
    onProgress?: (event: Extract<WorkerMessage, { type: 'progress' }>) => void;
  },
): Promise<Float32Array> {
  if (options.signal?.aborted) return Promise.reject(abortError());
  let worker: Worker;
  try {
    worker = new Worker(new URL('./background-removal.worker.ts', import.meta.url), {
      type: 'module',
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return Promise.reject(new WorkerFailure('runtime', `${s.workerFailed} ${reason}`));
  }
  return new Promise<Float32Array>((resolve, reject) => {
    let settled = false;
    const finish = (outcome: () => void): void => {
      if (settled) return;
      settled = true;
      worker.terminate();
      options.signal?.removeEventListener('abort', onAbort);
      outcome();
    };
    const onAbort = (): void => finish(() => reject(abortError()));
    options.signal?.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data;
      if (message.type === 'progress') {
        options.onProgress?.(message);
        return;
      }
      if (message.type === 'done') {
        finish(() => resolve(message.logits));
        return;
      }
      finish(() => reject(new WorkerFailure(message.kind, message.reason)));
    };
    worker.onerror = (event) => {
      event.preventDefault();
      finish(() => reject(new WorkerFailure('runtime', event.message || s.workerFailed)));
    };
    worker.onmessageerror = () => finish(() => reject(new WorkerFailure('runtime', s.resultLost)));

    const input = request.input;
    worker.postMessage(request, [input.buffer]);
  });
}

/**
 * Cuts the subject out of a photo with BiRefNet on this device: decodes, resizes to 512,
 * normalises, runs the model in a Web Worker, sigmoids and upscales the mask, applies it as
 * alpha and saves a transparent PNG. Falls back from Full to Lite and WebGPU to CPU when an
 * attempt fails.
 */
export async function removeBackground(
  input: Blob,
  options: RemoveBackgroundOptions = {},
): Promise<RemovalResult> {
  const { signal, onProgress, model = 'auto', background = null } = options;
  throwIfAborted(signal);

  const plans = planRuns(model, await probeHardware());
  throwIfAborted(signal);

  const image = await decodeImage(input, { signal, maxPixels: MAX_REMOVAL_PIXELS });
  let originalCanvas: CanvasLike | null = null;
  let imageClosed = false;
  const closeImage = (): void => {
    if (imageClosed) return;
    imageClosed = true;
    image.close();
  };
  try {
    const width = image.width;
    const height = image.height;
    originalCanvas = renderToCanvas(image.bitmap, { maxPixels: MAX_REMOVAL_PIXELS });
    throwIfAborted(signal);
    const original = context2d(originalCanvas).getImageData(0, 0, width, height);

    const inputCanvas = renderToCanvas(image.bitmap, { width: INPUT_SIZE, height: INPUT_SIZE });
    let normalized: Float32Array<ArrayBuffer>;
    try {
      throwIfAborted(signal);
      const small = context2d(inputCanvas).getImageData(0, 0, INPUT_SIZE, INPUT_SIZE);
      normalized = normalizeImageNet(small.data, INPUT_SIZE, INPUT_SIZE);
    } finally {
      releaseCanvas(inputCanvas);
    }
    closeImage();

    let winner: { logits: Float32Array; plan: RunPlan } | null = null;
    let lastFailure: ToolError | null = null;
    for (const plan of plans) {
      throwIfAborted(signal);
      const spec = modelSpec(plan.model);
      const request: WorkerRunRequest = {
        type: 'run',
        tier: plan.model,
        modelId: spec.repo,
        revision: spec.revision,
        backend: plan.backend,
        input: normalized.slice(),
      };
      try {
        const logits = await runWorkerAttempt(request, {
          signal,
          onProgress: (event) => {
            if (signal?.aborted) return;
            const progress: RemovalProgress = {
              stage: event.stage,
              model: plan.model,
              backend: plan.backend,
              loaded: event.loaded,
              total: event.total,
            };
            onProgress?.(progress);
          },
        });
        winner = { logits, plan };
        break;
      } catch (error) {
        if (signal?.aborted || isAbortError(error)) throw abortError();
        const failure =
          error instanceof WorkerFailure
            ? error
            : new WorkerFailure(
                'runtime',
                error instanceof Error ? error.message : String(error),
              );
        lastFailure = failureToToolError(failure, plan);
      }
    }
    if (!winner) throw lastFailure ?? new ToolError(s.modelFailed, { retry: true });

    const mask = resizeMask(
      logitsToMask(winner.logits, INPUT_SIZE, INPUT_SIZE),
      INPUT_SIZE,
      INPUT_SIZE,
      width,
      height,
    );
    const pixels = original.data;
    applyMaskAlpha(pixels, mask, width, height);
    if (background) compositeOnBackground(pixels, width, height, background);
    context2d(originalCanvas).putImageData(new ImageData(pixels, width, height), 0, 0);
    throwIfAborted(signal);

    const blob = await encodeCanvas(originalCanvas, { type: 'image/png' });
    throwIfAborted(signal);
    onProgress?.({ stage: 'done', model: winner.plan.model, backend: winner.plan.backend });
    return {
      blob,
      width,
      height,
      model: winner.plan.model,
      backend: winner.plan.backend,
    };
  } finally {
    closeImage();
    if (originalCanvas) releaseCanvas(originalCanvas);
  }
}
