import { isBoolean, isNumber } from '@/lib/guards';
import type { HardwareAdapter, HardwareInfo } from './types';

export const GPU_ADAPTER_TIMEOUT_MS = 5_000;

interface MemoryNavigator extends Navigator {
  readonly deviceMemory?: number;
}

function currentNavigator(): MemoryNavigator | null {
  return typeof navigator === 'undefined' ? null : navigator;
}

function isFallbackAdapter(adapter: GPUAdapter): boolean {
  if (!('isFallbackAdapter' in adapter)) return false;
  const value = adapter.isFallbackAdapter;
  return isBoolean(value) && value;
}

function adapterInfo(adapter: GPUAdapter): HardwareAdapter | null {
  const { limits, features } = adapter;
  const maxBufferSize = limits.maxBufferSize;
  const maxStorageBufferBindingSize = limits.maxStorageBufferBindingSize;
  if (!isNumber(maxBufferSize) || !isNumber(maxStorageBufferBindingSize)) return null;
  const names: string[] = [];
  if (features.has('shader-f16')) names.push('shader-f16');
  return {
    isFallbackAdapter: isFallbackAdapter(adapter),
    features: names,
    maxBufferSize,
    maxStorageBufferBindingSize,
  };
}

async function readAdapter(gpu: GPU): Promise<HardwareAdapter | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const pending = Promise.resolve(gpu.requestAdapter()).then(
      (adapter) => (adapter ? adapterInfo(adapter) : null),
      () => null,
    );
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), GPU_ADAPTER_TIMEOUT_MS);
    });
    return await Promise.race([pending, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Probes this browser's WebGPU adapter (with a timeout) and the hardware hints it exposes. */
export async function probeHardware(): Promise<HardwareInfo> {
  const nav = currentNavigator();
  if (!nav) {
    return {
      hasWebGpu: false,
      userAgent: '',
      deviceMemoryGb: null,
      hardwareConcurrency: 0,
      maxTouchPoints: 0,
      adapter: null,
    };
  }
  const gpu = nav.gpu ?? null;
  const adapter = gpu ? await readAdapter(gpu) : null;
  const memory = nav.deviceMemory;
  return {
    hasWebGpu: gpu !== null,
    userAgent: nav.userAgent,
    deviceMemoryGb: isNumber(memory) ? memory : null,
    hardwareConcurrency: nav.hardwareConcurrency,
    maxTouchPoints: nav.maxTouchPoints,
    adapter,
  };
}
