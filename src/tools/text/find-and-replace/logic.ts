import { ToolError } from '@/lib/errors';
import type { Options } from './options';
import { s } from './strings';
import { isNumber, isString } from '@/lib/guards';

export interface ReplaceResult { output: string; count: number }

/** Large enough for any real edit, small enough that a runaway replacement cannot exhaust memory. */
export const MAX_OUTPUT_LENGTH = 64 * 1024 * 1024;

const WORD = /[\p{L}\p{N}\p{M}_]/u;

function isGroups(value: unknown): value is Record<string, string | undefined> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every((item) => item === undefined || isString(item))
  );
}

function escapeRegex(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/**
 * Builds the search. Always global, Unicode-aware and multi-line, so ^ and $ match at the start
 * and end of each line. Throws a ToolError with the engine's reason for an invalid pattern.
 */
export function compileFind(options: Options): RegExp {
  const source = options.regex ? options.find : escapeRegex(options.find);
  const flags = options.matchCase ? 'gmu' : 'gimu';
  try {
    return new RegExp(source, flags);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ToolError(s.invalidPattern, {
      // Engines prefix the message with the whole pattern; keep just the reason.
      detail: message.replace(/^Invalid regular expression: \/[\s\S]*\/[a-z]*: /, ''),
      cause: error,
    });
  }
}

/** The character (code point) ending at `index`, or before it. */
function charBefore(text: string, index: number): string {
  if (index <= 0) return '';
  const low = text.charCodeAt(index - 1);
  if (low >= 0xdc00 && low <= 0xdfff && index >= 2) return text.slice(index - 2, index);
  return text.charAt(index - 1);
}

function charAfter(text: string, index: number): string {
  const point = text.codePointAt(index);
  return point === undefined ? '' : String.fromCodePoint(point);
}

/**
 * Expands $$, $&, $`, $', $1 to $99 and $<name> the way String.prototype.replace does, so the
 * replacement behaves exactly as JavaScript documents it.
 */
export function expandReplacement(
  template: string,
  match: string,
  captures: readonly (string | undefined)[],
  offset: number,
  subject: string,
  groups: Record<string, string | undefined> | undefined,
): string {
  let out = '';
  for (let index = 0; index < template.length; index += 1) {
    const char = template[index];
    if (char !== '$' || index === template.length - 1) {
      out += char;
      continue;
    }
    const next = template[index + 1] ?? '';
    if (next === '$') {
      out += '$';
      index += 1;
    } else if (next === '&') {
      out += match;
      index += 1;
    } else if (next === '`') {
      out += subject.slice(0, offset);
      index += 1;
    } else if (next === "'") {
      out += subject.slice(offset + match.length);
      index += 1;
    } else if (next >= '0' && next <= '9') {
      const two = template.slice(index + 1, index + 3);
      const twoNumber = /^\d\d$/.test(two) ? Number(two) : 0;
      const oneNumber = Number(next);
      if (twoNumber >= 1 && twoNumber <= captures.length) {
        out += captures[twoNumber - 1] ?? '';
        index += 2;
      } else if (oneNumber >= 1 && oneNumber <= captures.length) {
        out += captures[oneNumber - 1] ?? '';
        index += 1;
      } else {
        out += '$';
      }
    } else if (next === '<' && groups !== undefined) {
      const close = template.indexOf('>', index + 2);
      if (close === -1) {
        out += '$';
      } else {
        const name = template.slice(index + 2, close);
        out += Object.hasOwn(groups, name) ? (groups[name] ?? '') : '';
        index = close;
      }
    } else {
      out += '$';
    }
  }
  return out;
}

/** Replaces every match. Runs in a worker in the page, because a pattern may be slow. */
export function findAndReplace(text: string, options: Options): ReplaceResult {
  if (options.find === '') return { output: text, count: 0 };
  const regex = compileFind(options);
  let count = 0;
  let length = text.length;

  const output = text.replace(regex, (...args: unknown[]) => {
    const last = args.at(-1);
    const groups = isGroups(last) ? last : undefined;
    const hasGroups = groups !== undefined;
    const tail = hasGroups ? 3 : 2;
    const match = isString(args[0]) ? args[0] : '';
    const offsetValue = args[args.length - tail];
    const offset = isNumber(offsetValue) ? offsetValue : 0;
    const captures = args
      .slice(1, args.length - tail)
      .map((item) => (isString(item) ? item : undefined));

    // A match may not continue a word on either side: "cat" is not found in "concat" or "cats".
    if (
      options.wholeWord &&
      ((WORD.test(charAfter(match, 0)) && WORD.test(charBefore(text, offset))) ||
        (WORD.test(charBefore(match, match.length)) &&
          WORD.test(charAfter(text, offset + match.length))))
    ) {
      return match;
    }

    const replacement = options.regex
      ? expandReplacement(options.replace, match, captures, offset, text, groups)
      : options.replace;
    count += 1;
    length += replacement.length - match.length;
    if (length > MAX_OUTPUT_LENGTH) throw new ToolError(s.tooLong);
    return replacement;
  });

  return { output, count };
}
