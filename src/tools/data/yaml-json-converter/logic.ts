import type * as JsYaml from 'js-yaml';
import type { Document as YamlDocument } from 'js-yaml';
import { ToolError } from '@/lib/errors';
import { formatNumber } from '@/lib/format';
import { isJsonValue, type JsonValue } from '@/lib/json-value';
import { lazyLib } from '@/lib/lazy';
import type { Options } from './options';
import { s } from './strings';
import { isBoolean, isNumber, isObject, isString } from '@/lib/guards';

/** Most values the data may hold once aliases are expanded. */
export const MAX_VALUES = 1_000_000;
/** Deepest nesting the parser accepts, and the deepest the expanded data may reach. */
export const MAX_PARSE_DEPTH = 500;
export const MAX_HEIGHT = 1000;

const loadYaml = lazyLib(() => import('js-yaml'));

export interface ConversionResult { output: string; summary: string; warnings: string[] }

type Container = Record<string, JsonValue> | JsonValue[];

function isContainer<T>(value: T): value is T & Container {
  return isObject(value);
}

function children(value: Container): JsonValue[] {
  return Array.isArray(value) ? value : Object.values(value);
}

interface Measure { size: number; height: number; nonFinite: number; unsafe: number }

const leaf = <T>(value: T): Measure => ({
  size: 1,
  height: 1,
  nonFinite: isNumber(value) && !Number.isFinite(value) ? 1 : 0,
  unsafe:
    isNumber(value) && Number.isInteger(value) && !Number.isSafeInteger(value) ? 1 : 0,
});

/**
 * Counts what the data becomes once every alias is copied in place, without
 * copying anything. A YAML file can make a few lines of aliases stand for
 * billions of values, or refer to itself, and JSON has no aliases.
 */
export function measure<T>(roots: readonly T[]): Measure {
  const memo = new Map<Container, Measure>();
  const active = new Set<Container>();
  const total: Measure = { size: 0, height: 0, nonFinite: 0, unsafe: 0 };

  const add = (into: Measure, part: Measure) => {
    into.size += part.size;
    into.height = Math.max(into.height, part.height + 1);
    into.nonFinite += part.nonFinite;
    into.unsafe += part.unsafe;
    if (into.size > MAX_VALUES) throw new ToolError(s.tooLarge(formatNumber(MAX_VALUES, 0)));
  };

  for (const root of roots) {
    if (!isContainer(root)) {
      add(total, leaf(root));
      continue;
    }
    const stack: { node: Container; kids: JsonValue[]; next: number; m: Measure }[] = [];
    const open = (node: Container) => {
      if (active.has(node)) throw new ToolError(s.cycle);
      if (stack.length >= MAX_HEIGHT) throw new ToolError(s.tooDeep(MAX_HEIGHT));
      active.add(node);
      stack.push({
        node,
        kids: children(node),
        next: 0,
        m: { size: 1, height: 1, nonFinite: 0, unsafe: 0 },
      });
    };
    open(root);
    while (stack.length > 0) {
      const top = stack.at(-1);
      if (top === undefined) break;
      if (top.next < top.kids.length) {
        const kid = top.kids[top.next++];
        if (!isContainer(kid)) add(top.m, leaf(kid));
        else {
          const known = memo.get(kid);
          if (known) add(top.m, known);
          else open(kid);
        }
        continue;
      }
      stack.pop();
      active.delete(top.node);
      memo.set(top.node, top.m);
      const parent = stack.at(-1);
      add(parent ? parent.m : total, top.m);
    }
  }
  return total;
}

function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** A copy with every mapping's keys in code-point order. Keys such as __proto__ stay plain keys. */
function sortedCopy(value: JsonValue | undefined): JsonValue {
  if (!isContainer(value)) {
    if (value === null || isString(value) || isNumber(value) || isBoolean(value)) return value;
    return null;
  }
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

function yamlMark(cause: unknown): { line: number; column: number } | null {
  if (!isObject(cause) || !isObject(cause.mark)) return null;
  const { line, column } = cause.mark;
  return isNumber(line) && isNumber(column) ? { line, column } : null;
}

function yamlReason(cause: unknown): string | undefined {
  if (!isObject(cause)) return undefined;
  return isString(cause.reason) ? cause.reason : undefined;
}

function parseError(cause: unknown): ToolError {
  if (cause instanceof ToolError) return cause;
  const mark = yamlMark(cause);
  const detail = yamlReason(cause);
  if (mark) {
    return new ToolError(s.invalidAt(mark.line + 1, mark.column + 1), { detail, cause });
  }
  return new ToolError(s.invalid, { detail, cause });
}

function sortAst(yaml: typeof JsYaml, documents: YamlDocument[]): void {
  yaml.visit(documents, (node) => {
    if (node.kind === 'mapping') {
      node.items = node.items.toSorted((a, b) =>
        compareKeys(
          a.key.kind === 'scalar' ? a.key.value : '',
          b.key.kind === 'scalar' ? b.key.value : '',
        ),
      );
    }
  });
}

function mightHaveComments(text: string): boolean {
  return /(^|[ \t])#/m.test(text);
}

export async function convert(input: string, options: Options): Promise<ConversionResult> {
  const yaml = await loadYaml();
  let loaded: unknown[];
  try {
    // YAML 1.2 dropped << merge keys, but CI files and Compose files depend on them.
    loaded = yaml.loadAll(input, {
      maxDepth: MAX_PARSE_DEPTH,
      schema: yaml.CORE_SCHEMA.withTags(yaml.mergeTag),
    });
  } catch (error) {
    throw parseError(error);
  }
  const documents: JsonValue[] = [];
  for (const document of loaded) {
    if (!isJsonValue(document)) throw new ToolError(s.invalid);
    documents.push(document);
  }
  if (documents.every((document) => document === null)) {
    throw new ToolError(s.noDocuments);
  }
  const size = measure(documents);
  const indent = options.indent === '4' ? 4 : 2;
  const warnings: string[] = [];

  let output: string;
  if (options.to === 'json') {
    const value = documents.length === 1 ? documents[0] : documents;
    if (documents.length > 1) warnings.push(s.multipleToArray(documents.length));
    output = `${JSON.stringify(options.sortKeys ? sortedCopy(value) : value, null, indent)}\n`;
    if (size.nonFinite + size.unsafe > 0) {
      warnings.push(s.lossyNumbers(size.nonFinite + size.unsafe));
    }
  } else if (options.yamlStyle === 'keep') {
    let ast: YamlDocument[];
    try {
      ast = yaml.eventsToAst(yaml.parseEvents(input, { maxDepth: MAX_PARSE_DEPTH }), {
        source: input,
        schema: yaml.CORE_SCHEMA,
      });
    } catch (error) {
      throw parseError(error);
    }
    if (options.sortKeys) sortAst(yaml, ast);
    output = yaml.present(ast, { schema: yaml.CORE_SCHEMA, indent, lineWidth: -1 });
  } else {
    output = documents
      .map((document) => {
        const dumpOptions: JsYaml.DumpOptions = { indent, lineWidth: -1, noRefs: true };
        if (options.sortKeys) {
          dumpOptions.transform = (ast: YamlDocument[]) => sortAst(yaml, ast);
        }
        return yaml.dump(document, dumpOptions);
      })
      .join('---\n');
    if (size.unsafe > 0) warnings.push(s.roundedIntegers(size.unsafe));
  }

  if (mightHaveComments(input)) warnings.push(s.commentsDropped);
  return {
    output,
    summary: s.converted(documents.length, options.to === 'json' ? s.json : s.yaml),
    warnings,
  };
}
