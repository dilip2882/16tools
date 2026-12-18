'use client';

import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleHelp,
  Download,
  Eraser,
  Highlighter,
  Image as ImageIcon,
  Minus,
  MousePointer2,
  Pencil,
  PencilLine,
  PenTool,
  Redo2,
  Search,
  ShieldAlert,
  Square,
  Strikethrough,
  Type,
  Underline,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import {
  fractionRatio,
  markToBox,
  type Mark,
  type Point,
  type Size,
} from '#/engines/page-marks';
import { canvasTextRasterizer } from '#/engines/pdf-stamp';
import {
  livePages,
  planPages,
  removeEntries,
  selectAll,
} from '#/engines/pdf-pages';
import { downloadBlob } from '#/lib/download';
import { isAbortError, ToolError } from '#/lib/errors';
import { bytesToBlob, canvasToBlob, context2d, createCanvas } from '#/lib/files';
import type { JsonValue } from '#/lib/json-value';
import { code } from '#/lib/strings';
import { openPdf, type PDFDocumentProxy } from '#/lib/vendor/pdfjs';
import { createWorkerClient } from '#/lib/worker';
import {
  Button,
  ErrorNotice,
  IconButton,
  Notice,
  ProgressBar,
  Spinner,
  TextInput,
  useElementEffect,
  useFieldValues,
  useToolRuntime,
  useUnmount,
  useWindowEvent,
} from '#/ui';
import PageWorkspace from '#/ui/pdf-pages/PageWorkspace';
import { usePageDesk, type PageFeatures } from '#/ui/pdf-pages';
import {
  PasswordPrompt,
  PdfStage,
  drawPage,
  releaseCanvas,
  shownSize,
  usePdfFile,
  type OpenedPdf,
  type StageMark,
} from '#/ui/pdf-stage';
import { Artwork, TextField } from './Artwork';
import {
  applyOperations,
  createStudioDoc,
  createStudioMeasure,
  getState,
  parseOperations,
  type PdfCommandContext,
  type PdfStateSummary,
  type PdfStudioDoc,
} from './commands';
import { OptionsBar } from './Controls';
import { DrawLayer } from './DrawLayer';
import type { EditWorkerApi } from './edit.worker';
import { Inspector } from './Inspector';
import { MenuBar, type MenuGroup } from './MenuBar';
import { paintPrimitives } from './paint';
import { prepareImage, type PreparedPicture } from './picture';
import { SignatureDialog } from './SignatureDialog';
import { HelpDialog, HeaderFooterDialog, MetadataDialog, WatermarkDialog } from './StudioDialogs';
import { Thumbnails } from './Thumbnails';
import {
  canRedo,
  canUndo,
  commit,
  discard,
  draftDefault,
  draftPicture,
  draftText,
  drawingOf,
  drawPages,
  editedName,
  kindFor,
  labelAll,
  measureWith,
  MOST_EDITS,
  MOST_TEXT,
  rasterizeRuns,
  redo,
  restyle,
  startHistory,
  stepZoom,
  styleOf,
  textAt,
  textRoom,
  undo,
  withMark,
  withText,
  zoomPercent,
  ZOOM_STEPS,
  type Annotation,
  type Draft,
  type Face,
  type FontTable,
  type History,
  type Measure,
  type Primitive,
  type RasterPageImage,
  type TextNote,
  type Zoom,
} from './logic';
import { fields, type Options } from './tool-options';
import {
  bumpPageRevisions,
  cropSidesToPoints,
  deletePageAnnotations,
  deletePagePlan,
  duplicatePageAnnotations,
  duplicatePagePlan,
  insertBlankAnnotations,
  insertBlankPlan,
  movePagePlan,
  organizeChangeCount,
  pageWidth,
  rotationsOf,
  shortcutTool,
  swapPageAnnotations,
  type CropSides,
} from './studio';
import { s } from './strings';
import {
  registerPdfEditorTools,
  type PdfEditorController,
  type PdfExportSummary,
} from './webmcp';
import type { Options as HeaderOptions } from '#/tools/pdf/pdf-header-footer/options';
import type { Options as WatermarkOptions } from '#/tools/pdf/watermark-pdf/options';
import type { Options as MetadataOptions } from '#/tools/pdf/pdf-metadata-editor/options';
import type { InfoValues, LoadedInfo } from '#/tools/pdf/pdf-metadata-editor/logic';

const saver = createWorkerClient<EditWorkerApi>(
  () => new Worker(new URL('./edit.worker.ts', import.meta.url), { type: 'module' }),
);
const fontReader = createWorkerClient<EditWorkerApi>(
  () => new Worker(new URL('./edit.worker.ts', import.meta.url), { type: 'module' }),
);
const ops = createWorkerClient<EditWorkerApi>(
  () => new Worker(new URL('./edit.worker.ts', import.meta.url), { type: 'module' }),
);

let fontTable: Promise<FontTable> | null = null;
function loadFonts(): Promise<FontTable> {
  if (fontTable) return fontTable;
  const pending = fontReader.run((api) => api.fonts());
  const started = (async () => {
    try {
      return await pending;
    } catch (error) {
      fontTable = null;
      throw error;
    } finally {
      fontReader.terminate();
    }
  })();
  fontTable = started;
  return started;
}

const FLATTEN_DPI = 200;
const FLATTEN_QUALITY = 0.9;
const GESTURE_MS = 800;
const TAP_SLOP = 4;
const A4: Size = { width: 595, height: 842 };

async function readFileBytes(target: File): Promise<Uint8Array<ArrayBuffer>> {
  const buffer = await target.arrayBuffer();
  return new Uint8Array(buffer);
}

const ORGANIZE_FEATURES: PageFeatures = {
  reorder: true,
  rotate: true,
  remove: true,
  duplicate: true,
  blank: true,
};

const DEVICE_FACES: Record<Face, string> = {
  sans: code`sans-serif`,
  serif: code`serif`,
  mono: code`monospace`,
};

function deviceMeasure(): Measure['device'] {
  const context = context2d(createCanvas(1, 1));
  return (text, face, bold, size) => {
    context.font = code`${bold ? '700 ' : ''}100px ${DEVICE_FACES[face]}`;
    return (context.measureText(text).width * size) / 100;
  };
}

const drawn = new WeakMap<Annotation, { shown: Size; measure: Measure; items: Primitive[] }>();
function drawingFor(annotation: Annotation, shown: Size, measure: Measure): Primitive[] {
  const kept = drawn.get(annotation);
  if (kept && kept.shown === shown && kept.measure === measure) return kept.items;
  let items: Primitive[] = [];
  try {
    items = drawingOf(annotation, shown, measure);
  } catch {
    // An edit that cannot be drawn shows as an empty box; saving reports what is wrong.
  }
  drawn.set(annotation, { shown, measure, items });
  return items;
}

interface ToolButton {
  id: string;
  label: string;
  icon: ReactNode;
  tool?: Options['tool'];
  shape?: Options['shape'];
  action?: 'editText';
};

const TOOLS: readonly ToolButton[] = [
  { id: 'select', label: s.toolSelectLong, icon: <MousePointer2 aria-hidden="true" />, tool: 'select' },
  { id: 'text', label: s.toolTextLong, icon: <Type aria-hidden="true" />, tool: 'text' },
  { id: 'edit-text', label: s.toolEditTextLong, icon: <PencilLine aria-hidden="true" />, action: 'editText' },
  { id: 'highlight', label: s.toolHighlightLong, icon: <Highlighter aria-hidden="true" />, tool: 'highlight' },
  { id: 'underline', label: s.toolUnderlineLong, icon: <Underline aria-hidden="true" />, tool: 'underline' },
  { id: 'strikethrough', label: s.toolStrikethroughLong, icon: <Strikethrough aria-hidden="true" />, tool: 'strikethrough' },
  { id: 'draw', label: s.toolDrawLong, icon: <Pencil aria-hidden="true" />, tool: 'draw' },
  { id: 'rect', label: s.toolRectLong, icon: <Square aria-hidden="true" />, tool: 'shape', shape: 'rect' },
  { id: 'ellipse', label: s.toolEllipseLong, icon: <Circle aria-hidden="true" />, tool: 'shape', shape: 'ellipse' },
  { id: 'line', label: s.toolLineLong, icon: <Minus aria-hidden="true" />, tool: 'shape', shape: 'line' },
  { id: 'arrow', label: s.toolArrowLong, icon: <ArrowUpRight aria-hidden="true" />, tool: 'shape', shape: 'arrow' },
  { id: 'whiteout', label: s.toolWhiteoutLong, icon: <Eraser aria-hidden="true" />, tool: 'whiteout' },
];

const REDACT_TOOL: ToolButton = {
  id: 'redact',
  label: s.toolRedactLong,
  icon: <ShieldAlert aria-hidden="true" />,
  tool: 'redact',
};

function toolActive(item: ToolButton, values: Options): boolean {
  if (item.action === 'editText') return false;
  if (item.tool === 'shape') return values.tool === 'shape' && values.shape === item.shape;
  return item.tool !== undefined && values.tool === item.tool;
}

function toolName(values: Options): string {
  switch (values.tool) {
    case 'select':
      return s.toolSelect;
    case 'text':
      return s.toolText;
    case 'highlight':
      return s.toolHighlight;
    case 'underline':
      return s.toolUnderline;
    case 'strikethrough':
      return s.toolStrikethrough;
    case 'draw':
      return s.toolDraw;
    case 'whiteout':
      return s.toolWhiteout;
    case 'redact':
      return s.toolRedact;
    case 'shape':
      switch (values.shape) {
        case 'rect':
          return s.toolRect;
        case 'ellipse':
          return s.toolEllipse;
        case 'line':
          return s.toolLine;
        case 'arrow':
          return s.toolArrow;
        default:
          return s.toolShape;
      }
    default:
      return s.toolSelect;
  }
}

const markIdOf = (target: EventTarget | null): string | null =>
  target instanceof Element
    ? (target.closest('[data-stage-mark]')?.getAttribute('data-stage-mark') ?? null)
    : null;

interface Progress {
  label: string;
}

interface Burst {
  base: string;
  at: number;
  count: number;
}

function burstTag(ref: { current: Burst }, base: string): string {
  const now = performance.now();
  const last = ref.current;
  if (last.base !== base || now - last.at > GESTURE_MS) last.count += 1;
  last.base = base;
  last.at = now;
  return code`${base}#${last.count}`;
}

interface BakeResult {
  bytes: Uint8Array<ArrayBuffer>;
  edits: number;
  imageRuns: number;
  reduced: { count: number; dpi: number } | null;
  hadDigitalSignature: boolean;
  redacted: number;
}

interface StudioLive {
  file: File;
  annotations: readonly Annotation[];
  minted: number;
}

interface EditState {
  history: History<readonly Annotation[]>;
  revisions: readonly number[];
}


export default function EditorDesk({
  file,
  refusal,
  warning,
  onChooseFiles,
}: {
  file: File;
  refusal: unknown;
  warning: string | null;
  onChooseFiles: (files: File[]) => void;
}) {
  const runtime = useToolRuntime();
  const { values, set } = useFieldValues(fields);
  const [workingFile, setWorkingFile] = useState<File>(() => file);
  const { state, unlock } = usePdfFile(workingFile);
  const desk = usePageDesk();
  const [measure, setMeasure] = useState<Measure | null>(null);
  const [edit, setEdit] = useState<EditState>(() => ({
    history: startHistory<readonly Annotation[]>([]),
    revisions: [],
  }));
  const [page, setPage] = useState(1);
  const [pageSizes, setPageSizes] = useState<Record<number, Size>>({});
  const [pageRotations, setPageRotations] = useState<readonly number[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [zoom, setZoom] = useState<Zoom | 'page'>('fit');
  const [viewMode, setViewMode] = useState<'continuous' | 'single'>('continuous');
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [mode, setMode] = useState<'edit' | 'organize'>('edit');
  const [problem, setProblem] = useState<unknown>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [savedName, setSavedName] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [baseChanges, setBaseChanges] = useState(0);
  const [crop, setCrop] = useState<CropSides>({ top: 0, right: 0, bottom: 0, left: 0 });
  const [cropAll, setCropAll] = useState(false);
  const [dialog, setDialog] = useState<
    'headerFooter' | 'watermark' | 'metadata' | 'signature' | 'help' | null
  >(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [searchResult, setSearchResult] = useState('');
  const [searching, setSearching] = useState(false);

  const root = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const openInput = useRef<HTMLInputElement>(null);
  const addPagesInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const typing = useRef(0);
  const minted = useRef(0);
  const burst = useRef({ base: '', at: 0, count: 0 });
  const press = useRef<{ id: string; wasSelected: boolean; x: number; y: number } | null>(null);
  const job = useRef<AbortController | null>(null);
  const liveStudio = useRef<StudioLive | null>(null);

  useElementEffect(
    root,
    () => {
      let live = true;
      void (async () => {
        try {
          const next = await loadFonts();
          if (live) setMeasure(measureWith(next, deviceMeasure()));
        } catch (error) {
          if (live) setProblem(error);
        }
      })();
      return () => {
        live = false;
      };
    },
    [],
  );

  useUnmount(() => {
    job.current?.abort();
    job.current = null;
    saver.terminate();
  });

  const opened: OpenedPdf | null = state.status === 'ready' ? state : null;
  const history = edit.history;
  const ready = opened !== null && measure !== null;
  const running = progress !== null;

  useElementEffect(
    scroller,
    (element) => {
      const read = () =>
        setRoom({
          width: Math.max(1, Math.round(element.clientWidth) - 32),
          height: Math.max(1, Math.round(element.clientHeight) - 32),
        });
      read();
      const observer = new ResizeObserver(read);
      observer.observe(element);
      return () => observer.disconnect();
    },
    [ready, mode],
  );

  const pageCount = opened?.pageCount ?? 1;
  const current = Math.min(Math.max(1, page), pageCount);
  const annotations = history.present;
  const labels = labelAll(annotations);
  const target = selected ? (annotations.find((item) => item.id === selected) ?? null) : null;
  const typingNote =
    annotations.find((item): item is TextNote => item.kind === 'text' && item.id === editing) ?? null;
  const toolKind = kindFor(values);
  const effective: Options = target ? { ...values, ...styleOf(target) } : values;
  const flattening = opened !== null && opened.protection !== 'none';

  const toolsController: PdfEditorController = {
    getState: () => readStudioState(),
    runOperations: (operations) => applyStudioOperations(operations),
    exportPdf: () => exportStudioForTools(),
  };

  useElementEffect(
    root,
    () => {
      liveStudio.current = {
        file: workingFile,
        annotations: history.present,
        minted: minted.current,
      };
      return registerPdfEditorTools(toolsController);
    },
    [opened, workingFile, history.present, measure, mode, running],
  );

  const currentShown = pageSizes[current] ?? A4;
  const currentWidth =
    room.width > 0
      ? pageWidth(zoom, currentShown, room.width, room.height)
      : pageWidth(zoom, currentShown, 600, 1);
  const percent = zoomPercent(currentWidth, currentShown);
  const changes =
    mode === 'organize'
      ? baseChanges + organizeChangeCount(desk.list)
      : baseChanges + annotations.length;

  function setPageSize(pageNumber: number, size: { width: number; height: number }): void {
    setPageSizes((before) => {
      const old = before[pageNumber];
      if (old && old.width === size.width && old.height === size.height) return before;
      return { ...before, [pageNumber]: { width: size.width, height: size.height } };
    });
  }

  function edited(): void {
    setSavedName(null);
    setSavedNote(null);
    setProblem(null);
  }

  function updateHistory(
    change: (before: History<readonly Annotation[]>) => History<readonly Annotation[]>,
  ): void {
    setEdit((before) => {
      const next = change(before.history);
      if (next === before.history) return before;
      return {
        history: next,
        revisions: bumpPageRevisions(before.history.present, next.present, before.revisions),
      };
    });
  }

  function resetHistory(): void {
    setEdit({ history: startHistory<readonly Annotation[]>([]), revisions: [] });
  }

  function apply(
    next: (list: readonly Annotation[]) => readonly Annotation[],
    tag: string | null = null,
  ): void {
    edited();
    updateHistory((before) => commit(before, next(before.present), tag));
  }


  const typingTag = (id: string) => code`text:${id}:${typing.current}`;

  function focusMark(id: string): void {
    requestAnimationFrame(() => {
      root.current
        ?.querySelector<HTMLElement>(code`[data-stage-mark="${id}"] button`)
        ?.focus({ preventScroll: true });
    });
  }

  function chooseTool(tool: Options['tool'], shape?: Options['shape']): void {
    if (shape) set('shape', shape);
    set('tool', tool);
    setSelected(null);
    setEditing(null);
  }

  function addOnPage(pageNumber: number, draft: Draft, then: 'keep' | 'select' | 'edit'): void {
    if (annotations.length >= MOST_EDITS) {
      setProblem(new ToolError(s.tooManyEdits(MOST_EDITS)));
      return;
    }
    const id = code`e${(minted.current += 1)}`;
    const annotation: Annotation = { ...draft, id, page: pageNumber };
    if (then === 'edit') typing.current += 1;
    setPage(pageNumber);
    apply((list) => [...list, annotation], then === 'edit' ? typingTag(id) : null);
    if (then === 'keep') return;
    setSelected(id);
    if (then === 'edit') {
      setEditing(id);
    } else {
      set('tool', 'select');
      focusMark(id);
    }
  }

  function placeText(pageNumber: number, point: Point): void {
    const shown = pageSizes[pageNumber];
    if (!shown || !measure || running) return;
    addOnPage(pageNumber, draftText(point, shown, values, measure), 'edit');
  }

  function tapText(pageNumber: number, point: Point): void {
    const here = annotations.filter((item) => item.page === pageNumber);
    const hit = textAt(here, point);
    if (hit) startEditing(hit.id);
    else placeText(pageNumber, point);
  }

  function addDefault(): void {
    const shown = pageSizes[current];
    if (
      !toolKind ||
      toolKind === 'ink' ||
      toolKind === 'image' ||
      toolKind === 'signature' ||
      !shown ||
      !measure ||
      running
    ) {
      return;
    }
    const draft = draftDefault(toolKind, shown, values, measure);
    if (draft) addOnPage(current, draft, toolKind === 'text' ? 'edit' : 'select');
  }

  function placePicture(kind: 'image' | 'signature', picture: PreparedPicture): void {
    const shown = pageSizes[current];
    if (!shown || !measure || running || mode !== 'edit') return;
    const at = kind === 'signature' ? { x: 0.68, y: 0.82 } : { x: 0.5, y: 0.5 };
    const draft = draftPicture(kind, picture.png, picture.width, picture.height, shown, at);
    addOnPage(current, draft, 'select');
    setSaid(kind === 'image' ? s.imageAdded : s.signatureAdded);
  }

  async function placeImageFile(target: File): Promise<void> {
    if (mode !== 'edit' || !measure) return;
    const picture = await withProgress(s.readingImage, (signal) =>
      prepareImage(target, signal),
    );
    if (picture) placePicture('image', picture);
  }

  async function addSignature(picture: PreparedPicture): Promise<void> {
    placePicture('signature', picture);
  }

  function moved(id: string, mark: Mark): void {
    const item = annotations.find((each) => each.id === id);
    const shown = item ? pageSizes[item.page] : undefined;
    if (!shown || !measure) return;
    const tag = burstTag(burst, code`mark:${id}`);
    apply(
      (list) => list.map((each) => (each.id === id ? withMark(each, mark, shown, measure) : each)),
      tag,
    );
  }

  function remove(id: string): void {
    apply((list) => list.filter((item) => item.id !== id));
    setSelected((before) => (before === id ? null : before));
    setEditing((before) => (before === id ? null : before));
  }

  function startEditing(id: string): void {
    const item = annotations.find((each) => each.id === id);
    if (item) setPage(item.page);
    typing.current += 1;
    setSelected(id);
    setEditing(id);
  }

  function typed(id: string, text: string): void {
    const item = annotations.find((each) => each.id === id);
    const shown = item ? pageSizes[item.page] : undefined;
    if (!shown || !measure) return;
    apply(
      (list) =>
        list.map((each) =>
          each.id === id && each.kind === 'text'
            ? withText(each, text.slice(0, MOST_TEXT), shown, measure)
            : each,
        ),
      typingTag(id),
    );
  }

  function doneEditing(how: 'blur' | 'escape'): void {
    const id = editing;
    if (!id) return;
    setEditing(null);
    const note = annotations.find((item) => item.id === id);
    if (note?.kind !== 'text' || note.text.trim() !== '') {
      if (how === 'escape') focusMark(id);
      return;
    }
    const tag = typingTag(id);
    updateHistory((before) => {
      const earlier = before.past.at(-1);
      if (before.tag === tag && earlier && !earlier.some((item) => item.id === id)) {
        return discard(before);
      }
      return commit(
        before,
        before.present.filter((item) => item.id !== id),
      );
    });
    setSelected((before) => (before === id ? null : before));
  }

  function style<K extends keyof Options>(key: K, value: Options[K]): void {
    set(key, value);
    if (!target) return;
    const shown = pageSizes[target.page];
    if (!shown || !measure) return;
    const next = { ...effective, [key]: value };
    const tag = burstTag(burst, code`style:${target.id}:${key}`);
    apply(
      (list) =>
        list.map((item) =>
          item.id === target.id ? restyle(item, key, next, shown, measure) : item,
        ),
      tag,
    );
  }

  function goTo(next: number): void {
    const targetPage = Math.min(pageCount, Math.max(1, next));
    setPage(targetPage);
    setSelected(null);
    setEditing(null);
    if (mode === 'edit') {
      requestAnimationFrame(() => {
        scroller.current
          ?.querySelector<HTMLElement>(code`[data-page-number="${targetPage}"]`)
          ?.scrollIntoView({ block: 'start', inline: 'nearest' });
      });
    }
  }

  function stepHistory(step: typeof undo): void {
    edited();
    setEditing(null);
    updateHistory((before) => step(before));
  }

  function undoAction(): void {
    if (mode === 'organize') {
      if (desk.canUndo) {
        desk.undo();
        setSaid(s.undo);
      }
      return;
    }
    if (canUndo(history)) stepHistory(undo);
  }

  function redoAction(): void {
    if (mode === 'organize') {
      if (desk.canRedo) {
        desk.redo();
        setSaid(s.redo);
      }
      return;
    }
    if (canRedo(history)) stepHistory(redo);
  }

  function zoomBy(direction: 1 | -1): void {
    setZoom(stepZoom(percent, direction));
  }

  function cancel(): void {
    job.current?.abort();
    job.current = null;
    setProgress(null);
  }

  async function withProgress<T>(
    label: string,
    task: (signal: AbortSignal) => Promise<T>,
  ): Promise<T | null> {
    if (running) return null;
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    setProblem(null);
    setProgress({ label });
    try {
      const result = await task(signal);
      return signal.aborted ? null : result;
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) setProblem(error);
      return null;
    } finally {
      if (job.current === controller) {
        job.current = null;
        setProgress(null);
      }
    }
  }

  async function flatten(source: OpenedPdf, signal: AbortSignal, report: (p: Progress) => void) {
    const { createRasterPdf, rasterSize } = await import('#/engines/pdf-page-raster');
    const writer = await createRasterPdf();
    const reduced: number[] = [];
    let lowest = FLATTEN_DPI;
    for (let number = 1; number <= source.pageCount; number += 1) {
      signal.throwIfAborted();
      report({ label: s.saveFlattening(number, source.pageCount) });
      const { canvas, shown: size } = await drawPage(
        source.pdf,
        number,
        (pageSize) => {
          const pixels = rasterSize(pageSize.width, pageSize.height, FLATTEN_DPI);
          if (pixels.reduced) reduced.push(number);
          lowest = Math.min(lowest, pixels.dpi);
          return pixels;
        },
        signal,
      );
      try {
        const jpeg = await canvasToBlob(canvas, 'image/jpeg', FLATTEN_QUALITY);
        await writer.addPage(size.width, size.height, {
          kind: 'jpeg',
          bytes: new Uint8Array(await jpeg.arrayBuffer()),
        });
      } finally {
        releaseCanvas(canvas);
      }
    }
    signal.throwIfAborted();
    return {
      bytes: await writer.save(),
      reduced: reduced.length > 0 ? { count: reduced.length, dpi: lowest } : null,
    };
  }

  async function bake(
    source: Uint8Array<ArrayBuffer>,
    list: readonly Annotation[],
    sourceFile: File,
    sourceOpened: OpenedPdf,
    view: Measure,
    signal: AbortSignal,
    report: (p: Progress) => void,
  ): Promise<BakeResult> {
    const edits = list.filter((item) => item.kind !== 'text' || item.text.trim() !== '');
    if (edits.length === 0) {
      return {
        bytes: source,
        edits: 0,
        imageRuns: 0,
        reduced: null,
        hadDigitalSignature: false,
        redacted: 0,
      };
    }
    let renderPdf: PDFDocumentProxy = sourceOpened.pdf;
    let tempPdf: PDFDocumentProxy | null = null;
    if (sourceOpened.file !== sourceFile) {
      try {
        tempPdf = await openPdf(source.slice());
        renderPdf = tempPdf;
      } catch {
        renderPdf = sourceOpened.pdf;
      }
    }
    const known = new Map<number, Size>();
    for (const [key, size] of Object.entries(pageSizes)) known.set(Number(key), size);
    for (const { page: on } of edits) {
      if (!known.has(on)) known.set(on, await shownSize(renderPdf, on));
    }
    const redactedPages = new Set<number>();
    for (const item of edits) {
      if (item.kind === 'redact') redactedPages.add(item.page);
    }
    const vectorEdits = edits.filter((item) => !redactedPages.has(item.page));
    const laid = vectorEdits.length > 0 ? drawPages(vectorEdits, known, view) : [];
    report({ label: s.saveDrawing });
    const readyDrawings = await rasterizeRuns(laid, canvasTextRasterizer(), signal);
    let base = source;
    let reduced: BakeResult['reduced'] = null;
    if (sourceOpened.protection !== 'none') {
      const made = await flatten(sourceOpened, signal, report);
      base = made.bytes;
      reduced = made.reduced;
    }
    if (signal.aborted) {
      if (tempPdf) void tempPdf.loadingTask.destroy();
      return {
        bytes: source,
        edits: 0,
        imageRuns: 0,
        reduced: null,
        hadDigitalSignature: false,
        redacted: 0,
      };
    }
    report({ label: s.saveWriting });
    let bytes = base;
    let hadDigitalSignature = false;
    if (readyDrawings.drawings.length > 0) {
      const result = await saver.run(
        (api) => api.edit(base, readyDrawings.drawings, readyDrawings.images),
        signal,
      );
      bytes = result.bytes;
      hadDigitalSignature = result.hadDigitalSignature;
    }
    if (redactedPages.size > 0) {
      const { rasterSize } = await import('#/engines/pdf-page-raster');
      const ordered = [...redactedPages].toSorted((a, b) => a - b);
      const images: RasterPageImage[] = [];
      for (const [done, number] of ordered.entries()) {
        signal.throwIfAborted();
        report({ label: s.saveRedacting(done + 1, ordered.length) });
        const here = edits.filter((item) => item.page === number);
        const drawnPage = await drawPage(
          renderPdf,
          number,
          (size) => rasterSize(size.width, size.height, FLATTEN_DPI),
          signal,
        );
        try {
          const context = context2d(drawnPage.canvas);
          const items: Primitive[] = [];
          for (const item of here) {
            try {
              items.push(...drawingOf(item, drawnPage.shown, view));
            } catch {
              // A malformed edit cannot be drawn; the rest of the page still saves.
            }
          }
          const pageBox: Mark = {
            x: 0,
            y: 0,
            width: drawnPage.shown.width,
            height: drawnPage.shown.height,
          };
          await paintPrimitives(context, items, pageBox, signal);
          const jpeg = await canvasToBlob(drawnPage.canvas, 'image/jpeg', FLATTEN_QUALITY);
          images.push({
            page: number,
            width: drawnPage.shown.width,
            height: drawnPage.shown.height,
            jpeg: new Uint8Array(await jpeg.arrayBuffer()),
          });
        } finally {
          releaseCanvas(drawnPage.canvas);
        }
      }
      signal.throwIfAborted();
      bytes = await saver.run((api) => api.replacePages(bytes, images), signal);
    }
    if (tempPdf) void tempPdf.loadingTask.destroy();
    return {
      bytes,
      edits: edits.length,
      imageRuns: readyDrawings.imageRuns,
      reduced,
      hadDigitalSignature,
      redacted: redactedPages.size,
    };
  }

  async function readCurrentBytes(): Promise<Uint8Array<ArrayBuffer>> {
    return readFileBytes(workingFile);
  }

  async function buildStudioDoc(): Promise<PdfStudioDoc> {
    const live = liveStudio.current;
    const sourceFile = live?.file ?? workingFile;
    const annotations = live?.annotations ?? history.present;
    const mintedCount = live?.minted ?? minted.current;
    const bytes = await readFileBytes(sourceFile);
    const base = await createStudioDoc(bytes);
    return { ...base, annotations, minted: mintedCount };
  }

  function requireEditMode(): void {
    if (mode === 'organize') throw new ToolError(s.agentNeedsEditMode);
    if (running) throw new ToolError(s.agentBusy);
  }

  async function readStudioState(): Promise<PdfStateSummary> {
    const doc = await buildStudioDoc();
    const live = liveStudio.current;
    const pending = live !== null && live.annotations !== history.present;
    return {
      ...getState(doc),
      canUndo: canUndo(history) || pending,
      canRedo: canRedo(history),
    };
  }

  async function studioContext(): Promise<PdfCommandContext> {
    return {
      fileName: file.name,
      measure: measure ?? (await createStudioMeasure()),
    };
  }

  async function applyStudioOperations(operations: JsonValue): Promise<PdfStateSummary> {
    requireEditMode();
    const base = await buildStudioDoc();
    const parsed = parseOperations(operations);
    const next = await applyOperations(base, parsed, await studioContext());
    const bytesChanged = next.bytes !== base.bytes;
    const annotationsChanged = next.annotations !== base.annotations;
    const previousLive = liveStudio.current;
    const nextFile = bytesChanged
      ? new File([next.bytes], file.name, { type: 'application/pdf' })
      : (previousLive?.file ?? workingFile);
    liveStudio.current = {
      file: nextFile,
      annotations: next.annotations,
      minted: next.minted,
    };
    if (bytesChanged) {
      setWorkingFile(nextFile);
      setPageSizes({});
      setPageRotations(rotationsOf(next.pages));
      setBaseChanges((before) => before + 1);
    }
    if (annotationsChanged) {
      minted.current = Math.max(minted.current, next.minted);
      updateHistory((before) => commit(before, next.annotations, null));
    }
    setSelected(null);
    setEditing(null);
    setSavedName(null);
    setSavedNote(null);
    setProblem(null);
    setPage((currentPage) => Math.min(Math.max(1, currentPage), next.pages.length));
    setSaid(s.agentApplied(parsed.length));
    return {
      ...getState(next),
      canUndo: canUndo(history) || bytesChanged || annotationsChanged,
      canRedo: false,
    };
  }

  async function exportStudioForTools(): Promise<PdfExportSummary> {
    requireEditMode();
    if (!opened || !measure) throw new ToolError(s.agentBusy);
    const live = liveStudio.current;
    const sourceFile = live?.file ?? workingFile;
    const list = live?.annotations ?? history.present;
    const doc = await buildStudioDoc();
    setProblem(null);
    setProgress({ label: s.saveWriting });
    try {
      const source = await readFileBytes(sourceFile);
      const result = await bake(
        source,
        list,
        sourceFile,
        opened,
        measure,
        new AbortController().signal,
        (p) => setProgress(p),
      );
      if (result.redacted > 0) setSavedNote(s.redactedPages(result.redacted));
      else if (result.imageRuns > 0) setSavedNote(s.imageRuns(result.imageRuns));
      else if (result.reduced) setSavedNote(s.reducedPages(result.reduced.count, result.reduced.dpi));
      else if (result.hadDigitalSignature) setSavedNote(s.hadDigitalSignature);
      else setSavedNote(null);
      const name = editedName(file.name);
      downloadBlob(bytesToBlob(result.bytes, 'application/pdf'), name);
      setSavedName(name);
      setSaid(s.savedStatus(name));
      return {
        name,
        type: 'application/pdf',
        size: result.bytes.byteLength,
        pageCount: doc.pages.length,
        edits: result.edits,
      };
    } catch (error) {
      setProblem(error);
      throw error;
    } finally {
      setProgress(null);
    }
  }

  function syncRotations(bytes: Uint8Array<ArrayBuffer>): void {
    void ops.run((api) => api.pageInfos(bytes)).then(
      (infos) => setPageRotations(rotationsOf(infos)),
      () => undefined,
    );
  }

  function applyBytes(bytes: Uint8Array<ArrayBuffer>, message: string, after?: () => void): void {
    const nextFile = new File([bytes], file.name, { type: 'application/pdf' });
    setWorkingFile(nextFile);
    setPageSizes({});
    syncRotations(bytes);
    setBaseChanges((before) => before + 1);
    setSavedName(null);
    setSavedNote(null);
    if (after) after();
    setSaid(message);
  }

  async function rotatePage(pageNumber: number, direction: -1 | 1): Promise<void> {
    if (!opened || running) return;
    const turn: 90 | 270 = direction > 0 ? 90 : 270;
    const bytes = await withProgress(s.saveWriting, async (signal) => {
      const source = await readCurrentBytes();
      return ops.run((api) => api.rotate(source, pageNumber - 1, turn), signal);
    });
    if (!bytes) return;
    applyBytes(bytes, s.pageRotated);
  }

  async function insertBlank(): Promise<void> {
    if (!opened || running) return;
    const after = current;
    const size = pageSizes[after] ?? A4;
    const plan = insertBlankPlan(pageCount, after, size);
    const bytes = await withProgress(s.saveWriting, async (signal) => {
      const source = await readCurrentBytes();
      return ops.run((api) => api.writePlan(source, file.name, plan), signal);
    });
    if (!bytes) return;
    applyBytes(bytes, s.blankInserted(after + 1), () => {
      updateHistory((before) => ({
        ...before,
        present: insertBlankAnnotations(before.present, after),
      }));
      setSelected(null);
      setEditing(null);
      setPage(after + 1);
    });
  }

  async function deletePage(pageNumber: number): Promise<void> {
    if (!opened || running) return;
    if (pageCount <= 1) {
      setProblem(new ToolError(s.onlyPage));
      return;
    }
    const plan = deletePagePlan(pageCount, pageNumber);
    const bytes = await withProgress(s.saveWriting, async (signal) => {
      const source = await readCurrentBytes();
      return ops.run((api) => api.writePlan(source, file.name, plan), signal);
    });
    if (!bytes) return;
    applyBytes(bytes, s.pageDeleted(pageNumber), () => {
      updateHistory((before) => ({
        ...before,
        present: deletePageAnnotations(before.present, pageNumber),
      }));
      setSelected(null);
      setEditing(null);
      setPage(Math.min(pageNumber, pageCount - 1));
    });
  }

  async function duplicatePage(): Promise<void> {
    if (!opened || running) return;
    const at = current;
    const plan = duplicatePagePlan(pageCount, at);
    const bytes = await withProgress(s.saveWriting, async (signal) => {
      const source = await readCurrentBytes();
      return ops.run((api) => api.writePlan(source, file.name, plan), signal);
    });
    if (!bytes) return;
    const copied = duplicatePageAnnotations(annotations, at, minted.current);
    minted.current = copied.minted;
    applyBytes(bytes, s.pageDuplicated(at), () => {
      updateHistory((before) => ({
        ...before,
        present: copied.annotations,
      }));
      setSelected(null);
      setEditing(null);
      setPage(at + 1);
    });
  }

  async function moveCurrentPage(direction: -1 | 1): Promise<void> {
    if (!opened || running) return;
    const from = current;
    const to = from + direction;
    if (to < 1 || to > pageCount) return;
    const plan = movePagePlan(pageCount, from, to);
    const bytes = await withProgress(s.saveWriting, async (signal) => {
      const source = await readCurrentBytes();
      return ops.run((api) => api.writePlan(source, file.name, plan), signal);
    });
    if (!bytes) return;
    applyBytes(bytes, s.pageMoved(from, to), () => {
      updateHistory((before) => ({
        ...before,
        present: swapPageAnnotations(before.present, from, to),
      }));
      setSelected(null);
      setEditing(null);
      setPage(to);
    });
  }

  async function applyCrop(): Promise<void> {
    if (!opened || running) return;
    const sides = cropSidesToPoints(crop);
    if (sides.top + sides.right + sides.bottom + sides.left <= 0) return;
    const indices = cropAll
      ? Array.from({ length: pageCount }, (_, index) => index)
      : [current - 1];
    const bytes = await withProgress(s.saveWriting, async (signal) => {
      const source = await readCurrentBytes();
      return ops.run((api) => api.crop(source, sides, indices), signal);
    });
    if (!bytes) return;
    applyBytes(bytes, cropAll ? s.cropAppliedAll(pageCount) : s.cropApplied);
  }

  async function addPagesFromPdf(other: File): Promise<void> {
    if (running) return;
    if (mode === 'organize') {
      desk.addFiles([other]);
      return;
    }
    const result = await withProgress(s.saveWriting, async (signal) => {
      const source = await readCurrentBytes();
      const buffer = await other.arrayBuffer();
      return ops.run((api) => api.appendPdf(source, new Uint8Array(buffer)), signal);
    });
    if (!result) return;
    applyBytes(result.bytes, s.pagesAdded(result.added));
  }

  async function bakeOrganize(): Promise<File | null> {
    if (!opened || !measure) return null;
    if (opened.protection !== 'none') {
      setProblem(new ToolError(s.organizeUnsupported));
      return null;
    }
    if (annotations.length === 0) return workingFile;
    return withProgress(s.saveWriting, async (signal) => {
      setProgress({ label: s.saveWriting });
      const source = await readCurrentBytes();
      const result = await bake(
        source,
        annotations,
        workingFile,
        opened,
        measure,
        signal,
        setProgress,
      );
      if (signal.aborted) return null;
      const nextFile = new File([result.bytes], file.name, { type: 'application/pdf' });
      setWorkingFile(nextFile);
      setBaseChanges((before) => before + result.edits);
      resetHistory();
      setSelected(null);
      setEditing(null);
      setPageSizes({});
      return nextFile;
    });
  }

  async function enterOrganize(): Promise<void> {
    if (mode === 'organize' || running) return;
    if (!ready) return;
    doneEditing('blur');
    const next = await bakeOrganize();
    if (!next) return;
    setMode('organize');
    desk.reset();
    desk.addFiles([next]);
  }

  async function flushOrganize(signal: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
    const live = livePages(desk.list);
    if (live.length === 0) throw new ToolError(s.onlyPage);
    if (organizeChangeCount(desk.list) === 0) return readCurrentBytes();
    setProgress({ label: s.organizing });
    const blobs = await desk.write([planPages(live)], { signal });
    const blob = blobs[0];
    if (!blob) throw new ToolError(s.onlyPage);
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function leaveOrganize(): Promise<void> {
    if (mode !== 'organize' || running) return;
    const changed = organizeChangeCount(desk.list);

    const bytes = await withProgress(s.organizing, async (signal) =>
      changed > 0 ? flushOrganize(signal) : readCurrentBytes(),
    );
    if (!bytes) return;
    if (changed > 0) {
      setBaseChanges((before) => before + changed);
      setWorkingFile(new File([bytes], file.name, { type: 'application/pdf' }));
      setPageSizes({});
      syncRotations(bytes);
      setPage(1);
    }
    desk.reset();
    setMode('edit');
  }

  async function exportPdf(): Promise<void> {
    if (running) return;
    if (!opened && mode === 'edit') return;
    if (!measure && mode === 'edit') return;
    doneEditing('blur');
    const bytes = await withProgress(s.saveReading, async (signal) => {
      if (mode === 'organize') return flushOrganize(signal);
      const source = await readCurrentBytes();
      if (!opened || !measure) return source;
      const result = await bake(
        source,
        annotations,
        workingFile,
        opened,
        measure,
        signal,
        setProgress,
      );
      if (signal.aborted) return null;
      if (result.redacted > 0) setSavedNote(s.redactedPages(result.redacted));
      else if (result.imageRuns > 0) setSavedNote(s.imageRuns(result.imageRuns));
      else if (result.reduced) setSavedNote(s.reducedPages(result.reduced.count, result.reduced.dpi));
      else if (result.hadDigitalSignature) setSavedNote(s.hadDigitalSignature);
      else setSavedNote(null);
      return result.bytes;
    });
    if (!bytes) return;
    const name = editedName(file.name);
    downloadBlob(bytesToBlob(bytes, 'application/pdf'), name);
    setSavedName(name);
    setSaid(s.savedStatus(name));
  }

  async function applyHeaderFooter(options: HeaderOptions): Promise<void> {
    if (running) throw new ToolError(s.agentBusy);
    const source = await readCurrentBytes();
    const bytes = await ops.run((api) => api.headerFooter(source, file.name, options));
    applyBytes(bytes, s.hfApplied);
  }

  async function applyWatermark(options: WatermarkOptions): Promise<void> {
    if (running) throw new ToolError(s.agentBusy);
    const source = await readCurrentBytes();
    const bytes = await ops.run((api) => api.watermark(source, file.name, options));
    applyBytes(bytes, s.wmApplied);
  }

  async function loadMeta(): Promise<LoadedInfo> {
    const source = await readCurrentBytes();
    return ops.run((api) => api.metaInfo(source));
  }

  async function saveMeta(
    info: LoadedInfo,
    values: InfoValues,
    options: MetadataOptions,
  ): Promise<void> {
    if (running) throw new ToolError(s.agentBusy);
    const source = await readCurrentBytes();
    const bytes = await ops.run((api) =>
      api.metaWrite(source, file.name, info.values, values, options),
    );
    applyBytes(bytes, s.metaApplied);
  }

  async function runSearch(): Promise<void> {
    if (!opened || searching) return;
    const needle = query.trim().toLowerCase();
    if (!needle) {
      setSearchResult(s.searchEmpty);
      return;
    }
    setSearching(true);
    setSearchResult('');
    try {
      for (let number = 1; number <= pageCount; number += 1) {
        const pdfPage = await opened.pdf.getPage(number);
        try {
          const content = await pdfPage.getTextContent();
          const text = content.items
            .flatMap((item) => ('str' in item ? [item.str] : []))
            .join(' ')
            .replaceAll(/\s+/g, ' ')
            .toLowerCase();
          if (text.includes(needle)) {
            goTo(number);
            setSearchResult(s.searchFound(number));
            return;
          }
        } finally {
          pdfPage.cleanup();
        }
      }
      setSearchResult(s.searchNotFound);
    } catch {
      setSearchResult(s.searchFailed);
    } finally {
      setSearching(false);
    }
  }

  function deleteSelectedAnnotation(): void {
    if (selected) remove(selected);
  }

  function deleteOrganizeSelection(): void {
    if (desk.list.selected.size === 0) return;
    desk.apply((list) => removeEntries(list, list.selected));
    setSaid(s.pageDeleted(desk.list.selected.size));
  }

  function editSelectedText(): void {
    if (target?.kind === 'text') startEditing(target.id);
    else {
      chooseTool('text');
      setSaid(s.toolEditTextLong);
    }
  }

  useWindowEvent('keydown', (event) => {
    if (event.defaultPrevented) return;
    if (document.querySelector('dialog[open]')) return;
    const element = event.target instanceof Element ? event.target : null;
    const inControl = element?.closest('input, textarea, select, [contenteditable="true"]') !== null;
    const command = event.metaKey || event.ctrlKey;
    if (command && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === 'z' || key === 'y') {
        if (inControl || mode === 'organize') return;
        event.preventDefault();
        stepHistory(key === 'y' || event.shiftKey ? redo : undo);
        return;
      }
      if (key === 'f') {
        if (mode !== 'edit') return;
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (key === 's') {
        event.preventDefault();
        if (!running) void exportPdf();
        return;
      }
      if (mode !== 'edit') return;
      if (key === '=' || key === '+') {
        event.preventDefault();
        zoomBy(1);
      } else if (key === '-') {
        event.preventDefault();
        zoomBy(-1);
      } else if (key === '0') {
        event.preventDefault();
        setZoom('fit');
      }
      return;
    }
    if (inControl) return;
    if (event.key === 'Escape') {
      if (searchOpen) {
        setSearchOpen(false);
        return;
      }
      if (selected) {
        setSelected(null);
        setSaid(s.hintSelect);
        return;
      }
      if (editing === null && mode === 'edit' && values.tool !== 'select') {
        chooseTool('select');
      }
      return;
    }
    if (mode !== 'edit') return;
    if (event.key === 'PageUp') {
      event.preventDefault();
      goTo(current - 1);
      return;
    }
    if (event.key === 'PageDown') {
      event.preventDefault();
      goTo(current + 1);
      return;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && selected) {
      event.preventDefault();
      deleteSelectedAnnotation();
      return;
    }
    if (!event.altKey && !event.shiftKey) {
      const picked = shortcutTool(event.key.toLowerCase());
      if (picked) {
        event.preventDefault();
        chooseTool(picked.tool, picked.shape);
      }
    }
  });

  const zoomLabel = s.statusZoom(percent);
  const toolLabel = toolName(values);
  const visiblePages =
    viewMode === 'single'
      ? [current]
      : Array.from({ length: pageCount }, (_, index) => index + 1);

  const changeLabel = changes === 0 ? s.noChanges : s.changes(changes);

  const menus: MenuGroup[] = [
    {
      label: s.menuFile,
      actions: [
        {
          label: s.fileOpenAnother,
          onSelect: () => openInput.current?.click(),
          disabled: running,
        },
        {
          label: s.fileAddPages,
          onSelect: () => addPagesInput.current?.click(),
          disabled: running,
        },
        {
          label: s.fileExport,
          shortcut: 'Ctrl+S',
          onSelect: () => void exportPdf(),
          disabled: running || (mode === 'edit' && !ready),
        },
        {
          label: s.fileProperties,
          onSelect: () => setDialog('metadata'),
          disabled: running || !opened,
        },
      ],
    },
    {
      label: s.menuEdit,
      actions: [
        {
          label: s.undo,
          shortcut: 'Ctrl+Z',
          onSelect: undoAction,
          disabled: mode === 'organize' ? !desk.canUndo : !canUndo(history) || running,
        },
        {
          label: s.redo,
          shortcut: 'Ctrl+Shift+Z',
          onSelect: redoAction,
          disabled: mode === 'organize' ? !desk.canRedo : !canRedo(history) || running,
        },
        {
          label: s.editSelectAll,
          shortcut: 'Ctrl+A',
          onSelect: () => {
            if (mode === 'organize') {
              desk.apply((list) => selectAll(list, 'live'));
              return;
            }
            const field = document.querySelector<HTMLTextAreaElement>('[data-text-field]');
            field?.select();
          },
          disabled: mode === 'edit' && editing === null,
        },
        {
          label: mode === 'organize' ? s.editDeletePages : s.editDeleteEdit,
          shortcut: 'Del',
          onSelect: () => {
            if (mode === 'organize') deleteOrganizeSelection();
            else deleteSelectedAnnotation();
          },
          disabled:
            mode === 'organize'
              ? desk.list.selected.size === 0
              : selected === null || running,
        },
      ],
    },
    {
      label: s.menuView,
      actions: [
        {
          label: s.viewZoomIn,
          shortcut: 'Ctrl++',
          onSelect: () => zoomBy(1),
          disabled: mode !== 'edit' || percent >= (ZOOM_STEPS.at(-1) ?? 400),
        },
        {
          label: s.viewZoomOut,
          shortcut: 'Ctrl+-',
          onSelect: () => zoomBy(-1),
          disabled: mode !== 'edit' || percent <= (ZOOM_STEPS[0] ?? 50),
        },
        {
          label: s.viewFitWidth,
          shortcut: 'Ctrl+0',
          onSelect: () => setZoom('fit'),
          checked: zoom === 'fit',
          disabled: mode !== 'edit',
        },
        {
          label: s.viewFitPage,
          onSelect: () => setZoom('page'),
          checked: zoom === 'page',
          disabled: mode !== 'edit',
        },
        {
          label: s.viewSingle,
          onSelect: () => setViewMode('single'),
          checked: viewMode === 'single',
          disabled: mode !== 'edit',
        },
        {
          label: s.viewContinuous,
          onSelect: () => setViewMode('continuous'),
          checked: viewMode === 'continuous',
          disabled: mode !== 'edit',
        },
      ],
    },
    {
      label: s.menuPage,
      actions: [
        {
          label: s.pageRotateLeft,
          onSelect: () => void rotatePage(current, -1),
          disabled: !ready || running || mode !== 'edit',
        },
        {
          label: s.pageRotateRight,
          onSelect: () => void rotatePage(current, 1),
          disabled: !ready || running || mode !== 'edit',
        },
        {
          label: s.pageInsertBlank,
          onSelect: () => void insertBlank(),
          disabled: !ready || running || mode !== 'edit',
        },
        {
          label: s.pageDuplicate,
          onSelect: () => void duplicatePage(),
          disabled: !ready || running || mode !== 'edit',
        },
        {
          label: s.pageMoveUp,
          onSelect: () => void moveCurrentPage(-1),
          disabled: !ready || running || mode !== 'edit' || current <= 1,
        },
        {
          label: s.pageMoveDown,
          onSelect: () => void moveCurrentPage(1),
          disabled: !ready || running || mode !== 'edit' || current >= pageCount,
        },
        {
          label: s.pageDelete,
          onSelect: () => void deletePage(current),
          disabled: !ready || running || mode !== 'edit' || pageCount <= 1,
        },
        {
          label: s.pageCropBox,
          onSelect: () => {
            document.getElementById('crop-top')?.focus();
          },
          disabled: mode !== 'edit' || !ready || running,
        },
      ],
    },
    {
      label: s.menuHelp,
      actions: [{ label: s.helpTitle, onSelect: () => setDialog('help') }],
    },
  ];

  return (
    <section
      ref={root}
      aria-label={s.documentTitle}
      data-editor=""
      className="relative flex h-full min-h-[560px] min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-lift lg:h-[calc(100dvh-var(--topbar-h)-7.75rem)] lg:flex-none"
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-surface px-2 py-1.5">
        <MenuBar label={s.menuBarLabel} menus={menus} />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink" title={file.name}>
          {file.name}
        </span>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-0.5 max-lg:basis-full">
          <IconButton
            label={s.undo}
            icon={<Undo2 aria-hidden="true" />}
            aria-keyshortcuts="Control+Z Meta+Z"
            disabled={mode === 'organize' ? !desk.canUndo : !canUndo(history) || running}
            onClick={undoAction}
          />
          <IconButton
            label={s.redo}
            icon={<Redo2 aria-hidden="true" />}
            aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z"
            disabled={mode === 'organize' ? !desk.canRedo : !canRedo(history) || running}
            onClick={redoAction}
          />
          <IconButton
            label={s.zoomOut}
            icon={<ZoomOut aria-hidden="true" />}
            disabled={mode !== 'edit' || !ready}
            onClick={() => zoomBy(-1)}
          />
          <button
            type="button"
            data-zoom=""
            aria-label={s.zoomLabel}
            title={s.zoomLabel}
            className="h-8 min-w-11 rounded-md px-1.5 font-mono text-2xs text-ink-soft tabular hover:bg-sunken hover:text-ink disabled:opacity-50 max-sm:min-h-11 pointer-coarse:min-h-11"
            disabled={mode !== 'edit' || !ready}
            onClick={() => setZoom('fit')}
          >
            {zoomLabel}
          </button>
          <IconButton
            label={s.zoomIn}
            icon={<ZoomIn aria-hidden="true" />}
            disabled={mode !== 'edit' || !ready}
            onClick={() => zoomBy(1)}
          />
          <IconButton
            label={s.search}
            icon={<Search aria-hidden="true" />}
            aria-expanded={searchOpen}
            disabled={mode !== 'edit' || !ready}
            onClick={() => setSearchOpen((open) => !open)}
          />
          <IconButton
            label={s.helpTitle}
            icon={<CircleHelp aria-hidden="true" />}
            onClick={() => setDialog('help')}
          />
          <Button
            variant="primary"
            size="sm"
            icon={<Download aria-hidden="true" />}
            disabled={running || (mode === 'edit' && !ready)}
            onClick={() => void exportPdf()}
          >
            {running ? s.exporting : s.exportPdf}
          </Button>
        </div>
      </header>

      {searchOpen ? (
        <div
          role="dialog"
          aria-label={s.search}
          className="absolute top-12 right-2 z-50 flex w-80 max-w-[calc(100%-1rem)] flex-col gap-2 rounded-lg border border-line bg-surface p-3 shadow-lift"
        >
          <form
            className="flex items-end gap-1"
            onSubmit={(event) => {
              event.preventDefault();
              void runSearch();
            }}
          >
            <TextInput
              hideLabel
              autoFocus
              label={s.searchPlaceholder}
              placeholder={s.searchPlaceholder}
              value={query}
              onChange={setQuery}
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="primary" size="sm" disabled={searching}>
              {s.searchGo}
            </Button>
            <IconButton
              label={s.searchClose}
              icon={<X aria-hidden="true" />}
              onClick={() => setSearchOpen(false)}
            />
          </form>
          {searchResult ? (
            <p role="status" className="text-xs text-ink-soft">
              {searchResult}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-sunken/60 px-2 py-1.5">
        <div
          role="group"
          aria-label={s.modeLabel}
          className="flex shrink-0 items-center gap-0.5 rounded-md border border-line bg-surface p-0.5"
        >
          <button
            type="button"
            aria-pressed={mode === 'edit'}
            disabled={running}
            onClick={() => {
              if (mode === 'organize') void leaveOrganize();
            }}
            className={mode === 'edit'
              ? 'h-7 rounded-[5px] bg-accent-soft px-2.5 text-[13px] font-medium text-accent-text max-sm:min-h-10 pointer-coarse:min-h-10'
              : 'h-7 rounded-[5px] px-2.5 text-[13px] font-medium text-ink-soft hover:text-ink max-sm:min-h-10 pointer-coarse:min-h-10'}
          >
            {s.modeEdit}
          </button>
          <button
            type="button"
            aria-pressed={mode === 'organize'}
            disabled={running || !ready}
            onClick={() => {
              if (mode === 'edit') void enterOrganize();
            }}
            className={mode === 'organize'
              ? 'h-7 rounded-[5px] bg-accent-soft px-2.5 text-[13px] font-medium text-accent-text max-sm:min-h-10 pointer-coarse:min-h-10'
              : 'h-7 rounded-[5px] px-2.5 text-[13px] font-medium text-ink-soft hover:text-ink max-sm:min-h-10 pointer-coarse:min-h-10'}
          >
            {s.modeOrganize}
          </button>
        </div>
        <div
          role="group"
          aria-label={s.toolsLabel}
          className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto scrollbar-slim"
        >
          {TOOLS.map((item) => {
            const active = mode === 'edit' && toolActive(item, values);
            return (
              <IconButton
                key={item.id}
                label={item.label}
                icon={item.icon}
                variant={active ? 'secondary' : 'ghost'}
                aria-pressed={active}
                data-tool-button={item.id}
                disabled={running || mode !== 'edit'}
                onClick={() => {
                  if (item.action === 'editText') editSelectedText();
                  else if (item.tool) chooseTool(item.tool, item.shape);
                }}
                className={active ? 'border border-accent-line text-accent-text' : 'border border-transparent'}
              />
            );
          })}
          <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-line" />
          <IconButton
            label={REDACT_TOOL.label}
            icon={REDACT_TOOL.icon}
            variant={mode === 'edit' && toolActive(REDACT_TOOL, values) ? 'secondary' : 'ghost'}
            aria-pressed={mode === 'edit' && toolActive(REDACT_TOOL, values)}
            data-tool-button="redact"
            disabled={running || mode !== 'edit'}
            onClick={() => chooseTool('redact')}
            className={
              mode === 'edit' && toolActive(REDACT_TOOL, values)
                ? 'border border-accent-line text-accent-text'
                : 'border border-transparent'
            }
          />
          <IconButton
            label={s.toolAddImageLong}
            icon={<ImageIcon aria-hidden="true" />}
            variant="ghost"
            data-tool-button="add-image"
            disabled={running || mode !== 'edit'}
            onClick={() => imageInput.current?.click()}
            className="border border-transparent"
          />
          <IconButton
            label={s.toolAddSignatureLong}
            icon={<PenTool aria-hidden="true" />}
            variant="ghost"
            data-tool-button="add-signature"
            disabled={running || mode !== 'edit'}
            onClick={() => setDialog('signature')}
            className="border border-transparent"
          />
        </div>
      </div>

      {refusal || warning || problem || savedNote ? (
        <div className="flex flex-col gap-2 px-3 pt-2">
          {refusal ? <ErrorNotice error={refusal} /> : null}
          {warning ? <Notice tone="warn">{warning}</Notice> : null}
          {problem ? <ErrorNotice error={problem} /> : null}
          {savedNote ? (
            <Notice tone="info" role="status">
              {savedNote}
            </Notice>
          ) : null}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {mode === 'organize' ? (
          <main className="min-h-[24rem] min-w-0 flex-1 overflow-y-auto bg-sunken/30 p-3">
            {desk.sources.length === 0 ? (
              <p role="status" className="flex items-center gap-2 p-4 text-sm text-ink-soft">
                <Spinner />
                {s.organizeLoading}
              </p>
            ) : (
              <PageWorkspace
                desk={desk}
                features={ORGANIZE_FEATURES}
                announce={setSaid}
                onFiles={(files) => {
                  if (files[0]) desk.addFiles([files[0]]);
                }}
                accept={runtime?.files?.accept}
                onReset={() => {
                  desk.reset();
                  desk.addFiles([workingFile]);
                }}
                notices={null}
              />
            )}
          </main>
        ) : opened && measure ? (
          <>
            <Thumbnails
              pdf={opened.pdf}
              pageCount={pageCount}
              current={current}
              disabled={running}
              annotations={annotations}
              measure={measure}
              revisions={edit.revisions}
              rotations={pageRotations}
              pageSizes={pageSizes}
              onChangePage={goTo}
              onRotate={(pageNumber, direction) => void rotatePage(pageNumber, direction)}
              onDelete={(pageNumber) => void deletePage(pageNumber)}
              onInsertBlank={() => void insertBlank()}
              onAddPages={(other) => void addPagesFromPdf(other)}
            />
            <main className="flex min-h-[20rem] min-w-0 flex-1 flex-col lg:min-h-0">
              {flattening ? (
                <div className="px-3 py-2">
                  <Notice tone="warn">
                    <p>{s.flattenedNotice}</p>
                    <p className="mt-1">{s.flattenedHelp}</p>
                  </Notice>
                </div>
              ) : null}
              <div
                ref={scroller}
                className="min-h-0 flex-1 overflow-auto scrollbar-slim bg-[radial-gradient(var(--color-line)_1px,transparent_1px)] bg-sunken/50 bg-[size:16px_16px] p-4"
              >
                {room.width > 0 ? (
                  <div className="mx-auto flex w-full flex-col items-center gap-6">
                    {visiblePages.map((pageNumber) => {
                      const size = pageSizes[pageNumber];
                      const shown = size ?? null;
                      const width = pageWidth(zoom, shown ?? A4, room.width, room.height);
                      const scale = shown ? (width - 2) / shown.width : 1;
                      const here = annotations.filter((item) => item.page === pageNumber);
                      const marks: StageMark[] = here.map((item) => {
                        const ratio =
                          (item.kind === 'image' || item.kind === 'signature') && shown
                            ? fractionRatio(
                                { width: item.pixelWidth, height: item.pixelHeight },
                                shown,
                              )
                            : undefined;
                        return {
                          id: item.id,
                          mark: item.mark,
                          label: labels.get(item.id) ?? '',
                          ratio,
                          handles:
                            item.kind === 'highlight' ||
                            item.kind === 'whiteout' ||
                            item.kind === 'redact' ||
                            item.kind === 'rect' ||
                            item.kind === 'ellipse'
                              ? 'all'
                              : 'corners',
                        };
                      });
                      const noteHere =
                        typingNote && typingNote.page === pageNumber ? typingNote : null;
                      return (
                        <div
                          key={pageNumber}
                          data-page-number={pageNumber}
                          role="presentation"
                          className="relative mx-auto"
                          style={{ width }}
                          onPointerDownCapture={(event) => {
                            setPage(pageNumber);
                            const id = markIdOf(event.target);
                            press.current = id
                              ? { id, wasSelected: selected === id, x: event.clientX, y: event.clientY }
                              : null;
                          }}
                          onPointerUp={(event) => {
                            const start = press.current;
                            press.current = null;
                            const id = markIdOf(event.target);
                            if (
                              !id ||
                              (event.target instanceof Element && event.target.closest('textarea'))
                            ) {
                              return;
                            }
                            event.currentTarget
                              .querySelector<HTMLElement>(code`[data-stage-mark="${id}"] button`)
                              ?.focus({ preventScroll: true });
                            const still =
                              start?.id === id &&
                              Math.hypot(event.clientX - start.x, event.clientY - start.y) < TAP_SLOP;
                            const hit = here.find((item) => item.id === id);
                            if (still && start?.wasSelected && hit?.kind === 'text') {
                              startEditing(id);
                            }
                          }}
                          onDoubleClick={(event) => {
                            const id = markIdOf(event.target);
                            const item = here.find((each) => each.id === id);
                            if (item?.kind === 'text' && editing !== item.id) startEditing(item.id);
                          }}
                          onKeyDown={(event) => {
                            if (event.key !== 'Enter' || event.defaultPrevented) return;
                            const id = markIdOf(event.target);
                            const item = here.find((each) => each.id === id);
                            if (item?.kind !== 'text') return;
                            event.preventDefault();
                            startEditing(item.id);
                          }}
                        >
                          <PdfStage
                            pdf={opened.pdf}
                            pageNumber={pageNumber}
                            label={s.pageLabel(pageNumber, pageCount)}
                            marks={marks}
                            selected={selected}
                            onSelect={(id) => {
                              if (id) setPage(pageNumber);
                              setSelected(id);
                            }}
                            onChange={moved}
                            onRemove={remove}
                            onShown={(nextSize) => setPageSize(pageNumber, nextSize)}
                            onError={setProblem}
                            renderMark={(item, active) => {
                              const edit = here.find((each) => each.id === item.id);
                              if (!edit || !shown) return null;
                              if (edit.kind === 'text' && editing === edit.id) return null;
                              return (
                                <>
                                  <Artwork
                                    items={drawingFor(edit, shown, measure)}
                                    view={markToBox(edit.mark, shown)}
                                  />
                                  {edit.kind === 'whiteout' && !active ? (
                                    <span
                                      className="absolute inset-0 block"
                                      style={{ outline: code`1px dashed rgba(17, 17, 17, 0.28)` }}
                                    />
                                  ) : null}
                                </>
                              );
                            }}
                          />
                          {toolKind && shown && !running && values.tool !== 'select' ? (
                            <DrawLayer
                              key={`${toolKind}-${pageNumber}`}
                              kind={toolKind}
                              options={values}
                              shown={shown}
                              measure={measure}
                              level={values.tool === 'underline' || values.tool === 'strikethrough'}
                              onTap={(point) => tapText(pageNumber, point)}
                              onDone={(draft) =>
                                addOnPage(
                                  pageNumber,
                                  draft,
                                  values.tool === 'highlight' || values.tool === 'draw'
                                    ? 'keep'
                                    : 'select',
                                )
                              }
                            />
                          ) : null}
                          {noteHere && shown ? (
                            <div className="pointer-events-none absolute inset-px overflow-hidden">
                              <div
                                className="absolute"
                                style={{
                                  left: code`${noteHere.mark.x * 100}%`,
                                  top: code`${noteHere.mark.y * 100}%`,
                                }}
                              >
                                <TextField
                                  note={noteHere}
                                  label={labels.get(noteHere.id) ?? ''}
                                  scale={scale}
                                  room={textRoom(noteHere, shown)}
                                  onText={(text) => typed(noteHere.id, text)}
                                  onDone={doneEditing}
                                />
                              </div>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </main>
            <Inspector
              page={current}
              pageCount={pageCount}
              shown={pageSizes[current] ?? null}
              crop={crop}
              onCropChange={setCrop}
              cropAll={cropAll}
              onCropAllChange={setCropAll}
              onApplyCrop={() => void applyCrop()}
              onRotate={(direction) => void rotatePage(current, direction)}
              busy={running}
              onOpenHeaderFooter={() => setDialog('headerFooter')}
              onOpenWatermark={() => setDialog('watermark')}
              onOpenProperties={() => setDialog('metadata')}
            >
              {target || toolKind ? (
                <section aria-labelledby="inspector-options-title">
                  <h3 id="inspector-options-title" className="label-caps mb-2">
                    {target ? s.inspectorSelection : s.inspectorToolOptions}
                  </h3>
                  <OptionsBar
                    kind={target?.kind ?? toolKind}
                    values={effective}
                    onStyle={style}
                    selected={target ? (labels.get(target.id) ?? null) : null}
                    disabled={running || !currentShown}
                    onAdd={addDefault}
                    onEditText={() => target && startEditing(target.id)}
                    onRemove={() => target && remove(target.id)}
                    className="min-h-0 border-0! bg-transparent! p-0! lg:border-0!"
                  />
                </section>
              ) : null}
            </Inspector>
          </>
        ) : (
          <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            {state.status === 'opening' ? <ProgressBar value={null} label={s.opening} /> : null}
            {state.status === 'failed' ? <ErrorNotice error={state.error} /> : null}
            {state.status === 'locked' ? (
              <PasswordPrompt
                name={file.name}
                note={s.protectedNote}
                wrongPassword={state.wrongPassword}
                trying={state.trying}
                onSubmit={unlock}
              />
            ) : null}
            {opened && !measure && !problem ? (
              <ProgressBar value={null} label={s.loadingFonts} />
            ) : null}
          </main>
        )}
      </div>

      <footer className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 border-t border-line bg-surface px-3 py-1 font-mono text-2xs text-ink-faint tabular">
        <div className="flex items-center gap-0.5">
          <IconButton
            label={s.previousPage}
            icon={<ChevronLeft aria-hidden="true" />}
            disabled={mode !== 'edit' || current <= 1}
            onClick={() => goTo(current - 1)}
            className="size-6 [&>svg]:size-3.5"
          />
          <span role="status" data-page-indicator="" className="min-w-16 text-center text-ink-soft">
            {s.statusPage(current, pageCount)}
          </span>
          <IconButton
            label={s.nextPage}
            icon={<ChevronRight aria-hidden="true" />}
            disabled={mode !== 'edit' || current >= pageCount}
            onClick={() => goTo(current + 1)}
            className="size-6 [&>svg]:size-3.5"
          />
        </div>
        <span data-zoom-status="">{zoomLabel}</span>
        <span className="truncate max-sm:hidden">{s.statusTool(toolLabel)}</span>
        <span className="ml-auto flex items-center gap-2">
          {progress ? (
            <span className="flex items-center gap-1.5 text-ink-soft">
              <Spinner />
              {progress.label}
              <button
                type="button"
                onClick={cancel}
                className="underline hover:text-ink"
              >
                {s.cancelAction}
              </button>
            </span>
          ) : null}
          {savedName && !progress ? (
            <span className="max-sm:hidden">{s.savedStatus(savedName)}</span>
          ) : null}
          <span data-summary="" className={changes > 0 ? 'text-ink-soft' : undefined}>
            {changeLabel}
          </span>
        </span>
        <span role="status" className="sr-only">
          {said}
        </span>
      </footer>

      <input
        ref={openInput}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        aria-label={s.fileOpenAnother}
        tabIndex={-1}
        onChange={(event) => {
          const next = event.target.files?.[0];
          event.target.value = '';
          if (next) onChooseFiles([next]);
        }}
      />
      <input
        ref={addPagesInput}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        aria-label={s.fileAddPages}
        tabIndex={-1}
        onChange={(event) => {
          const next = event.target.files?.[0];
          event.target.value = '';
          if (next) void addPagesFromPdf(next);
        }}
      />
      <input
        ref={imageInput}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label={s.toolAddImageLong}
        tabIndex={-1}
        onChange={(event) => {
          const next = event.target.files?.[0];
          event.target.value = '';
          if (next) void placeImageFile(next);
        }}
      />

      {dialog === 'help' ? <HelpDialog onClose={() => setDialog(null)} /> : null}
      {dialog === 'signature' ? (
        <SignatureDialog onClose={() => setDialog(null)} onApply={addSignature} />
      ) : null}
      {dialog === 'headerFooter' ? (
        <HeaderFooterDialog
          onClose={() => setDialog(null)}
          onApply={applyHeaderFooter}
        />
      ) : null}
      {dialog === 'watermark' ? (
        <WatermarkDialog onClose={() => setDialog(null)} onApply={applyWatermark} />
      ) : null}
      {dialog === 'metadata' ? (
        <MetadataDialog
          load={loadMeta}
          onClose={() => setDialog(null)}
          onSave={saveMeta}
        />
      ) : null}
    </section>
  );
}


