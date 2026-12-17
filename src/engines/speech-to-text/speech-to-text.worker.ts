import type { ProgressInfo } from "@huggingface/transformers";
import {
  HUGGING_FACE_ORIGIN,
  MODEL_CACHE_NAME,
  ONNX_WASM_URLS,
  REMOTE_PATH_TEMPLATE,
  runtimeIntegrity,
} from "#/engines/transformers-runtime";
import { isNumber, isString, isWorkerScope } from "#/lib/guards";
import { SAMPLE_RATE } from "./constants";
import type { WorkerFailureKind, WorkerMessage, WorkerRunRequest } from "./protocol";
import { s } from "./strings";
import type { TranscriptSegment } from "./types";

function post(message: WorkerMessage, transfer: Transferable[] = []): void {
  const scope: unknown = self;
  if (!isWorkerScope(scope)) throw new Error("Speech recognition worker is not in a worker scope");
  scope.postMessage(message, transfer);
}

async function run(request: WorkerRunRequest): Promise<void> {
  let phase: WorkerFailureKind = "model";
  try {
    const { pipeline, env, LogLevel } = await import("@huggingface/transformers");

    env.allowLocalModels = false;
    env.allowRemoteModels = true;
    env.remoteHost = HUGGING_FACE_ORIGIN;
    env.remotePathTemplate = REMOTE_PATH_TEMPLATE;
    env.useFS = false;
    env.useFSCache = false;
    env.useBrowserCache = true;
    env.useCustomCache = false;
    env.cacheKey = MODEL_CACHE_NAME;
    env.useWasmCache = true;
    env.logLevel = LogLevel.ERROR;
    const plainFetch = env.fetch;
    env.fetch = (input: string | URL, init?: RequestInit) => {
      const integrity = runtimeIntegrity(input);
      return plainFetch(input, integrity ? { ...init, integrity } : init);
    };

    const wasm = env.backends.onnx.wasm;
    if (wasm) {
      wasm.wasmPaths = ONNX_WASM_URLS;
      wasm.numThreads = 1;
      wasm.proxy = false;
    }

    const onProgress = (event: ProgressInfo): void => {
      if (event.status === "progress_total") {
        post({
          type: "progress",
          stage: "downloading",
          loaded: event.loaded,
          total: event.total,
        });
      } else if (event.status === "done" && event.file.endsWith(".onnx")) {
        post({ type: "progress", stage: "loading" });
      }
    };

    post({ type: "progress", stage: "loading" });
    const transcriber = await pipeline("automatic-speech-recognition", request.modelId, {
      dtype: "q8",
      device: request.backend,
      revision: request.revision,
      progress_callback: onProgress,
    });
    phase = "runtime";

    post({ type: "progress", stage: "running" });
    const raw = await transcriber(request.audio, {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
      language: request.language ?? undefined,
      task: request.task ?? undefined,
    });
    const output = Array.isArray(raw) ? raw[0] : raw;
    if (!output) throw new Error(s.badOutput);

    const segments: TranscriptSegment[] = [];
    for (const chunk of output.chunks ?? []) {
      const [startValue, endValue] = chunk.timestamp;
      segments.push({
        start: isNumber(startValue) ? startValue : 0,
        end: isNumber(endValue) ? endValue : null,
        text: isString(chunk.text) ? chunk.text : "",
      });
    }
    const text = isString(output.text) ? output.text.trim() : "";
    if (segments.length === 0 && text.length > 0) {
      segments.push({ start: 0, end: null, text });
    }
    const duration = request.audio.length / SAMPLE_RATE;
    await transcriber.dispose().catch(() => undefined);
    post({ type: "done", text, segments, duration });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    post({ type: "failed", kind: phase, reason });
  }
}

self.onmessage = (event: MessageEvent<WorkerRunRequest>) => {
  void run(event.data);
};
