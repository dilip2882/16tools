import { isBoolean, isNumber, isObject, isString } from '@/lib/guards';

/** A value that JSON.parse can return. */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

type JsonContainer = JsonValue[] | Record<string, JsonValue>;

function isContainer(value: unknown): value is JsonContainer {
  return isObject(value);
}

/** Whether a value is JSON-like: a scalar, or plain objects and arrays of them (cycles allowed). */
export function isJsonValue(value: unknown): value is JsonValue {
  if (value === null || isString(value) || isNumber(value) || isBoolean(value)) return true;
  if (!isContainer(value)) return false;
  const seen = new WeakSet<JsonContainer>();
  const pending: unknown[] = [value];
  while (pending.length > 0) {
    const item = pending.pop();
    if (item === null || isString(item) || isNumber(item) || isBoolean(item)) continue;
    if (!isContainer(item)) return false;
    if (seen.has(item)) continue;
    seen.add(item);
    if (Array.isArray(item)) {
      for (const child of item) pending.push(child);
      continue;
    }
    const prototype = Object.getPrototypeOf(item);
    if (prototype !== Object.prototype && prototype !== null) return false;
    for (const child of Object.values(item)) pending.push(child);
  }
  return true;
}
