/** Shared runtime type guards; each keeps the exact semantics of the `typeof` check it replaces. */

/** `typeof value === 'string'`. */
export function isString(value: unknown): value is string {
  return typeof value === 'string';
}

/** `typeof value === 'number'`; `NaN` still counts as a number. */
export function isNumber(value: unknown): value is number {
  return typeof value === 'number';
}

/** A number that is neither `NaN` nor infinite. */
export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** `typeof value === 'boolean'`. */
export function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

/** `typeof value === 'bigint'`. */
export function isBigInt(value: unknown): value is bigint {
  return typeof value === 'bigint';
}

/** `typeof value === 'symbol'`. */
export function isSymbol(value: unknown): value is symbol {
  return typeof value === 'symbol';
}

/** `typeof value === 'function'`. */
export function isFunction(value: unknown): value is Function {
  return typeof value === 'function';
}

/** Non-null `typeof value === 'object'`; arrays count as objects. */
export function isObject<T extends Record<PropertyKey, unknown>>(value: unknown): value is T {
  return typeof value === 'object' && value !== null;
}

/** Non-null `typeof value === 'object'` that is not an array. */
export function isRecord<T extends Record<PropertyKey, unknown>>(value: unknown): value is T {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A worker's global scope, which posts to the page with a transfer list. */
export interface WorkerScope {
  postMessage<T>(message: T, transfer: Transferable[]): void;
}

/** A worker global scope: it posts messages directly and has no DOM document. */
export function isWorkerScope(value: unknown): value is WorkerScope {
  return isObject(value) && isFunction(value.postMessage) && !('document' in value);
}

/** A view of the same bytes over a plain ArrayBuffer; copies only when it sits on a SharedArrayBuffer. */
export function plainBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  if (bytes.buffer instanceof ArrayBuffer) {
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  return new Uint8Array(bytes);
}

