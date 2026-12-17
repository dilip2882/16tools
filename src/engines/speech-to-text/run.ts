import { probeHardware } from "#/engines/transformers-runtime";
import { abortError, isAbortError, throwIfAborted, ToolError } from "#/lib/errors";
import { decodeAudioFile } from "./decode";
import { toPlainText } from "./format";
import { modelSpec, type ModelSpec } from "./models";
import { planBackends } from "./plan";
import type { WorkerFailureKind, WorkerMessage, WorkerRunRequest } from "./protocol";
import { s } from "./strings";
import type {
  Backend,
  TranscribeOptions,
  TranscriptionProgress,
  TranscriptionResult,
  TranscriptSegment,
} from "./types";

interface DoneResult {
  text: string;
  segments: TranscriptSegment[];
  duration: number;
}

class WorkerFailure extends Error {
  readonly kind: WorkerFailureKind;

  constructor(kind: WorkerFailureKind, reason: string) {
    super(reason);
    this.name = "WorkerFailure";
    this.kind = kind;
  }
}

function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function failureToToolError(failure: WorkerFailure, spec: ModelSpec): ToolError {
  if (failure.kind === "model" && isOffline()) {
    const megabytes = Math.round(spec.bytes / (1024 * 1024));
    const label = `${spec.label} (${megabytes} MB)`;
    return new ToolError(s.offlineFirstUse(label), {
      detail: failure.message,
      retry: true,
      cause: failure,
    });
  }
  const message = failure.kind === "model" ? s.modelFailed : s.runtimeFailed;
  return new ToolError(message, { detail: failure.message, retry: true, cause: failure });
}

function runWorkerAttempt(
  request: WorkerRunRequest,
  options: {
    signal?: AbortSignal;
    onProgress?: (event: Extract<WorkerMessage, { type: "progress" }>) => void;
  },
): Promise<DoneResult> {
  if (options.signal?.aborted) return Promise.reject(abortError());
  let worker: Worker;
  try {
    worker = new Worker(new URL("./speech-to-text.worker.ts", import.meta.url), {
      type: "module",
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return Promise.reject(new WorkerFailure("runtime", `${s.workerFailed} ${reason}`));
  }
  return new Promise<DoneResult>((resolve, reject) => {
    let settled = false;
    const finish = (outcome: () => void): void => {
      if (settled) return;
      settled = true;
      worker.terminate();
      options.signal?.removeEventListener("abort", onAbort);
      outcome();
    };
    const onAbort = (): void => finish(() => reject(abortError()));
    options.signal?.addEventListener("abort", onAbort, { once: true });

    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data;
      if (message.type === "progress") {
        options.onProgress?.(message);
        return;
      }
      if (message.type === "done") {
        finish(() =>
          resolve({
            text: message.text,
            segments: message.segments,
            duration: message.duration,
          }),
        );
        return;
      }
      finish(() => reject(new WorkerFailure(message.kind, message.reason)));
    };
    worker.onerror = (event) => {
      event.preventDefault();
      finish(() => reject(new WorkerFailure("runtime", event.message || s.workerFailed)));
    };
    worker.onmessageerror = () => finish(() => reject(new WorkerFailure("runtime", s.resultLost)));

    worker.postMessage(request, [request.audio.buffer]);
  });
}

/**
 * Transcribes an audio or video file with Whisper on this device: decodes the sound to 16 kHz
 * mono, runs the model in a Web Worker (WebGPU first, WASM fallback), and returns the text with
 * timestamped segments. The model files are fetched once from Hugging Face at pinned revisions.
 */
export async function transcribe(
  input: Blob,
  options: TranscribeOptions = {},
): Promise<TranscriptionResult> {
  const {
    signal,
    onProgress,
    model = "english",
    language = "auto",
    task = "transcribe",
  } = options;
  throwIfAborted(signal);

  const spec = modelSpec(model);
  const plans = planBackends(await probeHardware());
  throwIfAborted(signal);
  onProgress?.({
    stage: "preparing",
    model: spec.id,
    backend: plans[0] ?? "wasm",
  });

  const audio = await decodeAudioFile(input, { signal });
  throwIfAborted(signal);
  const languageCode = spec.id === "multilingual" && language !== "auto" ? language : null;
  const taskValue = spec.id === "multilingual" ? task : null;

  let winner: { done: DoneResult; backend: Backend } | null = null;
  let lastFailure: ToolError | null = null;
  for (const backend of plans) {
    throwIfAborted(signal);
    const request: WorkerRunRequest = {
      type: "run",
      modelId: spec.repo,
      revision: spec.revision,
      backend,
      language: languageCode,
      task: taskValue,
      audio: audio.slice(),
    };
    try {
      const done = await runWorkerAttempt(request, {
        signal,
        onProgress: (event) => {
          if (signal?.aborted) return;
          const progress: TranscriptionProgress = {
            stage: event.stage,
            model: spec.id,
            backend,
            loaded: event.loaded,
            total: event.total,
          };
          onProgress?.(progress);
        },
      });
      winner = { done, backend };
      break;
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) throw abortError();
      const failure =
        error instanceof WorkerFailure
          ? error
          : new WorkerFailure("runtime", error instanceof Error ? error.message : String(error));
      lastFailure = failureToToolError(failure, spec);
    }
  }
  if (!winner) throw lastFailure ?? new ToolError(s.modelFailed, { retry: true });

  const result: TranscriptionResult = {
    text: toPlainText(winner.done.segments) || winner.done.text,
    segments: winner.done.segments,
    duration: winner.done.duration,
    model: spec.id,
    backend: winner.backend,
  };
  onProgress?.({ stage: "done", model: spec.id, backend: winner.backend });
  return result;
}
