import {
  isJsonArray,
  isJsonObject,
  MAX_DEPTH,
  parseJson,
  stringifyJson,
  type JsonObject,
  type JsonValue,
  type PathSegment,
} from '@/engines/json-tree';
import { ToolError } from '@/lib/errors';
import type { Options } from './options';
import { s } from './strings';
import { isNumber, isString } from '@/lib/guards';

export const SEPARATORS: Record<Options['separator'], string> = {
  dot: '.',
  slash: '/',
  underscore: '_',
  double: '__',
};

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const INDEX = /^(?:0|[1-9]\d*)$/;

export type PathStyle =
  { notation: 'dot'; separator: string; arrays: boolean } | { notation: 'bracket' };

/** Writes a path in the chosen notation. Bracket paths are unambiguous. */
export function writePath(segments: readonly PathSegment[], style: PathStyle): string {
  if (style.notation === 'dot') return segments.map(String).join(style.separator);
  let path = '';
  for (const segment of segments) {
    if (isNumber(segment)) path += `[${segment}]`;
    else if (IDENTIFIER.test(segment)) path += path ? `.${segment}` : segment;
    else path += `[${JSON.stringify(segment)}]`;
  }
  return path;
}

/** Reads a path back into segments, or returns null when it is not a valid bracket path. */
export function readPath(path: string, style: PathStyle): PathSegment[] | null {
  if (style.notation === 'dot') {
    return path
      .split(style.separator)
      .map((part) => (style.arrays && INDEX.test(part) ? Number(part) : part));
  }
  const segments: PathSegment[] = [];
  let i = 0;
  let expectName = true;
  while (i < path.length) {
    const char = path[i];
    if (char === '[') {
      const close = path.indexOf(']', i);
      if (path[i + 1] === '"') {
        // A quoted key ends at the first `"]` whose quote is not escaped.
        let end = i + 2;
        for (;;) {
          end = path.indexOf('"]', end);
          if (end < 0) return null;
          let backslashes = 0;
          for (let j = end - 1; path[j] === '\\'; j--) backslashes++;
          if (backslashes % 2 === 0) break;
          end++;
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(path.slice(i + 1, end + 1));
        } catch {
          return null;
        }
        if (!isString(parsed)) return null; // the slice is a quoted JSON string
        segments.push(parsed);
        i = end + 2;
      } else {
        if (close < 0) return null;
        const digits = path.slice(i + 1, close);
        if (!INDEX.test(digits)) return null;
        segments.push(Number(digits));
        i = close + 1;
      }
      expectName = false;
    } else if (char === '.' && !expectName) {
      i++;
      expectName = true;
      if (i >= path.length) return null;
    } else if (expectName) {
      let end = i;
      while (end < path.length && path[end] !== '.' && path[end] !== '[') end++;
      if (end === i) return null;
      segments.push(path.slice(i, end));
      i = end;
      expectName = false;
    } else {
      return null;
    }
  }
  return segments.length > 0 ? segments : null;
}

export interface FlattenResult {
  value: JsonObject;
  paths: number;
  /** Keys that a separator-only path cannot tell apart from structure. */
  ambiguous: number;
  /** Paths that came out identical to an earlier one. */
  collisions: number;
}

export function flatten(root: JsonValue, style: PathStyle): FlattenResult {
  if (!isJsonObject(root) && !isJsonArray(root)) {
    throw new ToolError(s.notContainer, { detail: s.notContainerDetail });
  }
  const value: JsonObject = new Map();
  let ambiguous = 0;
  let collisions = 0;
  const segments: PathSegment[] = [];
  const visit = (node: JsonValue) => {
    const children: Iterable<[PathSegment, JsonValue]> | null = isJsonObject(node)
      ? node
      : isJsonArray(node)
        ? node.entries()
        : null;
    let empty = true;
    if (children) {
      for (const [key, child] of children) {
        empty = false;
        if (
          style.notation === 'dot' &&
          isString(key) &&
          (key.includes(style.separator) || INDEX.test(key))
        ) {
          ambiguous++;
        }
        segments.push(key);
        visit(child);
        segments.pop();
      }
    }
    if (empty && segments.length > 0) {
      const path = writePath(segments, style);
      if (value.has(path)) collisions++;
      value.set(path, node);
    }
  };
  visit(root);
  return { value, paths: value.size, ambiguous, collisions };
}

export interface UnflattenResult { value: JsonValue; paths: number; holes: number }

const conflict = (key: string): never => {
  throw new ToolError(s.conflict(key), { detail: s.conflictDetail });
};

const put = (
  container: JsonValue[] | JsonObject,
  segment: PathSegment,
  value: JsonValue,
  key: string,
): void => {
  if (isJsonArray(container)) {
    if (!isNumber(segment)) return conflict(key); // the container was made for this segment
    container[segment] = value;
  } else {
    if (isNumber(segment)) return conflict(key); // the container was made for this segment
    container.set(segment, value);
  }
};

const get = (container: JsonValue[] | JsonObject, segment: PathSegment, key: string) => {
  if (isJsonArray(container)) {
    if (!isNumber(segment)) return conflict(key);
    return segment in container ? container[segment] : undefined;
  }
  if (isNumber(segment)) return conflict(key);
  return container.get(segment);
};

export function unflatten(flat: JsonValue, style: PathStyle): UnflattenResult {
  if (!isJsonObject(flat)) {
    throw new ToolError(s.notFlat, {
      detail: s.notFlatDetail(isJsonArray(flat) ? s.typeArray : s.typeValue),
    });
  }
  if (flat.size === 0) return { value: new Map(), paths: 0, holes: 0 };
  const maxIndex = flat.size * 10 + 1000;
  const arrays: JsonValue[][] = [];
  const parsed: Array<[string, PathSegment[], JsonValue]> = [];
  for (const [key, value] of flat) {
    const segments = readPath(key, style);
    if (!segments) throw new ToolError(s.badPath(key), { detail: s.badPathDetail });
    if (segments.length > MAX_DEPTH) throw new ToolError(s.tooDeep(key));
    if (segments.some((segment) => isNumber(segment) && segment > maxIndex)) {
      throw new ToolError(s.hugeIndex(key), { detail: s.hugeIndexDetail });
    }
    parsed.push([key, segments, value]);
  }
  const first = parsed[0]?.[1][0];
  const make = (segment: PathSegment | undefined): JsonValue[] | JsonObject => {
    if (!isNumber(segment)) return new Map();
    const array: JsonValue[] = [];
    arrays.push(array);
    return array;
  };
  const root = make(first);
  for (const [key, segments, value] of parsed) {
    let container = root;
    for (let i = 0; i < segments.length - 1; i++) {
      const segment = segments[i];
      if (segment === undefined) return conflict(key); // i is within segments
      let child = get(container, segment, key);
      if (child === undefined) {
        child = make(segments[i + 1]);
        put(container, segment, child, key);
      }
      if (!isJsonArray(child) && !isJsonObject(child)) return conflict(key);
      container = child;
    }
    const last = segments.at(-1);
    if (last === undefined) return conflict(key); // readPath rejects empty segments
    if (get(container, last, key) !== undefined) conflict(key);
    put(container, last, value, key);
  }
  let holes = 0;
  for (const array of arrays) {
    for (let i = 0; i < array.length; i++) {
      if (!(i in array)) {
        array[i] = null;
        holes++;
      }
    }
  }
  return { value: root, paths: parsed.length, holes };
}

export function styleOf(options: Options): PathStyle {
  return options.notation === 'bracket'
    ? { notation: 'bracket' }
    : { notation: 'dot', separator: SEPARATORS[options.separator], arrays: options.arrays };
}

export interface ConvertResult { output: string; notice: { tone: 'ok' | 'warn'; text: string } }

export function convert(input: string, options: Options): ConvertResult {
  const { value } = parseJson(input);
  const style = styleOf(options);
  const lines: string[] = [];
  let output: string;
  if (options.direction === 'flatten') {
    const result = flatten(value, style);
    output = stringifyJson(result.value, '  ');
    lines.push(s.flattened(result.paths));
    if (result.ambiguous > 0) lines.push(s.ambiguous(result.ambiguous));
    if (result.collisions > 0) lines.push(s.collisions(result.collisions));
  } else {
    const result = unflatten(value, style);
    output = stringifyJson(result.value, '  ');
    lines.push(s.unflattened(result.paths));
    if (result.holes > 0) lines.push(s.holes(result.holes));
  }
  return { output, notice: { tone: lines.length > 1 ? 'warn' : 'ok', text: lines.join(' ') } };
}
