import type { Token } from 'marked';
import { jsonToCsv } from '@/engines/csv';
import { ToolError } from '@/lib/errors';
import { formatNumber } from '@/lib/format';
import type { Readout, ReadoutSection, ReadoutStat } from '@/lib/readout';
import type { Options } from './options';
import { s } from './strings';

export type LinkKind = 'inline' | 'reference' | 'autolink' | 'image' | 'reference-image';

export interface FoundLink {
  kind: LinkKind;
  /** Link text as it reads, or an image's alternative text. */
  text: string;
  target: string;
  title: string;
  /** The definition label a reference uses, normalised; empty for other kinds. */
  label: string;
}

export interface Definition { label: string; target: string; title: string; uses: number }

export interface Extraction { links: FoundLink[]; definitions: Definition[] }

/** Most rows a readout table shows; the CSV always holds every row. */
export const TABLE_ROWS = 500;

const KIND_LABELS: Record<LinkKind, string> = {
  inline: s.kindInline,
  reference: s.kindReference,
  autolink: s.kindAutolink,
  image: s.kindImage,
  'reference-image': s.kindReferenceImage,
};

/**
 * Reference labels match case-insensitively with runs of white space treated as one.
 * Upper-casing first folds "ß" to "ss" as the parser does, so uses are counted against the right definition.
 */
function normaliseLabel(label: string): string {
  return label.trim().replaceAll(/\s+/g, ' ').toLowerCase().toUpperCase().toLowerCase();
}

/** The visible text of inline tokens, with images contributing their alternative text. */
function plainText(tokens: Token[] | undefined): string {
  let out = '';
  for (const token of tokens ?? []) {
    if (token.type === 'html') continue;
    if (token.type === 'image') out += token.text;
    else if ('tokens' in token && Array.isArray(token.tokens) && token.tokens.length > 0) {
      out += plainText(token.tokens);
    }
    else if ('text' in token && typeof token.text === 'string') out += token.text;
  }
  return out;
}

/** The label of a reference written `[text][label]`, `[text][]` or `[text]` (no leading "!"). */
export function referenceLabel(raw: string): string {
  const explicit = /\]\s*\[((?:[^\]\\]|\\.)*)\]$/.exec(raw);
  if (explicit?.[1]?.trim()) return normaliseLabel(explicit[1]);
  // Collapsed and shortcut references are labelled by their own text.
  const textPart = explicit ? raw.slice(0, explicit.index + 1) : raw;
  return normaliseLabel(textPart.slice(1, -1));
}

function classify(token: Token): FoundLink | null {
  if (token.type !== 'link' && token.type !== 'image') return null;
  const raw: string = token.raw;
  const image = token.type === 'image';
  const target = String(token.href ?? '');
  const title = typeof token.title === 'string' ? token.title : '';
  const text = image ? String(token.text ?? '') : plainText(token.tokens);
  if (!image && (('autolink' in token && token.autolink === true) || !raw.startsWith('['))) {
    return { kind: 'autolink', text, target, title, label: '' };
  }
  // An inline link always closes with its destination's ")"; a reference with "]".
  if (raw.endsWith(')')) {
    return { kind: image ? 'image' : 'inline', text, target, title, label: '' };
  }
  const label = referenceLabel(image ? raw.slice(1) : raw);
  return { kind: image ? 'reference-image' : 'reference', text, target, title, label };
}

function isToken(value: unknown): value is Token {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    typeof value.type === 'string' &&
    'raw' in value &&
    typeof value.raw === 'string'
  );
}

function walk(tokens: Token[], links: FoundLink[], definitions: Definition[]): void {
  for (const token of tokens) {
    if (token.type === 'def') {
      definitions.push({
        label: normaliseLabel(String(token.tag ?? '')),
        target: String(token.href ?? ''),
        title: typeof token.title === 'string' ? token.title : '',
        uses: 0,
      });
      continue;
    }
    const found = classify(token);
    if (found) links.push(found);
    if (token.type === 'list' && Array.isArray(token.items)) {
      walk(token.items.filter(isToken), links, definitions);
    }
    if (token.type === 'table') {
      const cells: unknown[] = Array.isArray(token.header) ? [...token.header] : [];
      if (Array.isArray(token.rows)) {
        for (const row of token.rows) {
          if (Array.isArray(row)) cells.push(...row);
        }
      }
      for (const cell of cells) {
        if (
          cell &&
          typeof cell === 'object' &&
          'tokens' in cell &&
          Array.isArray(cell.tokens)
        ) {
          walk(cell.tokens.filter(isToken), links, definitions);
        }
      }
    }
    if ('tokens' in token && Array.isArray(token.tokens)) {
      walk(token.tokens.filter(isToken), links, definitions);
    }
  }
}

/** Finds every link, image and reference definition, in document order. */
export async function extractLinks(markdown: string): Promise<Extraction> {
  const { Lexer } = await import('marked');
  const text = markdown.replace(/^﻿/, '').replaceAll(/\r\n?/g, '\n');
  const links: FoundLink[] = [];
  const definitions: Definition[] = [];
  try {
    walk(new Lexer({ gfm: true }).lex(text), links, definitions);
  } catch (error) {
    throw new ToolError(s.couldNotRead, {
      detail: error instanceof RangeError ? s.tooDeep : undefined,
      cause: error,
    });
  }

  const byLabel = new Map<string, Definition>();
  for (const definition of definitions) {
    // The first definition of a label wins, as in CommonMark.
    if (!byLabel.has(definition.label)) byLabel.set(definition.label, definition);
  }
  for (const link of links) {
    const definition = link.label ? byLabel.get(link.label) : undefined;
    if (definition) definition.uses += 1;
  }
  return { links, definitions };
}

/** Applies the options: which kinds to show and whether to drop repeated targets. */
export function selectLinks(links: FoundLink[], options: Options): FoundLink[] {
  const isImage = (link: FoundLink) => link.kind === 'image' || link.kind === 'reference-image';
  const kept = links.filter((link) =>
    options.show === 'all' ? true : options.show === 'images' ? isImage(link) : !isImage(link),
  );
  if (!options.unique) return kept;
  const seen = new Set<string>();
  return kept.filter((link) => {
    if (seen.has(link.target)) return false;
    seen.add(link.target);
    return true;
  });
}

export async function linksToCsv(links: FoundLink[]): Promise<string> {
  const rows = links.map((link) => ({
    [s.colType]: KIND_LABELS[link.kind],
    [s.colText]: link.text,
    [s.colTarget]: link.target,
    [s.colTitle]: link.title,
  }));
  if (rows.length === 0) return [s.colType, s.colText, s.colTarget, s.colTitle].join(',');
  const result = await jsonToCsv(JSON.stringify(rows), {
    delimiter: 'comma',
    header: true,
    escapeFormulas: true,
  });
  return result.output;
}

export async function inspectLinks(markdown: string, options: Options): Promise<Readout> {
  const { links, definitions } = await extractLinks(markdown);
  const images = links.filter((l) => l.kind === 'image' || l.kind === 'reference-image').length;
  const unused = definitions.filter((d) => d.uses === 0).length;
  const targets = new Set(links.map((l) => l.target)).size;

  const definitionsStat: ReadoutStat = {
    label: s.statDefinitions,
    value: formatNumber(definitions.length),
  };
  if (unused > 0) definitionsStat.hint = s.unusedHint(unused);

  const sections: ReadoutSection[] = [
    {
      kind: 'stats',
      stats: [
        { label: s.statLinks, value: formatNumber(links.length - images) },
        { label: s.statImages, value: formatNumber(images) },
        { label: s.statTargets, value: formatNumber(targets) },
        definitionsStat,
      ],
    },
  ];

  const shown = selectLinks(links, options);
  if (shown.length > 0) {
    sections.push({
      kind: 'table',
      title: s.listTitle,
      columns: [s.colType, s.colText, s.colTarget, s.colTitle],
      rows: shown
        .slice(0, TABLE_ROWS)
        .map((link) => [KIND_LABELS[link.kind], link.text, link.target, link.title]),
    });
    if (shown.length > TABLE_ROWS) {
      sections.push({ kind: 'note', tone: 'info', text: s.firstRows(TABLE_ROWS, shown.length) });
    }
    sections.push({ kind: 'code', title: s.csvTitle, text: await linksToCsv(shown) });
  } else if (links.length > 0) {
    sections.push({ kind: 'note', tone: 'info', text: s.noneOfKind });
  }

  if (definitions.length > 0) {
    sections.push({
      kind: 'table',
      title: s.definitionsTitle,
      columns: [s.colLabel, s.colTarget, s.colTitle, s.colUses],
      rows: definitions
        .slice(0, TABLE_ROWS)
        .map((d) => [d.label, d.target, d.title, formatNumber(d.uses)]),
      numeric: [3],
    });
  }

  return {
    summary:
      links.length === 0
        ? { tone: 'info', text: s.noneFound }
        : { tone: 'ok', text: s.found(links.length - images, images) },
    sections,
  };
}
