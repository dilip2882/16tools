'use client';

import { TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  decodeBitmap,
  decodeImage,
  encodeCanvas,
  releaseCanvas,
  renderToCanvas,
  supportedEncodeTypes,
} from '@/engines/image-canvas';
import { resolveOutputType } from '@/engines/image-output';
import { cx } from '@/lib/cx';
import { describeError, isAbortError } from '@/lib/errors';
import type { CanvasLike, OutputFile } from '@/lib/files';
import { formatNumber } from '@/lib/format';
import { limitStrings } from '@/strings/limits';
import {
  Button,
  Dropzone,
  ErrorNotice,
  FieldsForm,
  LazyResultBar,
  Notice,
  preloadResultBar,
  Spinner,
  ToolLayout,
  useCanvasDraw,
  useCleanupValue,
  useFieldValues,
  useInputLimits,
  useRunShortcut,
  useToolRuntime,
  useUnmount,
} from '@/ui';
import { useWritableFormat, WritableFormatNotice } from '@/ui/image-formats';
import {
  ImagePlacer,
  PlaceLayout,
  imageToStage,
  stageToImage,
  type Rect,
  type Size,
} from '@/ui/pdf-place';
import {
  croppedName,
  cropRect,
  cropRectOrNull,
  focusOfRect,
  ratioFor,
  thumbBox,
} from './logic';
import { fields as allFields } from './options';
import { s } from './strings';

interface Entry {
  id: number;
  file: File;
  status: 'loading' | 'ready' | 'failed';
  width: number;
  height: number;
  animated: boolean;
  thumb: ImageBitmap | null;
  problem: string | null;
}

interface Preview {
  id: number;
  bitmap: ImageBitmap;
  width: number;
  height: number;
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

interface IntakeNoticesProps {
  intake: Intake | null;
}

interface EditorProps {
  fields: typeof allFields;
}

interface ThumbProps {
  entry: Entry;
  ratio: number;
  focusX: number;
  focusY: number;
  active: boolean;
}

const TYPE_OF = { same: null, jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
const PREFERRED: readonly string[] = [];
const THUMB_MAX_SIDE = 240;
const THUMB_SCALE = 2;
const MASK_COLOR = 'rgba(0, 0, 0, 0.55)';

async function shrinkBitmap(bitmap: ImageBitmap): Promise<ImageBitmap> {
  const scale = Math.min(1, THUMB_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const canvas = renderToCanvas(bitmap, { width });
  try {
    return await createImageBitmap(canvas);
  } finally {
    releaseCanvas(canvas);
  }
}

function IntakeNotices(props: IntakeNoticesProps) {
  if (!props.intake) return null;
  const intake = props.intake;
  return (
    <>
      {intake.refused.length > 0 ? (
        <Notice tone="danger" role="alert" title={limitStrings.refusedTitle(intake.refused.length)}>
          <ul className="flex flex-col gap-0.5">
            {intake.refused.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {intake.warnings.length > 0 ? (
        <Notice tone="warn" role="status" title={limitStrings.warningTitle}>
          <ul className="flex flex-col gap-0.5">
            {intake.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
    </>
  );
}

function Thumbnail(props: ThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const entry = props.entry;
  const box = thumbBox(props.ratio);
  const crop =
    entry.status === 'ready' && props.ratio > 0
      ? cropRectOrNull(
          { width: entry.width, height: entry.height },
          props.ratio,
          props.focusX,
          props.focusY,
        )
      : null;
  const thumb = entry.thumb;
  const cropX = crop ? crop.x : 0;
  const cropY = crop ? crop.y : 0;
  const cropW = crop ? crop.width : 0;
  const cropH = crop ? crop.height : 0;
  const ready = entry.status === 'ready' && crop !== null && thumb !== null;
  const failed =
    entry.status === 'failed' || (entry.status === 'ready' && crop === null);

  useCanvasDraw(
    canvasRef,
    (canvas) => {
      if (!thumb || !crop) return;
      const width = box.width * THUMB_SCALE;
      const height = box.height * THUMB_SCALE;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.clearRect(0, 0, width, height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      const sx = thumb.width / entry.width;
      const sy = thumb.height / entry.height;
      context.drawImage(
        thumb,
        crop.x * sx,
        crop.y * sy,
        crop.width * sx,
        crop.height * sy,
        0,
        0,
        width,
        height,
      );
    },
    [thumb, entry.width, entry.height, cropX, cropY, cropW, cropH, box.width, box.height],
  );

  return (
    <figure
      className="m-0 flex shrink-0 flex-col items-center gap-1"
      aria-label={s.thumbnailAria(entry.file.name)}
    >
      <div
        className={cx(
          'flex items-center justify-center overflow-hidden rounded-xs border bg-sunken',
          props.active ? 'border-accent-line ring-1 ring-accent' : 'border-line',
        )}
        style={{ width: box.width, height: box.height }}
      >
        {ready ? (
          <canvas ref={canvasRef} aria-hidden="true" className="block size-full" />
        ) : failed ? (
          <span
            role="img"
            aria-label={entry.problem ?? s.thumbnailFailed}
            title={entry.problem ?? s.thumbnailFailed}
          >
            <TriangleAlert aria-hidden="true" className="size-4 text-danger" />
          </span>
        ) : (
          <Spinner />
        )}
      </div>
      <figcaption className="max-w-24 truncate text-2xs text-ink-faint">
        {entry.file.name}
      </figcaption>
    </figure>
  );
}

export default function BatchCropToRatio() {
  const format = useWritableFormat(allFields, 'format', TYPE_OF, PREFERRED);
  // A moment on a first visit, while the browser is asked which formats it writes.
  if (!format.fields) return null;
  return (
    <div className="space-y-4">
      <WritableFormatNotice format={format} />
      <Editor fields={format.fields} />
    </div>
  );
}

function Editor(props: EditorProps) {
  const fields = props.fields;
  const runtime = useToolRuntime();
  const { admit } = useInputLimits();
  const { values, set, patch } = useFieldValues(fields);
  const accept = runtime?.files?.accept ?? ['image/*'];
  const [entries, setEntries] = useState<Entry[]>([]);
  const [intake, setIntake] = useState<Intake | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState<Error | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [problem, setProblem] = useState<Error | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [startedWithFocus, setStartedWithFocus] = useState(false);
  const sequence = useRef(0);
  const previewAbort = useRef<AbortController | null>(null);
  const thumbAborts = useRef<Set<AbortController>>(new Set());
  const thumbQueue = useRef<Promise<void>>(Promise.resolve());
  const job = useRef<AbortController | null>(null);

  useCleanupValue(preview, (current) => current?.bitmap.close());
  useUnmount(() => {
    previewAbort.current?.abort();
    previewAbort.current = null;
    for (const controller of thumbAborts.current) controller.abort();
    thumbAborts.current.clear();
    job.current?.abort();
    for (const entry of entries) entry.thumb?.close();
  });

  const { ratio, error: ratioError } = ratioFor(values);

  async function loadPreview(file: File, id: number) {
    previewAbort.current?.abort();
    const controller = new AbortController();
    previewAbort.current = controller;
    setPreviewError(null);
    try {
      const bitmap = await decodeBitmap(file, { signal: controller.signal });
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      setPreview({ id, bitmap, width: bitmap.width, height: bitmap.height });
      preloadResultBar();
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) {
        setPreviewError(error instanceof Error ? error : new Error(s.cropFailed));
      }
    } finally {
      if (previewAbort.current === controller) previewAbort.current = null;
    }
  }

  async function loadThumb(entry: Entry, signal: AbortSignal) {
    try {
      const image = await decodeImage(entry.file, { signal });
      try {
        signal.throwIfAborted();
        const thumb = await shrinkBitmap(image.bitmap);
        if (signal.aborted) {
          thumb.close();
          return;
        }
        setEntries((current) =>
          current.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  status: 'ready',
                  width: image.width,
                  height: image.height,
                  animated: image.animated,
                  thumb,
                  problem: null,
                }
              : item,
          ),
        );
      } finally {
        image.close();
      }
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return;
      const message = describeError(error).message;
      setEntries((current) =>
        current.map((item) =>
          item.id === entry.id ? { ...item, status: 'failed', problem: message } : item,
        ),
      );
    }
  }

  function addFiles(files: File[]) {
    if (files.length === 0) return;
    const held = {
      count: entries.length,
      bytes: entries.reduce((sum, entry) => sum + entry.file.size, 0),
    };
    const admitted = admit(files, held);
    setIntake(
      admitted.refused.length > 0 || admitted.warnings.length > 0
        ? { refused: admitted.refused, warnings: admitted.warnings }
        : null,
    );
    if (admitted.accepted.length === 0) return;
    const incoming: Entry[] = admitted.accepted.map((file) => {
      sequence.current += 1;
      return {
        id: sequence.current,
        file,
        status: 'loading',
        width: 0,
        height: 0,
        animated: false,
        thumb: null,
        problem: null,
      };
    });
    const firstIncoming = incoming[0];
    const wasEmpty = entries.length === 0;
    setSaved(null);
    setProblem(null);
    setEntries((current) => [...current, ...incoming]);
    if (wasEmpty && firstIncoming) void loadPreview(firstIncoming.file, firstIncoming.id);
    preloadResultBar();
    const controller = new AbortController();
    thumbAborts.current.add(controller);
    const { signal } = controller;
    const task = async () => {
      try {
        for (const entry of incoming) {
          if (signal.aborted) break;
          await loadThumb(entry, signal);
        }
      } finally {
        thumbAborts.current.delete(controller);
      }
    };
    thumbQueue.current = thumbQueue.current.then(task, task);
  }

  function clearAll() {
    previewAbort.current?.abort();
    previewAbort.current = null;
    for (const controller of thumbAborts.current) controller.abort();
    thumbAborts.current.clear();
    job.current?.abort();
    job.current = null;
    for (const entry of entries) entry.thumb?.close();
    setEntries([]);
    setIntake(null);
    setPreview(null);
    setPreviewError(null);
    setSaved(null);
    setProblem(null);
    setProgress(null);
    setStartedWithFocus(false);
  }

  function edited() {
    setSaved(null);
    setProblem(null);
  }

  function cancel() {
    job.current?.abort();
    job.current = null;
    setProgress(null);
  }

  async function run() {
    if (entries.length === 0 || progress !== null || ratio === null) return;
    const controller = new AbortController();
    job.current?.abort();
    job.current = controller;
    const { signal } = controller;
    setSaved(null);
    setProblem(null);
    const outputs: OutputFile[] = [];
    let cropped = 0;
    const total = entries.length;
    setProgress({ fraction: 0, label: s.cropping(1, total) });
    try {
      const writable = await supportedEncodeTypes();
      for (const [index, entry] of entries.entries()) {
        signal.throwIfAborted();
        setProgress({ fraction: index / total, label: s.cropping(index + 1, total) });
        const image = await decodeImage(entry.file, { signal });
        let piece: ImageBitmap | null = null;
        let canvas: CanvasLike | null = null;
        try {
          const type = resolveOutputType(values.format, image.format, writable);
          const rect = cropRect(
            { width: image.width, height: image.height },
            ratio,
            values.focusX,
            values.focusY,
          );
          piece = await createImageBitmap(image.bitmap, rect.x, rect.y, rect.width, rect.height);
          signal.throwIfAborted();
          canvas = renderToCanvas(piece, {
            background: type === 'image/jpeg' ? '#ffffff' : undefined,
          });
          const blob = await encodeCanvas(canvas, { type, quality: values.quality });
          signal.throwIfAborted();
          outputs.push({ name: croppedName(entry.file.name, type), blob });
          cropped += 1;
        } finally {
          image.close();
          piece?.close();
          if (canvas) releaseCanvas(canvas);
        }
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

  const running = progress !== null;
  const canRun = entries.length > 0 && ratio !== null && !running;
  const runKeys = useRunShortcut(
    canRun
      ? () => {
          setStartedWithFocus(false);
          void run();
        }
      : undefined,
  );

  const first = entries[0];
  if (!first) {
    return (
      <ToolLayout>
        <Dropzone
          accept={accept}
          multiple
          onFiles={addFiles}
          title={s.dropImages}
          hint={s.dropHint}
        />
        <IntakeNotices intake={intake} />
      </ToolLayout>
    );
  }

  let stageRect: Rect | null = null;
  let stageProblem: Error | null = null;
  if (preview && ratio !== null) {
    const size: Size = { width: preview.width, height: preview.height };
    const crop = cropRectOrNull(size, ratio, values.focusX, values.focusY);
    if (crop) stageRect = imageToStage(crop, size);
    else stageProblem = new Error(s.noCrop);
  }

  function changeCrop(next: Rect) {
    if (!preview) return;
    const size: Size = { width: preview.width, height: preview.height };
    const focus = focusOfRect(stageToImage(next, size), size);
    patch({ focusX: focus.x, focusY: focus.y });
    edited();
  }

  const header = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm font-medium text-ink">{first.file.name}</span>
        <span className="shrink-0 font-mono text-2xs text-ink-faint tabular">
          {s.fileCount(entries.length)}
        </span>
      </div>
      <Button variant="ghost" size="sm" onClick={clearAll} disabled={running}>
        {s.changeImages}
      </Button>
    </>
  );

  const stage = (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ImagePlacer
        bitmap={preview?.bitmap ?? null}
        label={s.sourceAlt(first.file.name)}
        header={null}
        rect={stageRect}
        onChange={changeCrop}
        resizable={false}
        disabled={running}
        snapMargin={0}
        problem={previewError}
        placementAria={(box) =>
          s.cropBoxAria(formatNumber(box.width, 0), formatNumber(box.height, 0))
        }
        renderPreview={() => null}
        renderOverlay={({ shown }) => {
          if (!stageRect) return null;
          const topBand = Math.max(0, 1 - (stageRect.y + stageRect.height) / shown.height);
          const bottomBand = Math.max(0, stageRect.y / shown.height);
          const leftBand = Math.max(0, stageRect.x / shown.width);
          const rightBand = Math.max(0, 1 - (stageRect.x + stageRect.width) / shown.width);
          const middle = Math.max(0, stageRect.height / shown.height);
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
      <div className="min-w-0 shrink-0 border-t border-line bg-surface">
        <div
          role="region"
          aria-label={s.thumbnails}
          tabIndex={0}
          className="scrollbar-slim flex min-w-0 items-end gap-2 overflow-x-auto px-3 py-2"
        >
          {entries.map((entry) => (
            <Thumbnail
              key={entry.id}
              entry={entry}
              ratio={ratio ?? 0}
              focusX={values.focusX}
              focusY={values.focusY}
              active={entry.id === first.id}
            />
          ))}
        </div>
      </div>
    </div>
  );

  const inspector = (
    <>
      <section className="flex flex-col gap-3">
        <h3 className="label-caps">{s.settingsTitle}</h3>
        <FieldsForm
          fields={fields}
          values={values}
          onChange={(key, value) => {
            set(key, value);
            edited();
          }}
        />
        <p className="text-xs text-ink-faint">{s.dragHint}</p>
      </section>
      <section className="flex flex-col gap-2 border-t border-line pt-3">
        <Dropzone
          accept={accept}
          multiple
          compact
          title={s.addImages}
          disabled={running}
          onFiles={addFiles}
        />
      </section>
    </>
  );

  const alerts =
    intake || ratioError || stageProblem || problem ? (
      <>
        <IntakeNotices intake={intake} />
        {ratioError ? <ErrorNotice error={ratioError} /> : null}
        {stageProblem ? <ErrorNotice error={stageProblem} /> : null}
        {problem ? <ErrorNotice error={problem} /> : null}
      </>
    ) : undefined;

  const showBar = running || saved !== null;
  const outputs = saved?.outputs ?? [];
  const bar = showBar ? (
    <LazyResultBar
      region
      status={running ? 'working' : 'done'}
      headline={saved ? s.done(saved.cropped) : s.cropAll}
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
      runAgainLabel={s.cropAll}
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
        onClick={(event) => {
          setStartedWithFocus(document.activeElement === event.currentTarget);
          void run();
        }}
      >
        {s.cropAll}
      </Button>
    </div>
  );

  return (
    <PlaceLayout
      header={header}
      stage={stage}
      inspector={inspector}
      notices={alerts}
      bar={bar}
    />
  );
}
