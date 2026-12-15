/**
 * The same bytes typed as backed by a plain ArrayBuffer, which Blob, File and postMessage
 * transfer lists require. A view over a SharedArrayBuffer is copied; any other is not.
 */
export function arrayBufferView(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return bytes.buffer instanceof ArrayBuffer
    ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : bytes.slice();
}

/**
 * The ArrayBuffer behind a view, for a postMessage transfer list. A view over a
 * SharedArrayBuffer gets its own copy of just its bytes; otherwise the whole buffer is returned.
 */
export function transferableBuffer(view: ArrayBufferView): ArrayBuffer {
  return view.buffer instanceof ArrayBuffer
    ? view.buffer
    : new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;
}
