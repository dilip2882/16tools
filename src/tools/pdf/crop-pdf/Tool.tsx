'use client';

import { Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Sides } from '@/engines/pdf-page-geometry';
import { cx } from '@/lib/cx';
import { isAbortError, ToolError } from '@/lib/errors';
import { bytesToBlob, readBytes, releaseCanvas, type OutputFile } from '@/lib/files';
import { limitStrings } from '@/strings/limits';
import {
  Button,
  Card,
  Dropzone,
  ErrorNotice,
  LazyResultBar,
  Notice,
  NumberInput,
  preloadResultBar,
  ProgressBar,
  Segmented,
  Slider,
  TextInput,
  Toggle,
  ToolLayout,
  useFieldValues,
  useInputLimits,
  useRunShortcut,
  useToolRuntime,
  useUnmount,
  type ResultBarStatus,
} from '@/ui';
import {
  PagePlacer,
  PlaceLayout,
  clampRect,
  type PageInfo,
  type Rect,
} from '@/ui/pdf-place';
import { drawPage, usePdfFile } from '@/ui/pdf-stage';
import {
  MIN_CROP_SIDE,
  contentBounds,
  cropPdf,
  paddingPoints,
  pageTrims,
  planBatch,
  pointsFromUnit,
  scanScale,
  sidesFromRect,
  sidesInPoints,
  trimsForPages,
  trimsForScans,
  trimsFromBounds,
  unitFromPoints,
  type CropRequest,
  type PageScan,
} from './logic';
import { fields, type Options } from './options';
import { scanOpenPdf, scanPdfBytes } from './scan';
import { s } from './strings';

interface Entry {
  id: number;
  file: File;
}

interface Intake {
  refused: string[];
  warnings: string[];
}

interface Progress {
  fraction: number | null;
  label: string;
}

interface Saved {
  outputs: OutputFile[];
  cropped: number;
}

interface AutoMode {
  tolerance: number;
  scans: Record<number, PageScan[]>;
}

interface UnitSides {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface LimitNoticesProps {
  refused: readonly string[];
  warnings: readonly string[];
}

interface CropWorkbenchProps {
  first: Entry;
  entries: readonly Entry[];
  values: Options;
  set: <K extends keyof Options>(key: K, value: Options[K]) => void;
  patch: (partial: Partial<Options>) => void;
  onAdd: (files: File[]) => void;
  onClear: () => void;
  refused: readonly string[];
  warnings: readonly string[];
}

type SideKey = 'top' | 'right' | 'bottom' | 'left';
type Unit = Options['unit'];
type Detect = 'page' | 'every' | 'preview' | null;

// Paper is white in both themes, so the crop mask is plain black at low alpha.
const MASK_COLOR = 'rgba(0, 0, 0, 0.35)';

function unitLabel(unit: Unit): string {
  switch (unit) {
    case 'mm':
      return s.mm;
    case 'in':
      return s.inches;
    case 'pt':
      return s.points;
  }
}

function unitSides(sides: Sides, unit: Unit): UnitSides {
  return {
    top: unitFromPoints(sides.top, unit),
    right: unitFromPoints(sides.right, unit),
    bottom: unitFromPoints(sides.bottom, unit),
    left: unitFromPoints(sides.left, unit),
  };
}

function LimitNotices(props: LimitNoticesProps) {
  return (
    <>
      {props.refused.length > 0 ? (
        <Notice tone="danger" role="alert" title={limitStrings.refusedTitle(props.refused.length)}>
          <ul className="flex flex-col gap-0.5">
            {props.refused.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {props.warnings.length > 0 ? (
        <Notice tone="warn" role="status" title={limitStrings.warningTitle}>
          <ul className="flex flex-col gap-0.5">
            {props.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
    </>
  );
}

export default function CropPdf() {
  const runtime = useToolRuntime();
  const { admit, warnFile } = useInputLimits();
  const { values, set, patch, reset } = useFieldValues(fields);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [intake, setIntake] = useState<Intake | null>(null);
  const sequence = useRef(0);
  const accept = runtime?.files?.accept ?? [];

  function addFiles(files: File[]): void {
    if (files.length === 0) return;
    const held = {
      count: entries.length,
      bytes: entries.reduce((sum, entry) => sum + entry.file.size, 0),
    };
    const admitted = admit(files, held);
    setIntake({ refused: admitted.refused, warnings: admitted.warnings });
    if (admitted.accepted.length === 0) return;
    const incoming: Entry[] = admitted.accepted.map((file) => {
      sequence.current += 1;
      return { id: sequence.current, file };
    });
    setEntries((current) => [...current, ...incoming]);
    preloadResultBar();
  }

  function clearAll(): void {
    setEntries([]);
    setIntake(null);
    reset();
  }

  const first = entries[0];
  if (!first) {
    return (
      <ToolLayout>
        <Dropzone
          accept={accept}
          multiple
          onFiles={addFiles}
          title={s.dropTitle}
          hint={s.dropHint}
        />
        {intake ? <LimitNotices refused={intake.refused} warnings={intake.warnings} /> : null}
      </ToolLayout>
    );
  }

  const warnings = entries.flatMap((entry) => {
    const warning = warnFile(entry.file);
    return warning ? [warning] : [];
  });

  return (
    <CropWorkbench
      key={first.id}
      first={first}
      entries={entries}
      values={values}
      set={set}
      patch={patch}
      onAdd={addFiles}
      onClear={clearAll}
      refused={intake?.refused ?? []}
      warnings={warnings}
    />
  );
}

function CropWorkbench(props: CropWorkbenchProps) {
  const runtime = useToolRuntime();
  const accept = runtime?.files?.accept ?? [];
  const entries = props.entries;
  const values = props.values;
  const [activeId, setActiveId] = useState(props.first.id);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState<PageInfo | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [problem, setProblem] = useState<Error | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [detecting, setDetecting] = useState<Detect>(null);
  const [autoNote, setAutoNote] = useState<string | null>(null);
  const [auto, setAuto] = useState<AutoMode | null>(null);
  const [startedWithFocus, setStartedWithFocus] = useState(false);
  const job = useRef<AbortController | null>(null);
  const scan = useRef<AbortController | null>(null);
  const active = entries.find((entry) => entry.id === activeId) ?? props.first;
  const { state } = usePdfFile(active.file);

  useUnmount(() => {
    job.current?.abort();
    scan.current?.abort();
  });

  const opened = state.status === 'ready' ? state : null;
  const pageCount = opened?.pageCount ?? 1;
  const current = Math.min(page, pageCount);
  const currentInfo = pageInfo && pageInfo.page === current ? pageInfo : null;
  const running = progress !== null;
  const busy = running || detecting !== null;
  const unit = values.unit;
  const label = unitLabel(unit);
  const sidesPoints: Sides = {
    top: pointsFromUnit(values.top, unit),
    right: pointsFromUnit(values.right, unit),
    bottom: pointsFromUnit(values.bottom, unit),
    left: pointsFromUnit(values.left, unit),
  };
  const padding = paddingPoints(values);
  const entryScans =
    auto && auto.tolerance === values.tolerance ? auto.scans[active.id] : undefined;
  let autoFound: (Sides | null)[] | null = null;
  let autoSides: Sides | null = null;
  if (auto && entryScans) {
    autoFound = trimsForScans(entryScans, padding);
    const perPage = trimsForPages(autoFound, values.same);
    autoSides = perPage[current - 1] ?? null;
  }
  const displaySides = autoSides ?? sidesPoints;
  const shown = unitSides(displaySides, unit);
  const autoAllBlank = autoFound !== null && autoFound.every((sides) => sides === null);
  const autoPageBlank =
    autoFound !== null && !values.same ? autoFound[current - 1] === null : false;
  let statusNote = autoNote;
  if (!statusNote && auto) {
    if (!entryScans) statusNote = detecting === 'preview' ? s.detecting : null;
    else if (autoAllBlank) statusNote = s.allBlank;
    else if (autoPageBlank) statusNote = s.noContentOnPage;
    else if (
      autoSides &&
      autoSides.top + autoSides.right + autoSides.bottom + autoSides.left === 0
    ) {
      statusNote = s.contentFits;
    } else statusNote = values.same ? s.fittedSame : s.fittedOwn;
  }

  let rect: Rect | null = null;
  if (currentInfo) {
    const raw = {
      x: displaySides.left,
      y: displaySides.bottom,
      width: currentInfo.shown.width - displaySides.left - displaySides.right,
      height: currentInfo.shown.height - displaySides.top - displaySides.bottom,
    };
    rect = clampRect(raw, currentInfo.shown, {
      width: MIN_CROP_SIDE,
      height: MIN_CROP_SIDE,
    });
  }

  function edited(): void {
    setSaved(null);
    setProblem(null);
    setAutoNote(null);
  }

  function maxPointsFor(side: SideKey): number | undefined {
    const pageShown = currentInfo?.shown;
    if (!pageShown) return undefined;
    if (side === 'top') return pageShown.height - displaySides.bottom - MIN_CROP_SIDE;
    if (side === 'bottom') return pageShown.height - displaySides.top - MIN_CROP_SIDE;
    if (side === 'left') return pageShown.width - displaySides.right - MIN_CROP_SIDE;
    return pageShown.width - displaySides.left - MIN_CROP_SIDE;
  }

  function maxFor(side: SideKey): number | undefined {
    const points = maxPointsFor(side);
    return points === undefined ? undefined : unitFromPoints(Math.max(0, points), unit);
  }

  function changeCrop(next: Rect): void {
    if (!currentInfo) return;
    props.patch(unitSides(sidesFromRect(next, currentInfo.shown), unit));
    setAuto(null);
    edited();
  }

  function changeUnit(next: Unit): void {
    if (next === unit || busy) return;
    props.patch({ unit: next, ...unitSides(sidesPoints, next) });
    edited();
  }

  function setSide(key: SideKey, value: number): void {
    const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
    const points = pointsFromUnit(safe, unit);
    const limit = maxPointsFor(key);
    const limited = limit === undefined ? points : Math.min(points, Math.max(0, limit));
    const base: UnitSides =
      auto && autoSides
        ? unitSides(autoSides, unit)
        : { top: values.top, right: values.right, bottom: values.bottom, left: values.left };
    const next: UnitSides = { ...base };
    next[key] = unitFromPoints(limited, unit);
    props.patch(next);
    if (auto) setAuto(null);
    edited();
  }

  function changeScope(next: Options['scope']): void {
    if (busy) return;
    if (auto && autoSides) {
      props.patch({ scope: next, ...unitSides(autoSides, unit) });
    } else if (auto) {
      props.patch({ scope: next });
    } else {
      props.set('scope', next);
    }
    if (auto) setAuto(null);
    edited();
  }

  function changePadding(next: number): void {
    if (busy) return;
    props.set('padding', Number.isFinite(next) ? Math.max(0, next) : 0);
    edited();
  }

  function changeTolerance(next: number): void {
    if (busy) return;
    const wasAuto = auto !== null;
    if (auto && autoSides) {
      props.patch({ tolerance: next, ...unitSides(autoSides, unit) });
    } else {
      props.set('tolerance', next);
    }
    if (wasAuto) setAuto(null);
    edited();
    if (wasAuto) setAutoNote(s.autoStale);
  }

  function changeSame(next: boolean): void {
    if (busy) return;
    props.set('same', next);
    edited();
  }

  function selectEntry(id: number): void {
    if (id === active.id || busy) return;
    const next = entries.find((entry) => entry.id === id);
    if (!next) return;
    setActiveId(id);
    setPage(1);
    setPageInfo(null);
    setProblem(null);
    setAutoNote(null);
    if (auto && auto.tolerance === values.tolerance && !auto.scans[id]) {
      void scanPreview(next, auto.tolerance);
    }
  }

  async function scanPreview(entry: Entry, tolerance: number): Promise<void> {
    const controller = new AbortController();
    scan.current?.abort();
    scan.current = controller;
    const { signal } = controller;
    setDetecting('preview');
    setProblem(null);
    setAutoNote(s.detecting);
    try {
      const data = await readBytes(entry.file);
      signal.throwIfAborted();
      const scans = await scanPdfBytes(data, { tolerance, signal });
      signal.throwIfAborted();
      setAuto((current) => {
        if (!current || current.tolerance !== tolerance) return current;
        return { ...current, scans: { ...current.scans, [entry.id]: scans } };
      });
      setAutoNote(null);
      preloadResultBar();
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) {
        setProblem(error instanceof Error ? error : new Error(s.cropFailed));
      }
    } finally {
      if (scan.current === controller) {
        scan.current = null;
        setDetecting(null);
      }
    }
  }

  async function fitEveryPage(): Promise<void> {
    if (!opened || busy) return;
    const controller = new AbortController();
    scan.current?.abort();
    scan.current = controller;
    const { signal } = controller;
    setDetecting('every');
    setProblem(null);
    setAutoNote(s.detecting);
    setSaved(null);
    try {
      const paddingPointsForFit = paddingPoints(values);
      const scans = await scanOpenPdf(opened.pdf, {
        tolerance: values.tolerance,
        signal,
        onPage: (number, total) => {
          if (!signal.aborted) setAutoNote(s.scanning(number, total));
        },
      });
      signal.throwIfAborted();
      const found = trimsForScans(scans, paddingPointsForFit);
      if (found.every((sides) => sides === null)) {
        setAutoNote(s.allBlank);
        return;
      }
      const trims = pageTrims(found, values.same, opened.pageCount);
      if (trims.every((sides) => sides.top + sides.right + sides.bottom + sides.left === 0)) {
        setAutoNote(s.contentFits);
        return;
      }
      props.patch({ scope: 'all' });
      setAuto({ tolerance: values.tolerance, scans: { [active.id]: scans } });
      setAutoNote(null);
      preloadResultBar();
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) {
        setProblem(error instanceof Error ? error : new Error(s.cropFailed));
      }
    } finally {
      if (scan.current === controller) {
        scan.current = null;
        setDetecting(null);
      }
    }
  }

  async function fitToContent(): Promise<void> {
    if (!opened || busy) return;
    const controller = new AbortController();
    scan.current?.abort();
    scan.current = controller;
    const { signal } = controller;
    setDetecting('page');
    setProblem(null);
    setAutoNote(null);
    setSaved(null);
    try {
      const pointPadding = paddingPoints(values);
      const { canvas, shown: pageShown } = await drawPage(
        opened.pdf,
        current,
        (size) => {
          const scale = scanScale(size);
          return {
            width: Math.max(1, Math.floor(size.width * scale)),
            height: Math.max(1, Math.floor(size.height * scale)),
          };
        },
        signal,
      );
      try {
        signal.throwIfAborted();
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new ToolError(s.noCanvas);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        const bounds = contentBounds(pixels.data, canvas.width, canvas.height, values.tolerance);
        if (!bounds) {
          if (!signal.aborted) setAutoNote(s.noContentOnPage);
          return;
        }
        const trims = trimsFromBounds(
          bounds,
          { width: canvas.width, height: canvas.height },
          pageShown,
          pointPadding,
        );
        if (!(trims.top + trims.right + trims.bottom + trims.left > 0)) {
          if (!signal.aborted) setAutoNote(s.contentFits);
          return;
        }
        if (signal.aborted) return;
        props.patch(unitSides(trims, unit));
        setAuto(null);
        setAutoNote(s.fitted);
        preloadResultBar();
      } finally {
        releaseCanvas(canvas);
      }
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) {
        setProblem(error instanceof Error ? error : new Error(s.cropFailed));
      }
    } finally {
      if (scan.current === controller) {
        scan.current = null;
        setDetecting(null);
      }
    }
  }

  function cancel(): void {
    job.current?.abort();
    job.current = null;
    setProgress(null);
  }

  async function run(): Promise<void> {
    if (!opened || busy) return;
    const controller = new AbortController();
    job.current?.abort();
    job.current = controller;
    const { signal } = controller;
    setSaved(null);
    setProblem(null);
    setAutoNote(null);
    setProgress({ fraction: null, label: s.reading });
    const outputs: OutputFile[] = [];
    let cropped = 0;
    try {
      const plan = planBatch(entries.map((entry) => entry.file.name));
      const total = entries.length;
      for (const [index, entry] of entries.entries()) {
        signal.throwIfAborted();
        setProgress({ fraction: null, label: s.reading });
        const data = await readBytes(entry.file);
        signal.throwIfAborted();
        let request: CropRequest;
        if (auto) {
          const tolerance = values.tolerance;
          const cached = auto.tolerance === tolerance ? auto.scans[entry.id] : undefined;
          let scans = cached;
          if (!scans) {
            setProgress({ fraction: null, label: s.detecting });
            scans = await scanPdfBytes(data, {
              tolerance,
              signal,
              onPage: (number, pages) => {
                if (!signal.aborted) {
                  setProgress({
                    fraction: (index + (number - 1) / pages) / total,
                    label: s.scanning(number, pages),
                  });
                }
              },
            });
          }
          signal.throwIfAborted();
          const found = trimsForScans(scans, paddingPoints(values));
          request = { kind: 'auto', same: values.same, found };
        } else {
          request = {
            kind: 'manual',
            sides: sidesInPoints(values),
            scope: values.scope,
            pages: values.pages,
          };
        }
        signal.throwIfAborted();
        setProgress({ fraction: null, label: s.cropping });
        const output = await cropPdf(data, entry.file.name, request, { signal });
        signal.throwIfAborted();
        outputs.push({
          name: plan.names[index] ?? output.name,
          blob: bytesToBlob(output.data, 'application/pdf'),
        });
        cropped += output.cropped;
      }
      setSaved({ outputs, cropped });
      preloadResultBar();
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) {
        if (outputs.length > 0) setSaved({ outputs, cropped });
        setProblem(error instanceof Error ? error : new Error(s.cropFailed));
      }
    } finally {
      if (job.current === controller) {
        job.current = null;
        setProgress(null);
      }
    }
  }

  const canRun = opened !== null && !busy;
  const runKeys = useRunShortcut(
    canRun
      ? () => {
          setStartedWithFocus(false);
          void run();
        }
      : undefined,
  );

  if (!opened) {
    return (
      <ToolLayout>
        <Card className="flex flex-col gap-3">
          <p className="text-sm font-medium text-ink">{active.file.name}</p>
          {state.status === 'opening' ? <ProgressBar value={null} label={s.opening} /> : null}
          {state.status === 'failed' ? <ErrorNotice error={state.error} /> : null}
          {state.status === 'locked' ? (
            <Notice tone="danger" role="alert">
              {s.lockedPdf}
            </Notice>
          ) : null}
          <div>
            <Button onClick={props.onClear}>
              {entries.length > 1 ? s.changePdfs : s.changePdf}
            </Button>
          </div>
        </Card>
      </ToolLayout>
    );
  }

  const showBar = running || saved !== null;
  const outputs = saved?.outputs ?? [];
  let barStatus: ResultBarStatus = 'done';
  if (running) barStatus = 'working';
  else if (saved && problem) barStatus = 'partial';
  let headline = s.action;
  if (saved) {
    headline =
      saved.outputs.length > 1
        ? s.doneFiles(saved.outputs.length, saved.cropped)
        : s.done(saved.cropped);
  }

  const header = (
    <nav
      aria-label={s.filesLabel}
      className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-1"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium text-ink">{active.file.name}</span>
          {entries.length > 1 ? (
            <span className="shrink-0 font-mono text-2xs text-ink-faint tabular">
              {s.fileCount(entries.length)}
            </span>
          ) : null}
        </div>
        {entries.length > 1 ? (
          <ul className="flex max-w-full flex-wrap gap-1">
            {entries.map((entry) => (
              <li key={entry.id} className="min-w-0 max-w-full">
                <button
                  type="button"
                  aria-current={entry.id === active.id ? 'true' : undefined}
                  disabled={busy}
                  onClick={() => selectEntry(entry.id)}
                  className={cx(
                    'block max-w-[14rem] truncate rounded-md border px-2 py-0.5 text-left text-xs transition-colors',
                    entry.id === active.id
                      ? 'border-accent-line bg-accent-soft text-accent-text'
                      : 'border-line bg-surface text-ink-soft hover:border-accent-line hover:text-ink',
                    busy && 'cursor-not-allowed opacity-60',
                  )}
                >
                  {entry.file.name}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <Button variant="ghost" size="sm" onClick={props.onClear} disabled={busy}>
        {entries.length > 1 ? s.changePdfs : s.changePdf}
      </Button>
    </nav>
  );

  const stage = (
    <PagePlacer
      pdf={opened.pdf}
      page={current}
      pageCount={pageCount}
      onPage={(next) => {
        setPage(next);
        setPageInfo(null);
        setAutoNote(null);
      }}
      rect={rect}
      onPageInfo={setPageInfo}
      onChange={changeCrop}
      handles="all"
      resizable
      minSize={{ width: MIN_CROP_SIDE, height: MIN_CROP_SIDE }}
      snapMargin={0}
      disabled={busy}
      placementAria={(box) =>
        s.cropBoxAria(unitFromPoints(box.width, unit), unitFromPoints(box.height, unit), label)
      }
      renderPreview={() => null}
      renderOverlay={({ shown: overlayShown }) => {
        if (!rect) return null;
        const topBand = Math.max(0, 1 - (rect.y + rect.height) / overlayShown.height);
        const bottomBand = Math.max(0, rect.y / overlayShown.height);
        const leftBand = Math.max(0, rect.x / overlayShown.width);
        const rightBand = Math.max(0, 1 - (rect.x + rect.width) / overlayShown.width);
        const middle = Math.max(0, rect.height / overlayShown.height);
        return (
          <div className="pointer-events-none absolute inset-0 block">
            <span
              className="absolute top-0 right-0 left-0 block"
              style={{ height: `${topBand * 100}%`, background: MASK_COLOR }}
            />
            <span
              className="absolute right-0 bottom-0 left-0 block"
              style={{ height: `${bottomBand * 100}%`, background: MASK_COLOR }}
            />
            <span
              className="absolute left-0 block"
              style={{
                top: `${topBand * 100}%`,
                height: `${middle * 100}%`,
                width: `${leftBand * 100}%`,
                background: MASK_COLOR,
              }}
            />
            <span
              className="absolute right-0 block"
              style={{
                top: `${topBand * 100}%`,
                height: `${middle * 100}%`,
                width: `${rightBand * 100}%`,
                background: MASK_COLOR,
              }}
            />
          </div>
        );
      }}
    />
  );

  const inspector = (
    <>
      <section className="flex flex-col gap-3">
        <h3 className="label-caps">{s.cropTitle}</h3>
        <Segmented
          label={fields.unit.label}
          value={values.unit}
          options={fields.unit.options}
          onChange={changeUnit}
        />
        <div className="grid grid-cols-2 gap-3">
          <NumberInput
            label={fields.top.label}
            value={shown.top}
            min={fields.top.min}
            max={maxFor('top')}
            step={fields.top.step}
            unit={label}
            disabled={busy}
            onChange={(next) => setSide('top', next)}
          />
          <NumberInput
            label={fields.right.label}
            value={shown.right}
            min={fields.right.min}
            max={maxFor('right')}
            step={fields.right.step}
            unit={label}
            disabled={busy}
            onChange={(next) => setSide('right', next)}
          />
          <NumberInput
            label={fields.bottom.label}
            value={shown.bottom}
            min={fields.bottom.min}
            max={maxFor('bottom')}
            step={fields.bottom.step}
            unit={label}
            disabled={busy}
            onChange={(next) => setSide('bottom', next)}
          />
          <NumberInput
            label={fields.left.label}
            value={shown.left}
            min={fields.left.min}
            max={maxFor('left')}
            step={fields.left.step}
            unit={label}
            disabled={busy}
            onChange={(next) => setSide('left', next)}
          />
        </div>
        <p className="text-xs text-ink-faint">{s.dragHint}</p>
      </section>
      <section className="flex flex-col gap-3">
        <h3 className="label-caps">{s.pagesTitle}</h3>
        <Segmented
          label={s.applyTo}
          value={values.scope}
          options={fields.scope.options}
          onChange={changeScope}
        />
        {values.scope === 'selected' ? (
          <TextInput
            label={s.pages}
            value={values.pages}
            onChange={(next) => {
              props.set('pages', next);
              edited();
            }}
            placeholder={s.pagesPlaceholder}
            hint={s.pagesHelp}
            mono
            disabled={busy}
          />
        ) : null}
      </section>
      <section className="flex flex-col gap-3">
        <h3 className="label-caps">{s.contentTitle}</h3>
        <NumberInput
          label={fields.padding.label}
          value={values.padding}
          min={fields.padding.min}
          step={fields.padding.step}
          unit={label}
          disabled={busy}
          onChange={changePadding}
        />
        <Toggle
          label={fields.same.label}
          hint={fields.same.help}
          checked={values.same}
          disabled={busy}
          onChange={changeSame}
        />
        <Slider
          label={fields.tolerance.label}
          value={values.tolerance}
          min={fields.tolerance.min ?? 0}
          max={fields.tolerance.max ?? 128}
          step={fields.tolerance.step}
          hint={fields.tolerance.help}
          onChange={changeTolerance}
        />
        <Button
          size="sm"
          icon={<Sparkles aria-hidden="true" />}
          disabled={busy}
          onClick={() => void fitToContent()}
        >
          {detecting === 'page' ? s.detecting : s.fitToContent}
        </Button>
        <Button
          size="sm"
          icon={<Sparkles aria-hidden="true" />}
          disabled={busy}
          onClick={() => void fitEveryPage()}
        >
          {detecting === 'every' ? s.detecting : s.fitEveryPage}
        </Button>
        {statusNote ? (
          <p role="status" className="text-xs text-ink-soft">
            {statusNote}
          </p>
        ) : null}
      </section>
      <div className="mt-auto flex flex-col gap-3 border-t border-line pt-3">
        <Dropzone
          accept={accept}
          multiple
          compact
          onFiles={props.onAdd}
          title={s.addPdfs}
          disabled={busy}
        />
      </div>
    </>
  );

  const notices =
    props.refused.length > 0 || props.warnings.length > 0 || problem ? (
      <>
        <LimitNotices refused={props.refused} warnings={props.warnings} />
        {problem ? <ErrorNotice error={problem} /> : null}
      </>
    ) : undefined;

  const bar = showBar ? (
    <LazyResultBar
      region
      status={barStatus}
      headline={headline}
      detail={saved ? s.doneDetail : undefined}
      outputs={outputs}
      zipName={s.zipName}
      progress={progress?.fraction ?? null}
      progressLabel={progress?.label}
      onCancel={cancel}
      onRunAgain={
        canRun
          ? () => {
              setStartedWithFocus(false);
              void run();
            }
          : undefined
      }
      runAgainLabel={s.action}
      runShortcut={runKeys}
      takeFocus={startedWithFocus}
      next={runtime?.next}
    />
  ) : (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="primary"
        size="lg"
        disabled={!canRun}
        aria-keyshortcuts="Control+Enter Meta+Enter"
        title={runKeys ? s.withShortcut(s.action, runKeys) : undefined}
        onClick={(event) => {
          setStartedWithFocus(document.activeElement === event.currentTarget);
          void run();
        }}
      >
        {s.action}
      </Button>
    </div>
  );

  return (
    <PlaceLayout header={header} stage={stage} inspector={inspector} notices={notices} bar={bar} />
  );
}
