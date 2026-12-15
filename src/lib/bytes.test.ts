import { describe, expect, it } from 'vitest';
import { arrayBufferView, transferableBuffer } from './bytes';

describe('arrayBufferView', () => {
  it('keeps a view over a plain ArrayBuffer without copying, offset and length included', () => {
    const buffer = new ArrayBuffer(8);
    const bytes = new Uint8Array(buffer, 2, 4);
    const view = arrayBufferView(bytes);
    expect(view.buffer).toBe(buffer);
    expect(view.byteOffset).toBe(2);
    expect(view.byteLength).toBe(4);
  });

  it('copies a view over a SharedArrayBuffer into a plain ArrayBuffer', () => {
    const bytes = new Uint8Array(new SharedArrayBuffer(3));
    bytes.set([1, 2, 3]);
    const view = arrayBufferView(bytes);
    expect(view.buffer).toBeInstanceOf(ArrayBuffer);
    expect([...view]).toEqual([1, 2, 3]);
  });
});

describe('transferableBuffer', () => {
  it('returns the whole plain buffer behind a view', () => {
    const buffer = new ArrayBuffer(8);
    expect(transferableBuffer(new Uint8Array(buffer, 2, 4))).toBe(buffer);
  });

  it('copies just the viewed bytes out of a SharedArrayBuffer', () => {
    const shared = new Uint8Array(new SharedArrayBuffer(4));
    shared.set([1, 2, 3, 4]);
    const out = transferableBuffer(shared.subarray(1, 3));
    expect(out).toBeInstanceOf(ArrayBuffer);
    expect([...new Uint8Array(out)]).toEqual([2, 3]);
  });
});
