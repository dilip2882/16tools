/**
 * The same bytes typed as backed by a plain ArrayBuffer, which Blob, File and postMessage
 * transfer lists require. A view over a SharedArrayBuffer is copied; any other is not.
 */
export function arrayBufferView(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return bytes.buffer instanceof ArrayBuffer
    ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : bytes.slice();
}
