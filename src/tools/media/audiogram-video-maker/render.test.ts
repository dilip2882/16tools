import { describe, expect, it, vi } from 'vitest';
import { abortError } from '@/lib/errors';
import { readCover } from './render';

describe('readCover cancellation', () => {
  it('forwards AbortSignal to decodeBitmap and preserves AbortError', async () => {
    const controller = new AbortController();
    const decode = vi.fn(async (_file: File, options?: { signal?: AbortSignal }) => {
      expect(options?.signal).toBe(controller.signal);
      controller.abort();
      throw abortError();
    });

    const file = new File([new Uint8Array([1, 2, 3])], 'cover.heic', { type: 'image/heic' });
    await expect(readCover(file, 200, controller.signal, decode)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('closes a decoded bitmap immediately when aborted right after decode', async () => {
    const controller = new AbortController();
    const close = vi.fn();
    const decode = vi.fn(async () => {
      controller.abort();
      return { width: 100, height: 100, close };
    });

    const file = new File([new Uint8Array([1, 2, 3])], 'cover.heic', { type: 'image/heic' });
    await expect(readCover(file, 200, controller.signal, decode)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('refuses before decoding when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const decode = vi.fn(async () => ({ width: 100, height: 100, close: vi.fn() }));

    const file = new File([new Uint8Array([1, 2, 3])], 'cover.heic', { type: 'image/heic' });
    await expect(readCover(file, 200, controller.signal, decode)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(decode).not.toHaveBeenCalled();
  });
});
