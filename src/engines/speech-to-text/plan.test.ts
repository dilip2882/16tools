import { describe, expect, it } from "vitest";
import type { HardwareAdapter, HardwareInfo } from "#/engines/transformers-runtime";
import { planBackends } from "./plan";

const MIB = 1024 * 1024;

const fp16Adapter: HardwareAdapter = {
  features: ["shader-f16"],
  maxBufferSize: 256 * MIB,
  maxStorageBufferBindingSize: 128 * MIB,
};

const desktop: HardwareInfo = {
  hasWebGpu: true,
  userAgent:
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  deviceMemoryGb: 8,
  hardwareConcurrency: 8,
  maxTouchPoints: 0,
  adapter: fp16Adapter,
};

function hardware(overrides: Partial<HardwareInfo>): HardwareInfo {
  return { ...desktop, ...overrides };
}

describe("planBackends", () => {
  it("tries WebGPU first on a capable Chromium desktop, then WASM", () => {
    expect(planBackends(desktop)).toEqual(["webgpu", "wasm"]);
  });

  it("uses WASM without WebGPU or an adapter", () => {
    expect(planBackends(hardware({ hasWebGpu: false, adapter: null }))).toEqual(["wasm"]);
    expect(planBackends(hardware({ adapter: null }))).toEqual(["wasm"]);
  });

  it("declines WebGPU on iOS, other browsers, low memory or missing fp16 limits", () => {
    const ios = hardware({
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1",
    });
    expect(planBackends(ios)).toEqual(["wasm"]);

    const safari = hardware({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
    });
    expect(planBackends(safari)).toEqual(["wasm"]);
    expect(planBackends(hardware({ deviceMemoryGb: 2 }))).toEqual(["wasm"]);
    expect(planBackends(hardware({ adapter: { ...fp16Adapter, features: [] } }))).toEqual(["wasm"]);
    expect(planBackends(hardware({ adapter: { ...fp16Adapter, maxBufferSize: 128 * MIB } }))).toEqual(
      ["wasm"],
    );
    expect(
      planBackends(
        hardware({ adapter: { ...fp16Adapter, maxStorageBufferBindingSize: 64 * MIB } }),
      ),
    ).toEqual(["wasm"]);
    expect(planBackends(hardware({ adapter: { ...fp16Adapter, isFallbackAdapter: true } }))).toEqual(
      ["wasm"],
    );
  });

  it("treats unreported device memory as enough", () => {
    expect(planBackends(hardware({ deviceMemoryGb: null }))).toEqual(["webgpu", "wasm"]);
  });
});
