'use client';

import { Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import { isAbortError, ToolError } from '@/lib/errors';
import { bytesToBlob, readBytes, releaseCanvas, type OutputFile } from '@/lib/files';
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
  ToolLayout,
  useFieldValues,
  useInputLimits,
  useRunShortcut,
  useToolRuntime,
  useUnmount,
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
  cropPages,
  cropPdf,
  paddingPoints,
  pointsFromUnit,
  scanScale,
  sidesFromRect,
  sidesInPoints,
  trimsFromBounds,
  unitFromPoints,
} from './logic';
import { fields, type Options } from './options';
import { s } from './strings';

interface Chosen {
  file: File;
  turn: number;
}

interface Progress {
  fraction: number | null;
  label: string;
}

interface Saved {
  name: string;
  blob: Blob;
  cropped: number;
}

type SideKey = 'top' | 'right' | 'bottom' | 'left';
type Unit = Options['unit'];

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

export default function CropPdf() {
  const runtime = useToolRuntime();
  const { checkFile, warnFile } = useInputLimits();
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [refusal, setRefusal] = useState<unknown>(null);

  function take(files: File[]) {
    const next = files[0];
    if (!next) return;
    const tooLarge = checkFile(next);
    setRefusal(tooLarge);
    if (tooLarge) return;
    setChosen((before) => ({ file: next, turn: (before?.turn ?? 0) + 1 }));
    preloadResultBar();
  }

  if (!chosen) {
    return (
      <ToolLayout>
        <Dropzone
          accept={runtime?.files?.accept}
          multiple={false}
          onFiles={take}
          title={s.dropTitle}
          hint={s.dropHint}
        />
        {refusal ? <ErrorNotice error={refusal} /> : null}
      </ToolLayout>
    );
  }

  return (
    <CropWorkbench
      key={chosen.turn}
      chosen={chosen.file}
      warning={warnFile(chosen.file)}
      onReplace={() => {
        setChosen(null);
        setRefusal(null);
      }}
    />
  );
}

function CropWorkbench({
  chosen,
  warning,
  onReplace,
}: {
  chosen: File;
  warning: string | null;
  onReplace: () => void;
}) {
  const runtime = useToolRuntime();
  const { values, set, patch } = useFieldValues(fields);
  const { state } = usePdfFile(chosen);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState<PageInfo | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [problem, setProblem] = useState<Error | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [autoNote, setAutoNote] = useState<string | null>(null);
  const [startedWithFocus, setStartedWithFocus] = useState(false);
  const job = useRef<AbortController | null>(null);
  const scan = useRef<AbortController | null>(null);

  useUnmount(() => {
    job.current?.abort();
    scan.current?.abort();
  });

  const opened = state.status === 'ready' ? state : null;
  const pageCount = opened?.pageCount ?? 1;
  const current = Math.min(page, pageCount);
  const currentInfo = pageInfo && pageInfo.page === current ? pageInfo : null;
  const running = progress !== null;
  const busy = running || detecting;
  const unit = values.unit;
  const label = unitLabel(unit);
  const sidesPoints = {
    top: pointsFromUnit(values.top, unit),
    right: pointsFromUnit(values.right, unit),
    bottom: pointsFromUnit(values.bottom, unit),
    left: pointsFromUnit(values.left, unit),
  };
  let rect: Rect | null = null;
  if (currentInfo) {
    const raw = {
      x: sidesPoints.left,
      y: sidesPoints.bottom,
      width: currentInfo.shown.width - sidesPoints.left - sidesPoints.right,
      height: currentInfo.shown.height - sidesPoints.top - sidesPoints.bottom,
    };
    rect = clampRect(raw, currentInfo.shown, {
      width: MIN_CROP_SIDE,
      height: MIN_CROP_SIDE,
    });
  }

  function maxPointsFor(side: SideKey): number | undefined {
    const shown = currentInfo?.shown;
    if (!shown) return undefined;
    if (side === 'top') return shown.height - sidesPoints.bottom - MIN_CROP_SIDE;
    if (side === 'bottom') return shown.height - sidesPoints.top - MIN_CROP_SIDE;
    if (side === 'left') return shown.width - sidesPoints.right - MIN_CROP_SIDE;
    return shown.width - sidesPoints.left - MIN_CROP_SIDE;
  }

  function maxFor(side: SideKey): number | undefined {
    const points = maxPointsFor(side);
    return points === undefined ? undefined : unitFromPoints(Math.max(0, points), unit);
  }

  function edited(): void {
    setSaved(null);
    setProblem(null);
    setAutoNote(null);
  }

  function changeCrop(next: Rect): void {
    if (!currentInfo) return;
    const nextSides = sidesFromRect(next, currentInfo.shown);
    patch({
      top: unitFromPoints(nextSides.top, unit),
      right: unitFromPoints(nextSides.right, unit),
      bottom: unitFromPoints(nextSides.bottom, unit),
      left: unitFromPoints(nextSides.left, unit),
    });
    edited();
  }

  function changeUnit(next: Unit): void {
    if (next === unit) return;
    patch({
      unit: next,
      top: unitFromPoints(sidesPoints.top, next),
      right: unitFromPoints(sidesPoints.right, next),
      bottom: unitFromPoints(sidesPoints.bottom, next),
      left: unitFromPoints(sidesPoints.left, next),
    });
    edited();
  }

  function setSide(key: SideKey, value: number): void {
    const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
    const points = pointsFromUnit(safe, unit);
    const limit = maxPointsFor(key);
    const limited = limit === undefined ? points : Math.min(points, Math.max(0, limit));
    const next = { top: values.top, right: values.right, bottom: values.bottom, left: values.left };
    next[key] = unitFromPoints(limited, unit);
    patch(next);
    edited();
  }

  async function fitToContent(): Promise<void> {
    if (!opened || busy) return;
    const controller = new AbortController();
    scan.current?.abort();
    scan.current = controller;
    const { signal } = controller;
    setDetecting(true);
    setProblem(null);
    setAutoNote(null);
    setSaved(null);
    try {
      const padding = paddingPoints(values);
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
          padding,
        );
        if (!(trims.top + trims.right + trims.bottom + trims.left > 0)) {
          if (!signal.aborted) setAutoNote(s.contentFits);
          return;
        }
        if (signal.aborted) return;
        patch({
          top: unitFromPoints(trims.top, unit),
          right: unitFromPoints(trims.right, unit),
          bottom: unitFromPoints(trims.bottom, unit),
          left: unitFromPoints(trims.left, unit),
        });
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
        setDetecting(false);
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
    try {
      const data = await readBytes(chosen);
      signal.throwIfAborted();
      setProgress({ fraction: null, label: s.cropping });
      const output = await cropPdf(
        data,
        chosen.name,
        {
          sides: sidesInPoints(values),
          pages: cropPages(values.scope, values.pages, pageCount),
        },
        { signal },
      );
      if (signal.aborted) return;
      setSaved({
        name: output.name,
        blob: bytesToBlob(output.data, 'application/pdf'),
        cropped: output.cropped,
      });
      preloadResultBar();
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) {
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
  const showBar = running || saved !== null;
  const outputs: OutputFile[] = saved ? [{ name: saved.name, blob: saved.blob }] : [];

  if (!opened) {
    return (
      <ToolLayout>
        <Card className="flex flex-col gap-3">
          <p className="text-sm font-medium text-ink">{chosen.name}</p>
          {state.status === 'opening' ? <ProgressBar value={null} label={s.opening} /> : null}
          {state.status === 'failed' ? <ErrorNotice error={state.error} /> : null}
          {state.status === 'locked' ? (
            <Notice tone="danger" role="alert">
              {s.lockedPdf}
            </Notice>
          ) : null}
          <div>
            <Button onClick={onReplace}>{s.changePdf}</Button>
          </div>
        </Card>
      </ToolLayout>
    );
  }

  const header = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm font-medium text-ink">{chosen.name}</span>
      </div>
      <Button variant="ghost" size="sm" onClick={onReplace} disabled={busy}>
        {s.changePdf}
      </Button>
    </>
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
      renderOverlay={({ shown }) => {
        if (!rect) return null;
        const topBand = Math.max(0, 1 - (rect.y + rect.height) / shown.height);
        const bottomBand = Math.max(0, rect.y / shown.height);
        const leftBand = Math.max(0, rect.x / shown.width);
        const rightBand = Math.max(0, 1 - (rect.x + rect.width) / shown.width);
        const middle = Math.max(0, rect.height / shown.height);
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
            value={values.top}
            min={fields.top.min}
            max={maxFor('top')}
            step={fields.top.step}
            unit={label}
            disabled={busy}
            onChange={(next) => setSide('top', next)}
          />
          <NumberInput
            label={fields.right.label}
            value={values.right}
            min={fields.right.min}
            max={maxFor('right')}
            step={fields.right.step}
            unit={label}
            disabled={busy}
            onChange={(next) => setSide('right', next)}
          />
          <NumberInput
            label={fields.bottom.label}
            value={values.bottom}
            min={fields.bottom.min}
            max={maxFor('bottom')}
            step={fields.bottom.step}
            unit={label}
            disabled={busy}
            onChange={(next) => setSide('bottom', next)}
          />
          <NumberInput
            label={fields.left.label}
            value={values.left}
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
          onChange={(next) => {
            set('scope', next);
            edited();
          }}
        />
        {values.scope === 'selected' ? (
          <TextInput
            label={s.pages}
            value={values.pages}
            onChange={(next) => {
              set('pages', next);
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
          onChange={(next) => {
            set('padding', Number.isFinite(next) ? Math.max(0, next) : 0);
          }}
        />
        <Slider
          label={fields.tolerance.label}
          value={values.tolerance}
          min={fields.tolerance.min ?? 0}
          max={fields.tolerance.max ?? 128}
          step={fields.tolerance.step}
          hint={fields.tolerance.help}
          onChange={(next) => {
            set('tolerance', next);
            setAutoNote(null);
          }}
        />
        <Button
          size="sm"
          icon={<Sparkles aria-hidden="true" />}
          disabled={busy}
          onClick={() => void fitToContent()}
        >
          {detecting ? s.detecting : s.fitToContent}
        </Button>
        {autoNote ? (
          <p role="status" className="text-xs text-ink-soft">
            {autoNote}
          </p>
        ) : null}
      </section>
    </>
  );

  const notices =
    warning || problem ? (
      <>
        {warning ? (
          <Notice tone="warn" role="status">
            {warning}
          </Notice>
        ) : null}
        {problem ? <ErrorNotice error={problem} /> : null}
      </>
    ) : undefined;

  const bar = showBar ? (
    <LazyResultBar
      region
      status={running ? 'working' : 'done'}
      headline={saved ? s.done(saved.cropped) : s.action}
      detail={saved ? s.doneDetail : undefined}
      outputs={outputs}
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

  return <PlaceLayout header={header} stage={stage} inspector={inspector} notices={notices} bar={bar} />;
}
