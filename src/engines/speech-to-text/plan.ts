import type { HardwareInfo } from "#/engines/transformers-runtime";
import type { Backend } from "./types";

const MIB = 1024 * 1024;

/** Adapter limits Whisper needs: 256 MiB buffers and 128 MiB storage bindings. */
export const GPU_MIN_BUFFER_BYTES = 256 * MIB;
export const GPU_MIN_STORAGE_BYTES = 128 * MIB;

const IOS_UA = /iPhone|iPad|iPod/i;
const CHROMIUM_UA = /Chrome|Chromium|Edg|OPR|SamsungBrowser/i;
const MIN_DEVICE_MEMORY_GB = 4;

/** WebGPU first on a capable desktop Chromium, always with the CPU WASM run as the fallback. */
export function planBackends(hardware: HardwareInfo): Backend[] {
  const adapter = hardware.adapter;
  const memoryOk = hardware.deviceMemoryGb === null || hardware.deviceMemoryGb >= MIN_DEVICE_MEMORY_GB;
  const gpuOk =
    hardware.hasWebGpu &&
    CHROMIUM_UA.test(hardware.userAgent) &&
    !IOS_UA.test(hardware.userAgent) &&
    memoryOk &&
    adapter !== null &&
    adapter.isFallbackAdapter !== true &&
    adapter.features.includes("shader-f16") &&
    adapter.maxBufferSize >= GPU_MIN_BUFFER_BYTES &&
    adapter.maxStorageBufferBindingSize >= GPU_MIN_STORAGE_BYTES;
  return gpuOk ? ["webgpu", "wasm"] : ["wasm"];
}
