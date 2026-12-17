import type { ProgressInfo, Tensor as TransformersTensor } from '@huggingface/transformers';
import { isNumber, isWorkerScope } from '@/lib/guards';
import { MASK_PIXELS, INPUT_SIZE } from './mask';
import type { WorkerFailureKind, WorkerMessage, WorkerRunRequest } from './protocol';
import {
  HUGGING_FACE_ORIGIN,
  MODEL_CACHE_NAME,
  ONNX_WASM_URLS,
  REMOTE_PATH_TEMPLATE,
  runtimeIntegrity,
} from '#/engines/transformers-runtime';
import { s } from './strings';

interface SessionView {
  readonly inputNames?: readonly string[];
  readonly outputNames?: readonly string[];
}

function post(message: WorkerMessage, transfer: Transferable[] = []): void {
  const scope: unknown = self;
  if (!isWorkerScope(scope)) throw new Error('Background removal worker is not in a worker scope');
  scope.postMessage(message, transfer);
}

async function run(request: WorkerRunRequest): Promise<void> {
  let phase: WorkerFailureKind = 'model';
  try {
    const { AutoModel, Tensor, env, LogLevel } = await import('@huggingface/transformers');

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
      if (event.status === 'progress' && event.file.endsWith('.onnx')) {
        post({
          type: 'progress',
          stage: 'downloading',
          loaded: event.loaded,
          total: event.total,
        });
      } else if (event.status === 'done' && event.file.endsWith('.onnx')) {
        post({ type: 'progress', stage: 'loading' });
      }
    };

    post({ type: 'progress', stage: 'loading' });
    const model = await AutoModel.from_pretrained(request.modelId, {
      dtype: 'fp16',
      device: request.backend,
      revision: request.revision,
      progress_callback: onProgress,
    });
    phase = 'runtime';

    const sessions: Record<string, SessionView | undefined> = model.sessions;
    const firstSession = Object.values(sessions).find((entry) => entry !== undefined);
    const session = sessions.model ?? firstSession;
    const inputName = session?.inputNames?.[0];
    if (!inputName) throw new Error(s.badInput);

    post({ type: 'progress', stage: 'running' });
    const input = new Float32Array(request.input);
    const tensor = new Tensor('float32', input, [1, 3, INPUT_SIZE, INPUT_SIZE]);
    const feeds = { [inputName]: tensor };
    const outputs: Record<string, TransformersTensor> = await model._call(feeds);

    const keys = Object.keys(outputs);
    const outputName = keys.includes('logits') ? 'logits' : (session?.outputNames?.[0] ?? keys[0]);
    const output = outputName ? outputs[outputName] : undefined;
    if (!output || output.size !== MASK_PIXELS) {
      throw new Error(`${s.badOutput} (${output?.size ?? 0})`);
    }
    const raw = output.data;
    const logits = new Float32Array(MASK_PIXELS);
    for (let index = 0; index < MASK_PIXELS; index += 1) {
      const value = raw[index];
      logits[index] = isNumber(value) ? value : Number(value);
    }

    await model.dispose().catch(() => undefined);
    post({ type: 'done', logits }, [logits.buffer]);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    post({ type: 'failed', kind: phase, reason });
  }
}

self.onmessage = (event: MessageEvent<WorkerRunRequest>) => {
  void run(event.data);
};
