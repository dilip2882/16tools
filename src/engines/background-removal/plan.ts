import type { HardwareInfo, ModelChoice, RunPlan } from './types';

const MIB = 1024 * 1024;

/** Adapter limits the Full model needs: 256 MiB buffers and 128 MiB storage bindings. */
export const GPU_MIN_BUFFER_BYTES = 256 * MIB;
export const GPU_MIN_STORAGE_BYTES = 128 * MIB;
export const MIN_DEVICE_MEMORY_GB = 4;
export const MIN_HARDWARE_CONCURRENCY = 4;

const IOS_UA = /iPhone|iPad|iPod/i;
const CHROMIUM_UA = /Chrome|Chromium|Edg|OPR|SamsungBrowser/i;
const MAC_UA = /Macintosh/i;

/**
 * The order to try model/backend pairs, best first. WebGPU is only considered on desktop
 * Chromium-family browsers with an fp16 adapter of the required buffer limits and enough
 * reported memory; otherwise CPU fallbacks stay available.
 */
export function planRuns(choice: ModelChoice, hardware: HardwareInfo): RunPlan[] {
  const adapter = hardware.adapter;
  const isIos = IOS_UA.test(hardware.userAgent);
  const chromium = CHROMIUM_UA.test(hardware.userAgent);
  const isMac = MAC_UA.test(hardware.userAgent);
  const singleThreadOnly = isIos || (isMac && hardware.maxTouchPoints > 1);
  const memoryOk = hardware.deviceMemoryGb === null || hardware.deviceMemoryGb >= MIN_DEVICE_MEMORY_GB;
  const adapterFp16 =
    hardware.hasWebGpu &&
    !isIos &&
    chromium &&
    adapter !== null &&
    adapter.isFallbackAdapter !== true &&
    adapter.features.includes('shader-f16');
  const limitsOk =
    adapter !== null &&
    adapter.maxBufferSize >= GPU_MIN_BUFFER_BYTES &&
    adapter.maxStorageBufferBindingSize >= GPU_MIN_STORAGE_BYTES;
  const gpuOk = adapterFp16 && memoryOk && limitsOk;
  const fullCpuOk =
    memoryOk && hardware.hardwareConcurrency >= MIN_HARDWARE_CONCURRENCY && !singleThreadOnly;

  if (choice === 'lite') {
    return gpuOk
      ? [
          { model: 'lite', backend: 'webgpu' },
          { model: 'lite', backend: 'wasm' },
        ]
      : [{ model: 'lite', backend: 'wasm' }];
  }

  if (choice === 'full') {
    if (adapterFp16) {
      return [
        { model: 'full', backend: 'webgpu' },
        { model: 'lite', backend: 'webgpu' },
        { model: 'lite', backend: 'wasm' },
      ];
    }
    return [
      { model: 'full', backend: 'wasm' },
      { model: 'lite', backend: 'wasm' },
    ];
  }

  if (gpuOk) {
    return [
      { model: 'full', backend: 'webgpu' },
      { model: 'lite', backend: 'webgpu' },
      { model: 'lite', backend: 'wasm' },
    ];
  }
  if (fullCpuOk) {
    return [
      { model: 'full', backend: 'wasm' },
      { model: 'lite', backend: 'wasm' },
    ];
  }
  return [{ model: 'lite', backend: 'wasm' }];
}
