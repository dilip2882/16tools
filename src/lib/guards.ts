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

