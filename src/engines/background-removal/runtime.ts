/**
 * Runtime locations for the ONNX Runtime Web build bundled with @huggingface/transformers.
 *
 * Its asyncify wasm binary is 25.62 MiB — over Cloudflare's 25 MiB file limit — so the pinned
 * jsDelivr copies are fetched through `env.fetch` (CSP `connect-src https:`) and cached; the
 * factory module is imported from a blob URL, which the existing `script-src blob:` allows.
 */
export const HUGGING_FACE_ORIGIN = 'https://huggingface.co/';
export const REMOTE_PATH_TEMPLATE = '{model}/resolve/{revision}/';
export const MODEL_CACHE_NAME = '16tools-models';

export const ORT_RUNTIME_VERSION = '1.31.0-dev.20260914-8d85527a0';
const JSDELIVR = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_RUNTIME_VERSION}/dist/`;

export const ONNX_WASM_URLS = {
  mjs: `${JSDELIVR}ort-wasm-simd-threaded.asyncify.mjs`,
  wasm: `${JSDELIVR}ort-wasm-simd-threaded.asyncify.wasm`,
} as const;

/** Subresource Integrity for the jsDelivr runtime files: a changed file is refused, never run. */
const ONNX_WASM_INTEGRITY = new Map<string, string>([
  [ONNX_WASM_URLS.mjs, 'sha384-ik7L7J2uXfXmGuWHh3yOUDPpUslz/dJjcvZgdX5hcItLjxlkEpUF7mpCcATr3Dg8'],
  [ONNX_WASM_URLS.wasm, 'sha384-JuzrCV6BUmTUbsgNhgU94qo0vZ4l3w0VqgQAKPm0La2hXL9kmv8P9pGenfsWJY9c'],
]);

/** The pinned integrity hash for a runtime URL, if it is one of the jsDelivr files. */
export function runtimeIntegrity(url: string | URL): string | undefined {
  return ONNX_WASM_INTEGRITY.get(String(url));
}
