/**
 * Background removal engine: cut the subject out of a photo on the device with BiRefNet (Lite
 * or Full), using @huggingface/transformers in a Web Worker. Importing this module is cheap;
 * the runtime loads lazily inside the worker when a removal starts.
 */
export {
  applyMaskAlpha,
  compositeOnBackground,
  INPUT_SIZE,
  logitsToMask,
  MASK_PIXELS,
  normalizeImageNet,
  resizeMask,
  sigmoid,
} from './mask';
export { MODELS, modelSpec, parseModelChoice, type ModelSpec } from './models';
export {
  GPU_MIN_BUFFER_BYTES,
  GPU_MIN_STORAGE_BYTES,
  MIN_DEVICE_MEMORY_GB,
  MIN_HARDWARE_CONCURRENCY,
  planRuns,
} from './plan';
export {
  HUGGING_FACE_ORIGIN,
  MODEL_CACHE_NAME,
  ONNX_WASM_URLS,
  ORT_RUNTIME_VERSION,
} from '#/engines/transformers-runtime';
export { MAX_REMOVAL_PIXELS, removeBackground } from './run';
export type {
  Backend,
  HardwareAdapter,
  HardwareInfo,
  ModelChoice,
  ModelTier,
  RemovalProgress,
  RemovalResult,
  RemovalStage,
  RemoveBackgroundOptions,
  Rgb,
  RunPlan,
} from './types';
