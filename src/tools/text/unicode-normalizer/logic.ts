import { formatNumber } from '@/lib/format';
import type { Readout, ReadoutSection } from '@/lib/readout';
import type { Options } from './options';
import { s } from './strings';
import { isFunction } from '@/lib/guards';

export type Form = Options['form'];

export interface Change {
  /** The character as written, with any marks that belong to it. */
  from: string;
  to: string;
  count: number;
}

export interface Normalized {
  output: string;
  /** Characters (as a reader sees them) that are written differently after normalizing. */
  changed: number;
  /** Each different change, most frequent first, then in order of first appearance. */
  changes: Change[];
  codePointsBefore: number;
  codePointsAfter: number;
}

/** The table stops here; a text can hold thousands of different changes. */
export const MAX_ROWS = 300;

// Without Intl.Segmenter, a base character with the marks that follow it, and Hangul jamo runs.
const CLUSTER =
  /[\u1100-\u115F\uA960-\uA97C][\u1160-\u11FF\uD7B0-\uD7FF]*|[\uAC00-\uD7A3][\u11A8-\u11FF]*|[\s\S]\p{M}*/gu;

function clusters(text: string): string[] {
  if (typeof Intl !== 'undefined' && isFunction(Intl.Segmenter)) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (part) => part.segment);
  }
  return text.match(CLUSTER) ?? [];
}

const codePointCount = (text: string) => {
  let count = 0;
  for (const _ of text) count += 1;
  return count;
};

export function normalize(text: string, form: Form): Normalized {
  const output = text.normalize(form);
  const byOriginal = new Map<string, Change>();
  let changed = 0;
  if (output !== text) {
    for (const cluster of clusters(text)) {
      const to = cluster.normalize(form);
      if (to === cluster) continue;
      changed += 1;
      const known = byOriginal.get(cluster);
      if (known) known.count += 1;
      else byOriginal.set(cluster, { from: cluster, to, count: 1 });
    }
  }
  // A stable sort keeps first appearance as the order among equal counts.
  const changes = [...byOriginal.values()].toSorted((a, b) => b.count - a.count);
  return {
    output,
    changed,
    changes,
    codePointsBefore: codePointCount(text),
    codePointsAfter: codePointCount(output),
  };
}

/** U+0065 U+0301 */
export function codePoints(text: string): string {
  return Array.from(text, (char) => code(char.codePointAt(0) ?? 0)).join(' ');
}

function code(point: number): string {
  return `U+${point.toString(16).toUpperCase().padStart(4, '0')}`;
}

/** A mark with nothing to sit on is shown on a dotted circle, the convention in Unicode charts. */
export function visible(text: string): string {
  return /^\p{M}/u.test(text) ? `\u25CC${text}` : text;
}

export function inspectNormalization(text: string, options: Options): Readout {
  const form = options.form;
  const result = normalize(text, form);
  const sections: ReadoutSection[] = [];
  if (result.changed === 0) {
    return {
      summary: { tone: 'ok', text: s.alreadyNormal(form) },
      sections: [{ kind: 'code', title: s.normalized(form), text: result.output, wrap: true }],
    };
  }
  sections.push({
    kind: 'stats',
    stats: [
      { label: s.changedStat, value: formatNumber(result.changed, 0) },
      { label: s.distinctStat, value: formatNumber(result.changes.length, 0) },
      {
        label: s.codePointsStat,
        value: formatNumber(result.codePointsAfter, 0),
        hint: s.codePointsHint(
          formatNumber(result.codePointsBefore, 0),
          formatNumber(result.codePointsAfter, 0),
        ),
      },
    ],
  });
  sections.push({ kind: 'code', title: s.normalized(form), text: result.output, wrap: true });
  const shown = result.changes.slice(0, MAX_ROWS);
  sections.push({
    kind: 'table',
    title: s.changes,
    columns: [s.original, s.originalCodes, s.becomes, s.becomesCodes, s.times],
    rows: shown.map((change) => [
      visible(change.from),
      codePoints(change.from),
      change.to ? visible(change.to) : s.removed,
      codePoints(change.to),
      formatNumber(change.count, 0),
    ]),
    numeric: [4],
  });
  if (result.changes.length > shown.length) {
    sections.push({
      kind: 'note',
      tone: 'info',
      text: s.moreChanges(shown.length, result.changes.length),
    });
  }
  return { summary: { tone: 'info', text: s.changedSummary(result.changed, form) }, sections };
}
