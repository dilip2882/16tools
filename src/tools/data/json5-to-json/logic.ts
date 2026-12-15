import { ToolError } from '@/lib/errors';
import { lazyLib } from '@/lib/lazy';
import type { Options } from './options';
import { s } from './strings';
import { isNumber, isObject, isString } from '@/lib/guards';

/** Deepest nesting accepted. JSON.stringify recurses, and Safari's stack is the smallest. */
export const MAX_DEPTH = 500;

const loadJson5 = lazyLib(async () => (await import('json5')).default);

export interface Json5Result { output: string; summary: string; warnings: string[] }

type JsonValue =
  | null
  | undefined
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };
type Container = JsonValue[] | Record<string, JsonValue>;

function isContainer(value: JsonValue): value is Container {
  return isObject(value);
}

export interface Survey { values: number; nonFinite: number; unsafe: number }

/** Counts values and the numbers JSON cannot hold, checking depth without recursion. */
export function survey(root: JsonValue): Survey {
  let values = 0;
  let nonFinite = 0;
  let unsafe = 0;
  const stack: { value: JsonValue; depth: number }[] = [{ value: root, depth: 0 }];
  while (stack.length > 0) {
    const item = stack.pop();
    if (!item) break;
    values += 1;
    const { value, depth } = item;
    if (isNumber(value)) {
      if (!Number.isFinite(value)) nonFinite += 1;
      else if (Number.isInteger(value) && !Number.isSafeInteger(value)) unsafe += 1;
    }
    if (!isContainer(value)) continue;
    if (depth >= MAX_DEPTH) throw new ToolError(s.tooDeep(MAX_DEPTH));
    const children = Array.isArray(value) ? value : Object.values(value);
    for (const child of children) stack.push({ value: child, depth: depth + 1 });
  }
  return { values, nonFinite, unsafe };
}

function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** A copy with every object's keys in code-point order. A key named __proto__ stays a key. */
function sortedCopy(value: JsonValue): JsonValue {
  if (!isContainer(value)) return value;
  if (Array.isArray(value)) return value.map(sortedCopy);
  const out: Record<string, JsonValue> = Object.create(null);
  for (const key of Object.keys(value).toSorted(compareKeys)) {
    Object.defineProperty(out, key, {
      value: sortedCopy(value[key]),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return out;
}

export async function json5ToJson(input: string, options: Options): Promise<Json5Result> {
  const JSON5 = await loadJson5();
  let value: JsonValue;
  try {
    value = JSON5.parse(input.replace(/^﻿/, ''));
  } catch (error) {
    const { lineNumber, columnNumber, message } = isObject(error) ? error : {};
    const detail = isString(message) ? message.replace(/^JSON5: /, '') : undefined;
    if (isNumber(lineNumber) && isNumber(columnNumber)) {
      throw new ToolError(s.invalidAt(lineNumber, columnNumber), { detail, cause: error });
    }
    throw new ToolError(s.invalid, { detail, cause: error });
  }
  const facts = survey(value);
  const indent =
    options.indent === 'min' ? undefined : options.indent === 'tab' ? '\t' : Number(options.indent);
  const data = options.sortKeys ? sortedCopy(value) : value;
  const output = `${JSON.stringify(data, null, indent)}\n`;

  const warnings: string[] = [];
  if (facts.nonFinite > 0) warnings.push(s.nonFinite(facts.nonFinite));
  if (facts.unsafe > 0) warnings.push(s.unsafe(facts.unsafe));
  return { output, summary: s.converted(facts.values), warnings };
}
