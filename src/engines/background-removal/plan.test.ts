import { describe, expect, it } from 'vitest';
import { planRuns } from './plan';
import type { HardwareAdapter, HardwareInfo } from './types';

const MIB = 1024 * 1024;

const fp16Adapter: HardwareAdapter = {
  features: ['shader-f16'],
  maxBufferSize: 256 * MIB,
  maxStorageBufferBindingSize: 128 * MIB,
};

const desktop: HardwareInfo = {
  hasWebGpu: true,
  userAgent:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  deviceMemoryGb: 8,
  hardwareConcurrency: 8,
  maxTouchPoints: 0,
  adapter: fp16Adapter,
};

function hardware(overrides: Partial<HardwareInfo>): HardwareInfo {
  return { ...desktop, ...overrides };
}

describe('planRuns', () => {
  it('uses Full on WebGPU on a capable desktop, falling back through Lite and CPU', () => {
    expect(planRuns('auto', desktop)).toEqual([
      { model: 'full', backend: 'webgpu' },
      { model: 'lite', backend: 'webgpu' },
      { model: 'lite', backend: 'wasm' },
    ]);
  });

  it('falls back to Full then Lite on the CPU without WebGPU', () => {
    const cpuOnly = hardware({ hasWebGpu: false, adapter: null });
    expect(planRuns('auto', cpuOnly)).toEqual([
      { model: 'full', backend: 'wasm' },
      { model: 'lite', backend: 'wasm' },
    ]);
  });

  it('drops Full on low-memory devices', () => {
    expect(planRuns('auto', hardware({ hasWebGpu: false, adapter: null, deviceMemoryGb: 2 }))).toEqual(
      [{ model: 'lite', backend: 'wasm' }],
    );
  });

  it('does not use WebGPU on iOS or without an fp16 adapter', () => {
    const iphone = hardware({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1',
    });
    expect(planRuns('auto', iphone)).toEqual([{ model: 'lite', backend: 'wasm' }]);

    const noFp16 = hardware({
      adapter: { ...fp16Adapter, features: [] },
    });
    expect(planRuns('auto', noFp16)).toEqual([
      { model: 'full', backend: 'wasm' },
      { model: 'lite', backend: 'wasm' },
    ]);
  });

  it('checks the adapter limits and the browser family', () => {
    const smallLimits = hardware({
      adapter: { ...fp16Adapter, maxBufferSize: 128 * MIB },
    });
    expect(planRuns('auto', smallLimits)).toEqual([
      { model: 'full', backend: 'wasm' },
      { model: 'lite', backend: 'wasm' },
    ]);

    const safari = hardware({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      maxTouchPoints: 2,
    });
    expect(planRuns('auto', safari)).toEqual([{ model: 'lite', backend: 'wasm' }]);
  });

  it('treats unreported device memory as enough', () => {
    expect(planRuns('auto', hardware({ hasWebGpu: true, deviceMemoryGb: null }))).toEqual([
      { model: 'full', backend: 'webgpu' },
      { model: 'lite', backend: 'webgpu' },
      { model: 'lite', backend: 'wasm' },
    ]);
  });

  it('respects an explicit Lite choice', () => {
    expect(planRuns('lite', desktop)).toEqual([
      { model: 'lite', backend: 'webgpu' },
      { model: 'lite', backend: 'wasm' },
    ]);
    expect(planRuns('lite', hardware({ hasWebGpu: false, adapter: null }))).toEqual([
      { model: 'lite', backend: 'wasm' },
    ]);
  });

  it('honours an explicit Full choice, even where auto would decline WebGPU', () => {
    expect(planRuns('full', desktop)).toEqual([
      { model: 'full', backend: 'webgpu' },
      { model: 'lite', backend: 'webgpu' },
      { model: 'lite', backend: 'wasm' },
    ]);
    const safari = hardware({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    });
    expect(planRuns('full', safari)).toEqual([
      { model: 'full', backend: 'wasm' },
      { model: 'lite', backend: 'wasm' },
    ]);
  });
});
