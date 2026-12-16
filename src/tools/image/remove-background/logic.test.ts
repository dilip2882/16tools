import { describe, expect, it } from 'vitest';
import { ToolError } from '@/lib/errors';
import {
  backgroundHex,
  outputName,
  progressFraction,
  progressLabel,
  resolveBackground,
  storedModelChoice,
} from './logic';

describe('resolveBackground', () => {
  it('keeps transparency', () => {
    expect(resolveBackground('transparent', '#123456')).toBeNull();
    expect(backgroundHex('transparent', '#123456')).toBeNull();
  });

  it('uses white and custom colours', () => {
    expect(resolveBackground('white', '#123456')).toEqual({ r: 255, g: 255, b: 255 });
    expect(backgroundHex('white', '#123456')).toBe('#ffffff');
    expect(resolveBackground('custom', '#336699')).toEqual({ r: 51, g: 102, b: 153 });
    expect(backgroundHex('custom', '#336699')).toBe('#336699');
  });

  it('refuses a malformed custom colour', () => {
    expect(() => resolveBackground('custom', 'blue')).toThrow(ToolError);
  });
});

describe('storedModelChoice', () => {
  it('keeps known choices and falls back to auto', () => {
    expect(storedModelChoice('auto')).toBe('auto');
    expect(storedModelChoice('lite')).toBe('lite');
    expect(storedModelChoice('full')).toBe('full');
    expect(storedModelChoice('huge')).toBe('auto');
    expect(storedModelChoice(3)).toBe('auto');
    expect(storedModelChoice(null)).toBe('auto');
  });
});

describe('outputName', () => {
  it('always names a PNG and keeps the stem, Unicode included', () => {
    expect(outputName('Photo.JPG')).toBe('Photo-remove-background.png');
    expect(outputName('café ☕.webp')).toBe('café ☕-remove-background.png');
    expect(outputName('archive.tar.png')).toBe('archive.tar-remove-background.png');
    expect(outputName('   ')).toBe('image-remove-background.png');
  });
});

describe('progress helpers', () => {
  it('labels each stage and measures downloads', () => {
    expect(progressLabel(null)).toBe('Preparing the image');
    expect(
      progressLabel({
        stage: 'downloading',
        model: 'lite',
        backend: 'wasm',
        loaded: 1024 * 1024,
        total: 4 * 1024 * 1024,
      }),
    ).toBe('Downloading the model: 1 MB of 4 MB');
    expect(progressLabel({ stage: 'loading', model: 'full', backend: 'webgpu' })).toBe(
      'Loading Full on WebGPU',
    );
    expect(progressLabel({ stage: 'running', model: 'lite', backend: 'wasm' })).toBe(
      'Removing the background with Lite on WebAssembly',
    );
    expect(progressFraction(null)).toBeNull();
    expect(
      progressFraction({
        stage: 'downloading',
        model: 'lite',
        backend: 'wasm',
        loaded: 1024,
        total: 4096,
      }),
    ).toBe(0.25);
    expect(
      progressFraction({ stage: 'downloading', model: 'lite', backend: 'wasm', loaded: 10 }),
    ).toBeNull();
  });
});
