import { ToolError } from '@/lib/errors';
import { isDocumentKind, type DocumentKind } from './kinds';
import type { TaxMode } from './totals';
import { MAX_LINES } from './totals';
import { s } from './strings';
import { isNumber, isRecord, isString } from '@/lib/guards';
import type { JsonValue } from '@/lib/json-value';

/** One line of a document, every value as typed. */
export interface LineDraft {
  description: string;
  sku: string;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
  taxPercent: string;
}

/**
 * Everything a person writes on a document. Every field is plain text; which
 * of them a kind of document shows is in its profile. Fields a kind does not
 * show are kept, so switching kinds loses nothing.
 */
export interface DocumentDraft {
  number: string;
  issueDate: string;
  /** Due date, valid-until date or delivery date, by kind. */
  secondDate: string;
  reference: string;
  from: string;
  to: string;
  shipTo: string;
  paymentMethod: string;
  paymentTerms: string;
  incoterms: string;
  shippingMethod: string;
  reason: string;
  notes: string;
  amountPaid: string;
  lines: LineDraft[];
}

export interface DraftFile {
  kind: DocumentKind;
  taxMode: TaxMode;
  currency: string;
  draft: DocumentDraft;
}

const TEXT_KEYS = [
  'number',
  'issueDate',
  'secondDate',
  'reference',
  'from',
  'to',
  'shipTo',
  'paymentMethod',
  'paymentTerms',
  'incoterms',
  'shippingMethod',
  'reason',
  'notes',
  'amountPaid',
] as const satisfies readonly (keyof DocumentDraft)[];

const LINE_KEYS = [
  'description',
  'sku',
  'quantity',
  'unitPrice',
  'discountPercent',
  'taxPercent',
] as const satisfies readonly (keyof LineDraft)[];

/** The longest a single field may be in a saved draft. Notes and addresses fit easily. */
export const MAX_FIELD_CHARS = 5000;
const FORMAT = 'business-document-draft';
const VERSION = 1;
const TAX_MODES: readonly TaxMode[] = ['exclusive', 'inclusive', 'none'];

export function emptyLine(): LineDraft {
  return {
    description: '',
    sku: '',
    quantity: '1',
    unitPrice: '',
    discountPercent: '',
    taxPercent: '',
  };
}

export function emptyDraft(): DocumentDraft {
  return {
    number: '',
    issueDate: '',
    secondDate: '',
    reference: '',
    from: '',
    to: '',
    shipTo: '',
    paymentMethod: '',
    paymentTerms: '',
    incoterms: '',
    shippingMethod: '',
    reason: '',
    notes: '',
    amountPaid: '',
    lines: [emptyLine()],
  };
}

/** A line with nothing written in it, which a document leaves out. */
export function isBlankLine(line: LineDraft): boolean {
  return LINE_KEYS.every((key) => key === 'quantity' || line[key].trim() === '');
}

/** The draft as a JSON text a person can keep as a file and open again later. */
export function serializeDraft(file: DraftFile): string {
  return JSON.stringify(
    {
      format: FORMAT,
      version: VERSION,
      kind: file.kind,
      taxMode: file.taxMode,
      currency: file.currency,
      draft: file.draft,
    },
    null,
    2,
  );
}

function text(source: JsonValue | undefined, key: string): string {
  if (source === undefined || source === null) return '';
  if (!isString(source)) throw new ToolError(s.draftUnreadable);
  if (source.length > MAX_FIELD_CHARS) throw new ToolError(s.draftTooBig(key, MAX_FIELD_CHARS));
  return source;
}

function field(record: Record<PropertyKey, JsonValue>, key: string): JsonValue | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

function isTaxMode(value: JsonValue | undefined): value is TaxMode {
  return isString(value) && TAX_MODES.some((mode) => mode === value);
}


/**
 * Reads a saved draft back. Only the known fields are taken, each checked to
 * be text of a sane length, so a hand-edited or hostile file cannot inject
 * anything else. Missing fields are blank.
 */
export function parseDraft(json: string): DraftFile {
  let raw: JsonValue;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new ToolError(s.draftUnreadable);
  }
  if (!isRecord<Record<PropertyKey, JsonValue>>(raw) || field(raw, 'format') !== FORMAT) {
    throw new ToolError(s.draftUnreadable);
  }
  const version = field(raw, 'version');
  if (!isNumber(version)) throw new ToolError(s.draftUnreadable);
  if (version > VERSION) throw new ToolError(s.draftNewer);

  const kind = field(raw, 'kind');
  const taxMode = field(raw, 'taxMode');
  const currency = field(raw, 'currency');
  const body = field(raw, 'draft');
  if (!isDocumentKind(kind) || !isRecord<Record<PropertyKey, JsonValue>>(body)) {
    throw new ToolError(s.draftUnreadable);
  }
  if (!isTaxMode(taxMode)) throw new ToolError(s.draftUnreadable);
  if (!isString(currency) || currency.length > 8) throw new ToolError(s.draftUnreadable);

  const draft = emptyDraft();
  for (const key of TEXT_KEYS) draft[key] = text(field(body, key), key);

  const lines = field(body, 'lines');
  if (!Array.isArray(lines)) throw new ToolError(s.draftUnreadable);
  if (lines.length > MAX_LINES) throw new ToolError(s.tooManyLines(MAX_LINES));
  draft.lines = lines.map((line: JsonValue) => {
    if (!isRecord<Record<PropertyKey, JsonValue>>(line)) throw new ToolError(s.draftUnreadable);
    const out = emptyLine();
    for (const key of LINE_KEYS) out[key] = text(field(line, key), key);
    return out;
  });
  if (draft.lines.length === 0) draft.lines = [emptyLine()];

  return { kind, taxMode, currency, draft };
}
