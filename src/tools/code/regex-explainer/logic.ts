import { compilePattern } from '@/engines/regex-run';
import { ToolError } from '@/lib/errors';
import type { Readout } from '@/lib/readout';
import {
  diagramSize,
  layoutDiagram,
  type BoxTone,
  type Diagram,
  type DiagramNode,
} from './railroad';
import { s } from './strings';
import { isNumber, isObject, isString } from '@/lib/guards';

/** One explained part of the pattern: the text it was written as, what it means, its parts. */
export interface Token { source: string; text: string; children: Token[] }

export interface Explanation {
  source: string;
  flags: string;
  tokens: Token[];
  parts: number;
  groups: number;
  diagram: Diagram | null;
  /** Why the diagram was left out, when it was. */
  diagramNote: string | null;
}

/** The diagram is drawn up to this many nodes, so a huge pattern cannot freeze the page. */
export const DIAGRAM_MAX_NODES = 300;
/** …and up to this depth of nesting. */
export const DIAGRAM_MAX_DEPTH = 24;
/** Text in a diagram box is cut to this many characters. */
const BOX_MAX_CHARS = 28;

const FLAG_ORDER = 'dgimsuvy';
const SYNTAX_CHARS = '^$\\.*+?()[]{}|/-';

export interface ReadInput { source: string; flags: string }

/**
 * Reads what the person typed: a bare pattern, or a literal such as /a+b/gi whose flags are then
 * added to the ones in the flags box. Known flags come back in a fixed order, each once; anything
 * else is kept so that the browser's own check reports it.
 */
export function readInput(pattern: string, flags: string): ReadInput {
  let source = pattern;
  let all = flags.replaceAll(/\s+/g, '');
  const literal = /^\/([\s\S]+)\/([dgimsuvy]*)$/.exec(pattern.trim());
  if (literal?.[1] !== undefined) {
    source = literal[1];
    all += literal[2] ?? '';
  }
  const known = Array.from(FLAG_ORDER).filter((flag) => all.includes(flag)).join('');
  const unknown = [...new Set(all)].filter((flag) => !FLAG_ORDER.includes(flag)).join('');
  return { source, flags: known + unknown };
}

// The parser's tree, typed loosely: the library's own types miss some node kinds.
interface Loc { start: { offset: number }; end: { offset: number } }
interface RawNode {
  type: string;
  loc?: Loc;
  value?: string | number | null;
  kind?: string;
  symbol?: string;
  codePoint?: number | null;
  escaped?: boolean;
  name?: string;
  number?: number;
  reference?: string | number;
  expressions?: RawNode[];
  expression?: RawNode | RawNode[] | null;
  left?: RawNode | null;
  right?: RawNode | null;
  assertion?: RawNode | null;
  quantifier?: RawNode;
  capturing?: boolean;
  negative?: boolean;
  binary?: boolean;
  greedy?: boolean;
  canonicalName?: string;
  canonicalValue?: string;
  from?: RawNode;
  to?: RawNode;
  body?: RawNode;
}
type CharNode = RawNode & {
  type: 'Char';
  value: string;
  kind: string;
  symbol?: string;
  codePoint?: number | null;
  escaped?: boolean;
};

interface Context {
  source: string;
  /** Offset in `source` for each offset in the text the parser read. */
  map: number[];
  ignoreCase: boolean;
  multiline: boolean;
  dotAll: boolean;
}


function isRawNode(value: unknown): value is RawNode {
  return isObject(value) && 'type' in value && isString(value.type);
}

function rawNodeOf(value: RawNode | null | undefined): RawNode | null {
  return value ?? null;
}

function rawNodesOf(value: readonly RawNode[] | undefined): RawNode[] {
  return value ? value.filter(isRawNode) : [];
}

function isCharNode(value: RawNode): value is CharNode {
  return (
    value.type === 'Char' &&
    isString(value.value) &&
    isString(value.kind)
  );
}

function charNodeOf(value: RawNode | null | undefined): CharNode | null {
  if (!value) return null;
  return isCharNode(value) ? value : null;
}

function hex(code: number): string {
  return code.toString(16).toUpperCase().padStart(4, '0');
}

/** Letters, digits, punctuation and symbols: characters that show when printed. */
function printable(char: string): boolean {
  return /^[\p{L}\p{N}\p{P}\p{S}\p{M}]$/u.test(char);
}

function hasCase(text: string): boolean {
  return text.toLowerCase() !== text.toUpperCase();
}

function isSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdfff;
}

/** True when every surrogate in the text is half of a complete pair. */
function wellFormed(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return false;
    }
  }
  return true;
}

/**
 * The parser wants a /literal/, where an unescaped slash outside brackets ends the pattern, but
 * RegExp() accepts one. Escape those slashes, remembering where each character came from.
 * With the u or v flag, a character outside the Basic Multilingual Plane is one character, but the
 * parser reads a typed one as two halves: hand it over as a \u{…} escape instead.
 */
function prepare(source: string, unicode: boolean) {
  let text = '';
  const map: number[] = [];
  let inClass = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index] ?? '';
    if (char === '\\') {
      text += char + (source[index + 1] ?? '');
      map.push(index, index + 1);
      index += 1;
      continue;
    }
    const code = source.codePointAt(index) ?? 0;
    if (unicode && code > 0xffff) {
      const escape = `\\u{${code.toString(16)}}`;
      text += escape;
      for (let at = 0; at < escape.length; at += 1) map.push(index);
      index += 1;
      continue;
    }
    if (char === '[') inClass = true;
    else if (char === ']') inClass = false;
    if (char === '/' && !inClass) {
      text += '\\/';
      map.push(index, index);
      continue;
    }
    text += char;
    map.push(index);
  }
  map.push(source.length);
  return { text, map };
}

/** Whether a v-flag pattern uses set notation that only the v flag has. */
export function usesSetNotation(source: string): boolean {
  let depth = 0;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '\\') {
      if (depth > 0 && source[index + 1] === 'q') return true;
      index += 1;
    } else if (char === '[') {
      if (depth > 0) return true;
      depth += 1;
    } else if (char === ']') {
      depth = Math.max(0, depth - 1);
    } else if (depth > 0 && (char === '&' || char === '-') && source[index + 1] === char) {
      return true;
    }
  }
  return false;
}

function sourceOf(node: RawNode | null | undefined, ctx: Context): string {
  if (!node?.loc) return '';
  const start = ctx.map[node.loc.start.offset - 1] ?? 0;
  const end = ctx.map[node.loc.end.offset - 1] ?? ctx.source.length;
  return ctx.source.slice(start, end);
}

/** A character that `prepare` handed over as an escape was typed as itself: read it so. */
function restoreTyped(root: RawNode | null, ctx: Context): void {
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const next = stack.pop();
    if (!isObject(next)) continue;
    const raw = isRawNode(next) ? next : null;
    if (raw?.type === 'Char' && raw.kind === 'unicode' && !sourceOf(raw, ctx).startsWith('\\')) {
      raw.kind = 'simple';
      raw.value = raw.symbol;
    }
    for (const [key, value] of Object.entries(next)) {
      if (key !== 'loc' && isObject(value)) stack.push(value);
    }
  }
}

const OCTAL = /^(?:[0-3][0-7]{0,2}|[4-7][0-7]?)/;

/** The character a Char node stands for, or null for a class such as \d. */
function codeOf(node: CharNode): number | null {
  if (node.kind === 'control') return node.value.slice(2).toUpperCase().charCodeAt(0) % 32;
  if (node.kind === 'decimal' || node.kind === 'oct') {
    const digits = node.value.slice(1);
    if (/^[89]/.test(digits)) return digits.charCodeAt(0);
    return parseInt(OCTAL.exec(digits)?.[0] ?? '0', 8);
  }
  if (node.kind === 'meta') return null;
  return isNumber(node.codePoint) ? node.codePoint : null;
}

interface Groups { count: number; names: Map<string, number> }

function groupsOf(root: RawNode | null): Groups {
  const names = new Map<string, number>();
  let count = 0;
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const next = stack.pop();
    if (!isObject(next)) continue;
    const raw = isRawNode(next) ? next : null;
    if (raw?.type === 'Group' && raw.capturing === true) {
      const number = Number(raw.number);
      count = Math.max(count, number);
      if (isString(raw.name) && (names.get(raw.name) ?? Infinity) > number) {
        names.set(raw.name, number);
      }
    }
    for (const [key, value] of Object.entries(next)) {
      if (key !== 'loc' && isObject(value)) stack.push(value);
    }
  }
  return { count, names };
}

function span(
  first: RawNode | null | undefined,
  last: RawNode | null | undefined,
): Loc | undefined {
  const startNode = rawNodeOf(first);
  const endNode = rawNodeOf(last);
  return startNode?.loc && endNode?.loc
    ? { start: startNode.loc.start, end: endNode.loc.end }
    : undefined;
}

function isChar(node: RawNode | null | undefined, symbol: string): node is CharNode {
  const char = charNodeOf(node);
  return char?.type === 'Char' && char.symbol === symbol;
}

/**
 * The parser decides whether \1 or \k<name> is a reference while it reads, so one written before
 * its group comes out as a character or as text, and a quantifier after such text holds the whole
 * list of characters. The browser looks at the whole pattern: do the same.
 */
function resolveSequence(nodes: readonly RawNode[], groups: Groups): RawNode[] {
  const out: RawNode[] = [];
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (Array.isArray(node)) {
      out.push(...resolveSequence(node, groups));
      continue;
    }
    const raw = rawNodeOf(node);
    if (!raw) continue;
    if (
      groups.names.size > 0 &&
      raw.type === 'Char' &&
      raw.value === 'k' &&
      raw.escaped === true &&
      isChar(nodes[index + 1], '<')
    ) {
      let end = index + 2;
      while (end < nodes.length && !isChar(nodes[end], '>')) end += 1;
      const name = nodes
        .slice(index + 2, end)
        .map((c) => charNodeOf(c)?.symbol ?? '')
        .join('');
      const number = groups.names.get(name);
      if (end < nodes.length && number !== undefined) {
        out.push({
          type: 'Backreference',
          kind: 'name',
          number,
          reference: name,
          loc: span(raw, nodes[end]),
        });
        index = end;
        continue;
      }
    }
    const fixed = resolveNode(raw, groups);
    if (fixed.type === 'Alternative' && raw.type !== 'Alternative') {
      out.push(...rawNodesOf(fixed.expressions));
    } else {
      out.push(fixed);
    }
  }
  return out;
}

function resolveNode(node: RawNode, groups: Groups): RawNode {
  const child = (value: RawNode | RawNode[] | null | undefined): RawNode | null => {
    if (!value || Array.isArray(value)) return null;
    return resolveNode(value, groups);
  };
  if (Array.isArray(node)) {
    const items = resolveSequence(node, groups);
    const only = items.length === 1 ? items[0] : undefined;
    return only ?? { type: 'Alternative', expressions: items, loc: span(items[0], items.at(-1)) };
  }
  switch (node.type) {
    case 'Char': {
      const reference = node.kind === 'decimal' ? Number(String(node.value).slice(1)) : 0;
      if (reference > 0 && reference <= groups.count) {
        return {
          type: 'Backreference',
          kind: 'number',
          number: reference,
          reference,
          loc: node.loc,
        };
      }
      return node;
    }
    case 'Alternative':
      return { ...node, expressions: resolveSequence(node.expressions ?? [], groups) };
    case 'Group':
      return { ...node, expression: child(node.expression) };
    case 'Disjunction':
      return { ...node, left: child(node.left), right: child(node.right) };
    case 'Assertion':
      return node.assertion ? { ...node, assertion: child(node.assertion) } : node;
    case 'Repetition': {
      if (!Array.isArray(node.expression)) return { ...node, expression: child(node.expression) };
      // Only the last item of the list is repeated.
      const items = resolveSequence(node.expression, groups);
      const last = items.pop();
      const repeated = { ...node, expression: last, loc: span(last, node.quantifier) };
      if (items.length === 0) return repeated;
      return { type: 'Alternative', expressions: [...items, repeated], loc: node.loc };
    }
    default:
      return node;
  }
}

/** How a literal character is shown inside quotes, or null when it has no visible form. */
function visible(code: number): string | null {
  if (isSurrogate(code)) return null;
  const char = String.fromCodePoint(code);
  return printable(char) ? char : null;
}

const META = new Map<string, (ctx: Context) => string>([
  ['.', (ctx) => (ctx.dotAll ? s.anyCharDotAll : s.anyChar)],
  ['\\d', () => s.digit],
  ['\\D', () => s.notDigit],
  ['\\w', () => s.word],
  ['\\W', () => s.notWord],
  ['\\s', () => s.space],
  ['\\S', () => s.notSpace],
  ['\\n', () => s.newline],
  ['\\r', () => s.carriageReturn],
  ['\\t', () => s.tab],
  ['\\v', () => s.verticalTab],
  ['\\f', () => s.formFeed],
  ['\\b', () => s.backspace],
]);

function explainChar(node: CharNode, ctx: Context): Token {
  const source = sourceOf(node, ctx);
  const token = (text: string, children: Token[] = []): Token => ({ source, text, children });
  switch (node.kind) {
    case 'simple': {
      const code = node.codePoint ?? node.symbol?.codePointAt(0) ?? 0;
      const char = node.symbol ?? String.fromCodePoint(code);
      if (source.startsWith('\\')) {
        return token(SYNTAX_CHARS.includes(char) ? s.escapedChar(char) : s.identityEscape(char));
      }
      if (isSurrogate(code)) return token(s.surrogateHalf(hex(code)));
      if (char === ' ') return token(s.spaceChar);
      if (!printable(char)) return token(s.invisibleChar(hex(code)));
      return token(s.literalChar(char, ctx.ignoreCase && hasCase(char)));
    }
    case 'meta': {
      const describe = META.get(node.value);
      return token(describe ? describe(ctx) : s.unknownPart(node.value));
    }
    case 'control':
      return token(s.controlEscape(node.value.slice(2).toUpperCase(), hex(codeOf(node) ?? 0)));
    case 'hex':
    case 'unicode': {
      const code = codeOf(node) ?? 0;
      const char = visible(code);
      return token(
        char ? s.codePointEscape(char, hex(code)) : s.invisibleCodePointEscape(hex(code)),
      );
    }
    case 'decimal':
    case 'oct': {
      const digits = node.value.slice(1);
      if (digits === '0') return token(s.nullChar);
      const digit = /^[89]/.test(digits);
      const first = digit ? digits.slice(0, 1) : (OCTAL.exec(digits)?.[0] ?? digits);
      const rest = digits.slice(first.length);
      return token(
        digit ? s.digitEscape(first) : s.octalEscape(hex(parseInt(first, 8))),
        rest ? [{ source: rest, text: s.literalText(rest, false), children: [] }] : [],
      );
    }
    default:
      return token(s.unknownPart(node.kind));
  }
}

/** A run of plain characters written one after another, explained as one piece of text. */
function literalRun(nodes: CharNode[], ctx: Context): Token[] {
  const text = nodes.map((node) => node.symbol ?? '').join('');
  if (nodes.length === 1 || !wellFormed(text)) return nodes.map((node) => explainChar(node, ctx));
  const source = nodes.map((node) => sourceOf(node, ctx)).join('');
  const ignoreCase = ctx.ignoreCase && hasCase(text);
  const single = Array.from(text).length === 1;
  return [
    {
      source,
      text: single ? s.literalChar(text, ignoreCase) : s.literalText(text, ignoreCase),
      children: [],
    },
  ];
}

/** Whether a Char can join a run of literal text. */
function joinsRun(node: RawNode): node is CharNode {
  if (!isCharNode(node)) return false;
  if (node.kind !== 'simple' || node.symbol === undefined) return false;
  return isSurrogate(node.symbol.charCodeAt(0)) || printable(node.symbol);
}

function explainSequence(nodes: RawNode[], ctx: Context): Token[] {
  const out: Token[] = [];
  let run: CharNode[] = [];
  const flush = () => {
    if (run.length > 0) out.push(...literalRun(run, ctx));
    run = [];
  };
  for (const node of nodes) {
    if (joinsRun(node)) {
      run.push(node);
      continue;
    }
    flush();
    out.push(...explainNode(node, ctx));
  }
  flush();
  return out;
}

/** The alternatives of a|b|c, which the parser nests to the left. */
function branchesOf(node: RawNode): (RawNode | null)[] {
  const left = rawNodeOf(node.left);
  const right = rawNodeOf(node.right);
  const head = left && left.type === 'Disjunction' ? branchesOf(left) : [left];
  return [...head, right];
}

function explainClassItem(node: RawNode, ctx: Context): Token[] {
  if (node.type !== 'ClassRange') return explainNode(node, ctx);
  const from = charNodeOf(node.from);
  const to = charNodeOf(node.to);
  if (!from || !to) return [];
  const fromCode = codeOf(from);
  const toCode = codeOf(to);
  if (fromCode === null || toCode === null) {
    // Without the u flag, [\d-z] is \d, a hyphen and z, not a range.
    return [
      explainChar(from, ctx),
      { source: '-', text: s.literalChar('-', false), children: [] },
      explainChar(to, ctx),
    ];
  }
  const fromChar = visible(fromCode);
  const toChar = visible(toCode);
  return [
    {
      source: sourceOf(node, ctx),
      text:
        fromChar && toChar ? s.range(fromChar, toChar) : s.rangeCodes(hex(fromCode), hex(toCode)),
      children: [],
    },
  ];
}

function humanize(name: string): string {
  return name.replaceAll('_', ' ');
}

function explainProperty(node: RawNode): string {
  const negative = node.negative === true;
  const rawName = node.canonicalName ?? node.name ?? '';
  const name = isString(rawName) ? rawName : '';
  const rawValue = node.canonicalValue ?? node.value ?? '';
  const value = isString(rawValue) ? rawValue : '';
  if (node.binary === true) return s.propertyBinary(name, negative);
  if (name === 'General_Category') return s.propertyCategory(humanize(value), negative);
  if (name === 'Script') return s.propertyScript(humanize(value), negative);
  if (name === 'Script_Extensions') return s.propertyScriptExtensions(humanize(value), negative);
  return s.propertyValue(name, value, negative);
}

function quantifierOf(q: RawNode | undefined) {
  if (!q) return { text: '', min: 0, max: null, greedy: true };
  const greedy = q.greedy !== false;
  const kind = q.kind ?? '';
  switch (kind) {
    case '*':
      return { text: s.zeroOrMore(greedy), min: 0, max: null, greedy };
    case '+':
      return { text: s.oneOrMore(greedy), min: 1, max: null, greedy };
    case '?':
      return { text: s.optional(greedy), min: 0, max: 1, greedy };
    default: {
      const min = isNumber(q.from) ? q.from : 0;
      const max = isNumber(q.to) ? q.to : null;
      if (max === min) return { text: s.exactly(min), min, max, greedy };
      if (max === null) return { text: s.atLeast(min, greedy), min, max, greedy };
      return { text: s.between(min, max, greedy), min, max, greedy };
    }
  }
}

const LOOKAROUND = {
  Lookahead: [s.lookahead, s.negativeLookahead, s.frameLookahead, s.frameNegativeLookahead],
  Lookbehind: [s.lookbehind, s.negativeLookbehind, s.frameLookbehind, s.frameNegativeLookbehind],
} as const;

function explainNode(node: RawNode, ctx: Context): Token[] {
  const source = sourceOf(node, ctx);
  const one = (text: string, children: Token[] = []): Token[] => [{ source, text, children }];
  switch (node.type) {
    case 'Alternative':
      return explainSequence(rawNodesOf(node.expressions), ctx);
    case 'Char':
      return isCharNode(node) ? [explainChar(node, ctx)] : one(s.unknownPart(node.type));
    case 'CharacterClass': {
      const items = rawNodesOf(node.expressions);
      const negative = node.negative === true;
      if (items.length === 0) return one(negative ? s.anyIncludingBreaks : s.emptySet);
      const children = items.flatMap((item) => explainClassItem(item, ctx));
      return one(negative ? s.negatedSet(children.length) : s.set(children.length), children);
    }
    case 'ClassRange':
      return explainClassItem(node, ctx);
    case 'UnicodeProperty':
      return one(explainProperty(node));
    case 'Disjunction': {
      const branches = branchesOf(node);
      return one(
        s.choice(branches.length),
        branches.map((branch, index) =>
          branch === null
            ? { source: '', text: s.emptyAlternative(index + 1), children: [] }
            : {
                source: sourceOf(branch, ctx),
                text: s.alternative(index + 1),
                children: explainNode(branch, ctx),
              },
        ),
      );
    }
    case 'Group': {
      const inner = Array.isArray(node.expression) ? null : rawNodeOf(node.expression);
      const children = inner
        ? explainNode(inner, ctx)
        : [{ source: '', text: s.emptyGroupContent, children: [] }];
      if (node.capturing !== true) return one(s.nonCapturingGroup, children);
      const number = Number(node.number);
      return one(
        isString(node.name) ? s.namedGroup(number, node.name) : s.group(number),
        children,
      );
    }
    case 'Backreference':
      return one(
        node.kind === 'name'
          ? s.namedBackreference(String(node.reference))
          : s.backreference(Number(node.number)),
      );
    case 'Repetition': {
      const inner = Array.isArray(node.expression) ? null : rawNodeOf(node.expression);
      return one(
        quantifierOf(node.quantifier).text,
        inner ? explainNode(inner, ctx) : [],
      );
    }
    case 'Assertion': {
      const kind = node.kind ?? '';
      switch (kind) {
        case '^':
          return one(ctx.multiline ? s.lineStart : s.textStart);
        case '$':
          return one(ctx.multiline ? s.lineEnd : s.textEnd);
        case '\\b':
          return one(s.wordBoundary);
        case '\\B':
          return one(s.notWordBoundary);
        case 'Lookahead':
        case 'Lookbehind': {
          const inner = rawNodeOf(node.assertion);
          const children = inner
            ? explainNode(inner, ctx)
            : [{ source: '', text: s.emptyLookaround, children: [] }];
          const words = LOOKAROUND[kind];
          return one(node.negative === true ? words[1] : words[0], children);
        }
        default:
          return one(s.unknownPart(String(node.kind)));
      }
    }
    default:
      return one(s.unknownPart(node.type));
  }
}

function cut(label: string): string {
  const chars = Array.from(label);
  return chars.length > BOX_MAX_CHARS ? `${chars.slice(0, BOX_MAX_CHARS - 1).join('')}…` : label;
}

/** A literal character as a diagram shows it: itself, or its code when it has no visible form. */
function boxText(code: number): string {
  return visible(code) ?? `U+${hex(code)}`;
}

function box(label: string, tone: BoxTone): DiagramNode {
  return { kind: 'box', label: cut(label), tone };
}

function diagramSequence(nodes: RawNode[], ctx: Context): DiagramNode {
  const items: DiagramNode[] = [];
  let run: CharNode[] = [];
  const flush = () => {
    if (run.length === 0) return;
    const text = run.map((node) => node.symbol ?? '').join('');
    const shown = wellFormed(text) ? text : run.map((node) => boxText(codeOf(node) ?? 0)).join('');
    items.push(box(shown, 'literal'));
    run = [];
  };
  for (const node of nodes) {
    if (joinsRun(node)) {
      run.push(node);
      continue;
    }
    flush();
    items.push(diagramOf(node, ctx));
  }
  flush();
  return items.length === 1 && items[0] ? items[0] : { kind: 'seq', items };
}

function diagramOf(node: RawNode, ctx: Context): DiagramNode {
  switch (node.type) {
    case 'Alternative':
      return diagramSequence(rawNodesOf(node.expressions), ctx);
    case 'Char': {
      const char = charNodeOf(node);
      if (!char) return box(sourceOf(node, ctx), 'literal');
      if (char.kind === 'meta') {
        return box(char.value === '.' ? s.boxAnyChar : sourceOf(char, ctx), 'set');
      }
      if (char.kind === 'simple') return box(boxText(codeOf(char) ?? 0), 'literal');
      return box(sourceOf(char, ctx), 'literal');
    }
    case 'CharacterClass':
    case 'ClassRange':
    case 'UnicodeProperty':
      return box(sourceOf(node, ctx), 'set');
    case 'Disjunction':
      return {
        kind: 'choice',
        branches: branchesOf(node).map((branch): DiagramNode =>
          branch ? diagramOf(branch, ctx) : { kind: 'seq', items: [] },
        ),
      };
    case 'Group': {
      const inner = Array.isArray(node.expression) ? null : rawNodeOf(node.expression);
      const item = inner ? diagramOf(inner, ctx) : box(s.boxNothing, 'assert');
      if (node.capturing !== true) return item;
      const number = Number(node.number);
      return {
        kind: 'frame',
        item,
        label:
          isString(node.name)
            ? s.frameNamedGroup(number, node.name)
            : s.frameGroup(number),
        tone: 'group',
      };
    }
    case 'Backreference':
      return box(s.boxBackreference(String(node.reference)), 'ref');
    case 'Repetition': {
      const { min, max, greedy } = quantifierOf(node.quantifier);
      const inner = Array.isArray(node.expression) ? null : rawNodeOf(node.expression);
      const item: DiagramNode = inner ? diagramOf(inner, ctx) : { kind: 'seq', items: [] };
      if (min === 1 && max === 1) return item;
      const plainOptional = min === 0 && max === 1 && greedy;
      return {
        kind: 'repeat',
        item,
        min,
        max,
        label: plainOptional ? '' : s.loopTimes(min, max, greedy),
      };
    }
    case 'Assertion': {
      const kind = node.kind ?? '';
      switch (kind) {
        case '^':
          return box(ctx.multiline ? s.boxLineStart : s.boxStart, 'assert');
        case '$':
          return box(ctx.multiline ? s.boxLineEnd : s.boxEnd, 'assert');
        case '\\b':
          return box(s.boxWordBoundary, 'assert');
        case '\\B':
          return box(s.boxNotWordBoundary, 'assert');
        case 'Lookahead':
        case 'Lookbehind': {
          const inner = rawNodeOf(node.assertion);
          const words = LOOKAROUND[kind];
          return {
            kind: 'frame',
            item: inner ? diagramOf(inner, ctx) : box(s.boxNothing, 'assert'),
            label: node.negative === true ? words[3] : words[2],
            tone: 'look',
          };
        }
        default:
          return box(sourceOf(node, ctx), 'assert');
      }
    }
    default:
      return box(sourceOf(node, ctx) || node.type, 'assert');
  }
}

function countTokens(tokens: Token[]): number {
  let total = 0;
  const stack = [...tokens];
  while (stack.length > 0) {
    const token = stack.pop();
    if (!token) break;
    total += 1;
    stack.push(...token.children);
  }
  return total;
}

function hasGroupNamed(root: RawNode | null, name: string): boolean {
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const next = stack.pop();
    if (!isObject(next)) continue;
    const raw = isRawNode(next) ? next : null;
    if (raw?.type === 'Group' && raw.name === name) return true;
    for (const [key, value] of Object.entries(next)) {
      if (key !== 'loc' && isObject(value)) stack.push(value);
    }
  }
  return false;
}

function highestGroup(root: RawNode | null): number {
  let highest = 0;
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const next = stack.pop();
    if (!isObject(next)) continue;
    const raw = isRawNode(next) ? next : null;
    if (raw?.type === 'Group' && raw.capturing === true) {
      highest = Math.max(highest, Number(raw.number));
    }
    for (const [key, value] of Object.entries(next)) {
      if (key !== 'loc' && isObject(value)) stack.push(value);
    }
  }
  return highest;
}

/**
 * Explains a JavaScript regular expression. The browser's own engine checks the syntax first, so
 * what is explained is what this browser accepts; the pattern itself is never run.
 */
export async function explainRegex(source: string, flags: string): Promise<Explanation> {
  compilePattern(source, flags);
  if (flags.includes('v') && usesSetNotation(source)) {
    throw new ToolError(s.setNotation, { detail: s.setNotationDetail });
  }
  const parseFlags = flags.replace('d', '').replace('v', 'u');
  const { text, map } = prepare(source, parseFlags.includes('u'));
  const { default: regexpTree } = await import('regexp-tree');
  let tree: RawNode;
  try {
    const parsedTree: unknown = regexpTree.parse(`/${text}/${parseFlags}`, {
      captureLocations: true,
      allowGroupNameDuplicates: true,
    });
    if (!isRawNode(parsedTree)) throw new Error('regexp-tree returned an unexpected tree');
    tree = parsedTree;
  } catch (error) {
    throw new ToolError(s.cannotExplain, { detail: s.cannotExplainDetail, cause: error });
  }
  const ctx: Context = {
    source,
    map,
    ignoreCase: flags.includes('i'),
    multiline: flags.includes('m'),
    dotAll: flags.includes('s'),
  };
  const parsed = rawNodeOf(tree.body);
  restoreTyped(parsed, ctx);
  const body = parsed ? resolveNode(parsed, groupsOf(parsed)) : null;
  if (hasGroupNamed(body, '__proto__')) {
    // The parser keeps group names in a plain object, where this one name is lost.
    throw new ToolError(s.cannotExplain, { detail: s.cannotExplainDetail });
  }
  const tokens = body ? explainNode(body, ctx) : [];

  const model: DiagramNode = body ? diagramOf(body, ctx) : { kind: 'seq', items: [] };
  const size = diagramSize(model);
  let diagram: Diagram | null = null;
  let diagramNote: string | null = null;
  if (size.nodes > DIAGRAM_MAX_NODES) {
    diagramNote = s.diagramTooLarge(size.nodes, DIAGRAM_MAX_NODES);
  } else if (size.depth > DIAGRAM_MAX_DEPTH) {
    diagramNote = s.diagramTooDeep(size.depth, DIAGRAM_MAX_DEPTH);
  } else {
    diagram = layoutDiagram(model);
  }

  return {
    source,
    flags,
    tokens,
    parts: countTokens(tokens),
    groups: highestGroup(body),
    diagram,
    diagramNote,
  };
}

const FLAG_TEXT = new Map<string, string>([
  ["d", s.flagD],
  ["g", s.flagG],
  ["i", s.flagI],
  ["m", s.flagM],
  ["s", s.flagS],
  ["u", s.flagU],
  ["v", s.flagV],
  ["y", s.flagY],
]);

/** The summary, the figures and the flags, for the shared readout. */
export function explanationReadout(result: Explanation): Readout {
  const flagRows = Array.from(result.flags).map((flag) => ({
    label: flag,
    value: FLAG_TEXT.get(flag) ?? flag,
  }));
  return {
    summary: { tone: 'ok', text: s.summary(result.parts, result.groups) },
    sections: [
      {
        kind: 'stats',
        stats: [
          { label: s.statParts, value: String(result.parts) },
          { label: s.statGroups, value: String(result.groups) },
          { label: s.statFlags, value: result.flags || s.noFlagsValue },
        ],
      },
      flagRows.length > 0
        ? { kind: 'rows', title: s.flagsTitle, rows: flagRows }
        : { kind: 'note', tone: 'neutral', text: s.noFlags },
    ],
  };
}
