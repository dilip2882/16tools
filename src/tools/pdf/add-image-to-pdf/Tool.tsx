'use client';

import { useRef, useState } from 'react';
import { isAbortError, ToolError } from '@/lib/errors';
import { bytesToBlob, readBytes, type OutputFile } from '@/lib/files';
import { clamp } from '@/lib/format';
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
  Select,
  Slider,
  TextInput,
  ToolLayout,
  useFieldValues,
  useInputLimits,
  useObjectUrl,
  useRunShortcut,
  useToolRuntime,
  useUnmount,
} from '@/ui';
import {
  PagePlacer,
  PlaceLayout,
  clampRect,
  type PageInfo,
  type PlacementChange,
  type Rect,
} from '@/ui/pdf-place';
import { usePdfFile } from '@/ui/pdf-stage';
import { limitStrings } from '@/strings/limits';
import {
  checkImageSize,
  isPdf,
  placeImage,
  placeOnPage,
  uprightRatio,
  type PlaceableImage,
} from './logic';
import { fields, type Options } from './options';
import { s } from './strings';

interface Chosen {
  id: number;
  pdfFile: File;
  imageFile: File;
  image: PlaceableImage;
  ratio: number;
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
  name: string;
  blob: Blob;
  pages: number;
}

const MM_PER_POINT = 25.4 / 72;
const POINTS_PER_MM = 72 / 25.4;

export default function AddImageToPdf() {
  const runtime = useToolRuntime();
  const { admit } = useInputLimits();
  const accept = runtime?.files?.accept ?? [];
  const [pending, setPending] = useState<File[]>([]);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [intake, setIntake] = useState<Intake | null>(null);
  const [error, setError] = useState<Error | ToolError | null>(null);
  const [preparing, setPreparing] = useState(false);
  const sequence = useRef(0);
  const ticket = useRef(0);

  async function take(files: File[]) {
    if (files.length === 0) return;
    const admitted = admit(files, {
      count: pending.length,
      bytes: pending.reduce((sum, file) => sum + file.size, 0),
    });
    setIntake(
      admitted.refused.length > 0 || admitted.warnings.length > 0
        ? { refused: admitted.refused, warnings: admitted.warnings }
        : null,
    );
    const combined = [...pending, ...admitted.accepted];
    if (combined.length === 0) return;
    if (combined.length < 2) {
      setPending(combined);
      setError(null);
      return;
    }
    const pair = combined.slice(0, 2);
    setPending([]);
    setError(null);
    setPreparing(true);
    const mine = (ticket.current += 1);
    try {
      const kinds = await Promise.all(
        pair.map(async (file) => ({
          file,
          pdf: isPdf(await readBytes(file.slice(0, 1024))),
        })),
      );
      if (ticket.current !== mine) return;
      const pdfs = kinds.filter((entry) => entry.pdf);
      const images = kinds.filter((entry) => !entry.pdf);
      const pdfFile = pdfs[0]?.file;
      const imageFile = images[0]?.file;
      if (pdfs.length !== 1 || images.length !== 1 || !pdfFile || !imageFile) {
        throw new ToolError(s.needBoth, { detail: s.needBothDetail });
      }
      checkImageSize(imageFile.name, imageFile.size);
      const { imageBlock } = await import('@/engines/pdf-compose');
      let image: PlaceableImage;
      try {
        image = await imageBlock(await readBytes(imageFile));
      } catch (error_) {
        throw new ToolError(s.imageUnreadable(imageFile.name), { cause: error_ });
      }
      if (ticket.current !== mine) return;
      sequence.current += 1;
      setChosen({
        id: sequence.current,
        pdfFile,
        imageFile,
        image,
        ratio: uprightRatio(image),
      });
      preloadResultBar();
    } catch (error_) {
      if (ticket.current === mine) {
        setError(
          error_ instanceof Error
            ? error_
            : new ToolError(s.needBoth, { detail: s.needBothDetail }),
        );
      }
    } finally {
      if (ticket.current === mine) setPreparing(false);
    }
  }

  if (chosen) {
    return (
      <AddImageWorkbench
        key={chosen.id}
        chosen={chosen}
        onReplace={() => {
          ticket.current += 1;
          setChosen(null);
          setPreparing(false);
          setError(null);
          setIntake(null);
        }}
      />
    );
  }

  return (
    <ToolLayout>
      <Dropzone
        accept={accept}
        multiple
        onFiles={(files) => void take(files)}
        title={s.dropTitle}
        hint={s.dropHint}
        disabled={preparing}
      />
      {intake && intake.refused.length > 0 ? (
        <Notice tone="danger" role="alert" title={limitStrings.refusedTitle(intake.refused.length)}>
          <ul className="flex flex-col gap-0.5">
            {intake.refused.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {intake && intake.warnings.length > 0 ? (
        <Notice tone="warn" role="status" title={limitStrings.warningTitle}>
          <ul className="flex flex-col gap-0.5">
            {intake.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {pending.length > 0 && !preparing ? (
        <Notice tone="info" role="status">
          {s.needBoth}
        </Notice>
      ) : null}
      {preparing ? <ProgressBar value={null} label={s.preparingImage} /> : null}
      {error ? <ErrorNotice error={error} /> : null}
    </ToolLayout>
  );
}

function AddImageWorkbench({
  chosen,
  onReplace,
}: {
  chosen: Chosen;
  onReplace: () => void;
}) {
  const runtime = useToolRuntime();
  const { values, set } = useFieldValues(fields);
  const { state } = usePdfFile(chosen.pdfFile);
  const imageUrl = useObjectUrl(chosen.imageFile);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState<PageInfo | null>(null);
  const [exact, setExact] = useState<{ x: number; y: number; width: number } | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [problem, setProblem] = useState<Error | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [startedWithFocus, setStartedWithFocus] = useState(false);
  const job = useRef<AbortController | null>(null);

  useUnmount(() => job.current?.abort());

  const opened = state.status === 'ready' ? state : null;
  const pageCount = opened?.pageCount ?? 1;
  const current = Math.min(page, pageCount);
  const currentInfo = pageInfo && pageInfo.page === current ? pageInfo : null;
  const running = progress !== null;

  let rect: Rect | null = null;
  if (currentInfo) {
    const shown = currentInfo.shown;
    if (exact) {
      let width = exact.width * shown.width;
      let height = width * chosen.ratio;
      const fit = Math.min(1, shown.width / width, shown.height / height);
      width *= fit;
      height *= fit;
      rect = clampRect(
        { x: exact.x * shown.width, y: exact.y * shown.height, width, height },
        shown,
      );
    } else {
      try {
        const placed = placeOnPage(currentInfo.box, chosen.ratio, values, current);
        rect = { x: placed.u, y: placed.v, width: placed.width, height: placed.height };
      } catch {
        rect = null;
      }
    }
  }

  function edited() {
    setSaved(null);
    setProblem(null);
  }

  function changePlacement(next: Rect, change: PlacementChange) {
    if (!currentInfo) return;
    const shown = currentInfo.shown;
    setExact({ x: next.x / shown.width, y: next.y / shown.height, width: next.width / shown.width });
    const anchor = change.spec.anchor === 'center' ? 'middle-center' : change.spec.anchor;
    set('position', anchor);
    set('width', Math.round(clamp((next.width / shown.width) * 100, 1, 100)));
    set('margin', Math.round(clamp(change.spec.margin * MM_PER_POINT, 0, 200)));
    edited();
  }

  function changeField<K extends keyof Options>(key: K, value: Options[K]) {
    set(key, value);
    if (key === 'position' || key === 'width' || key === 'margin') setExact(null);
    edited();
  }

  function cancel() {
    job.current?.abort();
    job.current = null;
    setProgress(null);
  }

  async function run() {
    if (!opened || running) return;
    const controller = new AbortController();
    job.current = controller;
    setSaved(null);
    setProblem(null);
    setProgress({ fraction: null, label: s.reading });
    try {
      const data = await readBytes(chosen.pdfFile);
      controller.signal.throwIfAborted();
      setProgress({ fraction: null, label: s.placing });
      const output = await placeImage(data, chosen.image, chosen.pdfFile.name, values, {
        signal: controller.signal,
        placement: exact ?? undefined,
      });
      if (controller.signal.aborted) return;
      setSaved({
        name: output.name,
        blob: bytesToBlob(output.data, 'application/pdf'),
        pages: output.pages,
      });
      preloadResultBar();
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) {
        setProblem(error instanceof Error ? error : new Error(s.needBothDetail));
      }
    } finally {
      if (job.current === controller) {
        job.current = null;
        setProgress(null);
      }
    }
  }

  const canRun = opened !== null && !running;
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
          <p className="text-sm font-medium text-ink">{chosen.pdfFile.name}</p>
          {state.status === 'opening' ? <ProgressBar value={null} label={s.opening} /> : null}
          {state.status === 'failed' ? <ErrorNotice error={state.error} /> : null}
          {state.status === 'locked' ? (
            <Notice tone="danger" role="alert">
              {s.lockedPdf}
            </Notice>
          ) : null}
          <div>
            <Button onClick={onReplace}>{s.changeFiles}</Button>
          </div>
        </Card>
      </ToolLayout>
    );
  }

  const header = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm font-medium text-ink">
          {s.pair(chosen.pdfFile.name, chosen.imageFile.name)}
        </span>
      </div>
      <Button variant="ghost" size="sm" onClick={onReplace} disabled={running}>
        {s.changeFiles}
      </Button>
    </>
  );

  const stage = (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="border-b border-line px-3 py-2">
        <TextInput
          label={fields.pages.label}
          value={values.pages}
          onChange={(next) => changeField('pages', next)}
          hint={fields.pages.help}
          placeholder={fields.pages.placeholder}
          mono
          className="w-full sm:max-w-sm"
        />
      </div>
      <PagePlacer
        pdf={opened.pdf}
        page={current}
        pageCount={pageCount}
        onPage={(next) => {
          setPage(next);
          setPageInfo(null);
        }}
        rect={rect}
        onPageInfo={setPageInfo}
        onChange={changePlacement}
        ratio={1 / chosen.ratio}
        lockRatio
        resizable
        snapMargin={values.margin * POINTS_PER_MM}
        disabled={running}
        renderPreview={() =>
          imageUrl ? (
            <img
              src={imageUrl}
              alt=""
              draggable={false}
              className="pointer-events-none block size-full object-fill"
              style={{ opacity: values.opacity / 100 }}
            />
          ) : null
        }
      />
    </div>
  );

  const inspector = (
    <>
      <section className="flex flex-col gap-3">
        <h3 className="label-caps">{s.placementTitle}</h3>
        <Select
          label={fields.position.label}
          value={values.position}
          options={fields.position.options}
          onChange={(next) => changeField('position', next)}
          disabled={running}
        />
        <Slider
          label={fields.width.label}
          value={values.width}
          min={fields.width.min ?? 1}
          max={fields.width.max ?? 100}
          step={fields.width.step}
          unit={fields.width.unit}
          hint={fields.width.help}
          onChange={(next) => changeField('width', next)}
        />
        <NumberInput
          label={fields.margin.label}
          value={values.margin}
          min={fields.margin.min}
          max={fields.margin.max}
          step={fields.margin.step}
          unit={fields.margin.unit}
          onChange={(next) => changeField('margin', next)}
        />
      </section>
      <section className="flex flex-col gap-3">
        <h3 className="label-caps">{s.imageTitle}</h3>
        <Slider
          label={fields.opacity.label}
          value={values.opacity}
          min={fields.opacity.min ?? 5}
          max={fields.opacity.max ?? 100}
          step={fields.opacity.step}
          unit={fields.opacity.unit}
          onChange={(next) => changeField('opacity', next)}
        />
        <p className="text-xs text-ink-faint">{s.placementHint}</p>
      </section>
    </>
  );

  return (
    <PlaceLayout
      header={header}
      stage={stage}
      inspector={inspector}
      notices={problem ? <ErrorNotice error={problem} /> : null}
      bar={
        showBar ? (
          <LazyResultBar
            region
            status={running ? 'working' : 'done'}
            headline={saved ? s.done(saved.pages) : s.action}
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
              onClick={(event) => {
                setStartedWithFocus(document.activeElement === event.currentTarget);
                void run();
              }}
            >
              {s.action}
            </Button>
          </div>
        )
      }
    />
  );
}
