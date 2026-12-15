import { describe, expect, it } from 'vitest';
import { arrayBufferView } from './bytes';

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
