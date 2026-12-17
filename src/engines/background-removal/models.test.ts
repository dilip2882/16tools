import { describe, expect, it } from 'vitest';
import { MODELS, modelSpec, parseModelChoice } from './models';

describe('model choices', () => {
  it('parses explicit choices and defaults everything else to auto', () => {
    expect(parseModelChoice('lite')).toBe('lite');
    expect(parseModelChoice('full')).toBe('full');
    expect(parseModelChoice('auto')).toBe('auto');
    expect(parseModelChoice(null)).toBe('auto');
    expect(parseModelChoice(undefined)).toBe('auto');
    expect(parseModelChoice('huge')).toBe('auto');
  });

  it('pins the Hugging Face repositories, revisions and byte counts', () => {
    expect(modelSpec('lite')).toEqual({
      id: 'lite',
      label: 'Lite',
      repo: 'studioludens/birefnet-lite-512',
      revision: '4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7',
      file: 'onnx/model_fp16.onnx',
      bytes: 98_484_532,
    });
    expect(modelSpec('full')).toEqual({
      id: 'full',
      label: 'Full',
      repo: 'naddy24/birefnet-512-webgpu',
      revision: 'ca02a86c094927479e2be583abe87f8ea73fcfda',
      file: 'onnx/model_fp16.onnx',
      bytes: 473_435_223,
    });
    expect(MODELS.lite.bytes).toBeLessThan(MODELS.full.bytes);
  });
});

describe('runtime integrity', () => {
  it('pins a sha384 hash for both jsDelivr runtime files and nothing else', async () => {
    const { ONNX_WASM_URLS, runtimeIntegrity } = await import('#/engines/transformers-runtime');
    expect(runtimeIntegrity(ONNX_WASM_URLS.mjs)).toMatch(/^sha384-/);
    expect(runtimeIntegrity(ONNX_WASM_URLS.wasm)).toMatch(/^sha384-/);
    expect(runtimeIntegrity('https://huggingface.co/x')).toBeUndefined();
  });
});
