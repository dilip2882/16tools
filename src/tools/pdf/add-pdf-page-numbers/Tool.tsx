'use client';

import { useRef, useState } from 'react';
import { canvasTextRasterizer } from '@/engines/pdf-stamp';
import { isAbortError } from '@/lib/errors';
import { bytesToBlob, readBytes, type OutputFile } from '@/lib/files';
import { clamp } from '@/lib/format';
import {
  Button,
  Dropzone,
  ErrorNotice,
  FieldsForm,
  LazyResultBar,
  Notice,
  preloadResultBar,
  ProgressBar,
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
  anchorToRect,
  faceCss,
  measureLine,
  type Anchor,
  type MeasuredLine,
  type PageInfo,
  type PlacementChange,
  type Rect,
} from '@/ui/pdf-place';
import { usePdfFile } from '@/ui/pdf-stage';
import { limitStrings } from '@/strings/limits';
import { addPageNumbers, planStamps } from './logic';
import { fields, type Options } from './options';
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
  numbered: number;
}

const POINTS_TO_MM = 25.4 / 72;
const POINTS_PER_MM = 72 / 25.4;
const PAGE_ANCHORS = [
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
] as const;

type PageAnchor = (typeof PAGE_ANCHORS)[number];

function isPageAnchor(anchor: Anchor): anchor is PageAnchor {
  return (
    anchor === 'top-left' ||
    anchor === 'top-center' ||
    anchor === 'top-right' ||
    anchor === 'bottom-left' ||
    anchor === 'bottom-center' ||
    anchor === 'bottom-right'
  );
}

function previewText(options: Options, pageIndex: number, pageCount: number): string {
  try {
    const stamps = planStamps(options, pageCount);
    const at = stamps.find((stamp) => stamp.index === pageIndex - 1);
    if (at) return at.text;
    return stamps[0]?.text ?? '';
  } catch {
    return options.template.trim();
  }
}

export default function AddPdfPageNumbers() {
  const runtime = useToolRuntime();
  const { admit } = useInputLimits();
  const accept = runtime?.files?.accept ?? [];
  const { values, set } = useFieldValues(fields);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [intake, setIntake] = useState<Intake | null>(null);
  const sequence = useRef(0);

  function addFiles(files: File[]) {
    if (files.length === 0) return;
    const admitted = admit(files, {
      count: entries.length,
      bytes: entries.reduce((sum, entry) => sum + entry.file.size, 0),
    });
    setIntake(
      admitted.refused.length > 0 || admitted.warnings.length > 0
        ? { refused: admitted.refused, warnings: admitted.warnings }
        : null,
    );
    if (admitted.accepted.length === 0) return;
    const incoming: Entry[] = admitted.accepted.map((file) => {
      sequence.current += 1;
      return { id: sequence.current, file };
    });
    setEntries((current) => [...current, ...incoming]);
    preloadResultBar();
  }

  function removeEntry(id: number) {
    setEntries((current) => current.filter((entry) => entry.id !== id));
  }

  const preview = entries[0];

  if (!preview) {
    return (
      <ToolLayout>
        <Dropzone accept={accept} multiple onFiles={addFiles} title={s.dropTitle} />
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
      </ToolLayout>
    );
  }

  return (
    <PageNumbersWorkbench
      key={preview.id}
      preview={preview}
      entries={entries}
      values={values}
      set={set}
      onAdd={addFiles}
      onRemove={removeEntry}
    />
  );
}

interface WorkbenchProps {
  preview: Entry;
  entries: Entry[];
  values: Options;
  set: <K extends keyof Options>(key: K, value: Options[K]) => void;
  onAdd: (files: File[]) => void;
  onRemove: (id: number) => void;
}

function PageNumbersWorkbench(props: WorkbenchProps) {
  const preview = props.preview;
  const entries = props.entries;
  const values = props.values;
  const set = props.set;
  const runtime = useToolRuntime();
  const accept = runtime?.files?.accept ?? [];
  const { state } = usePdfFile(preview.file);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState<PageInfo | null>(null);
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
  const text = previewText(values, current, pageCount);
  const marginPoints = values.margin * POINTS_PER_MM;

  let rect: Rect | null = null;
  let line: MeasuredLine | null = null;
  if (currentInfo && text && isPageAnchor(values.position)) {
    line = measureLine(text, values.size, values.font, false);
    rect = anchorToRect(
      currentInfo.shown,
      { width: line.width, height: line.ascent + line.descent },
      values.position,
      marginPoints,
    );
  }

  function edited() {
    setSaved(null);
    setProblem(null);
  }

  function changePlacement(_next: Rect, change: PlacementChange) {
    if (isPageAnchor(change.spec.anchor)) {
      set('position', change.spec.anchor);
    }
    set('margin', Math.round(clamp(change.spec.margin * POINTS_TO_MM, 0, 100) * 10) / 10);
    edited();
  }

  function cancel() {
    job.current?.abort();
    job.current = null;
    setProgress(null);
  }

  async function run() {
    if (!opened || running || entries.length === 0) return;
    const controller = new AbortController();
    job.current = controller;
    setSaved(null);
    setProblem(null);
    const outputs: OutputFile[] = [];
    let numbered = 0;
    const total = entries.length;
    try {
      for (const [index, entry] of entries.entries()) {
        controller.signal.throwIfAborted();
        setProgress({ fraction: index / total, label: s.reading });
        const data = await readBytes(entry.file);
        controller.signal.throwIfAborted();
        const output = await addPageNumbers(data, entry.file.name, values, {
          rasterize: canvasTextRasterizer(),
          signal: controller.signal,
          onProgress: (done, pages) => {
            const within = pages > 0 ? done / pages : 1;
            setProgress({
              fraction: (index + within) / total,
              label: s.stamping(done, pages),
            });
          },
        });
        if (controller.signal.aborted) return;
        outputs.push({ name: output.name, blob: bytesToBlob(output.data, 'application/pdf') });
        numbered += output.numbered;
      }
      setSaved({ outputs, numbered });
      preloadResultBar();
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) {
        if (outputs.length > 0) setSaved({ outputs, numbered });
        setProblem(error instanceof Error ? error : new Error(s.action));
      }
    } finally {
      if (job.current === controller) {
        job.current = null;
        setProgress(null);
      }
    }
  }

  const canRun = opened !== null && !running && entries.length > 0;
  const runKeys = useRunShortcut(
    canRun
      ? () => {
          setStartedWithFocus(false);
          void run();
        }
      : undefined,
  );
  const showBar = running || saved !== null;
  const outputs = saved?.outputs ?? [];

  if (!opened) {
    return (
      <ToolLayout>
        <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
          <p className="text-sm font-medium text-ink">{preview.file.name}</p>
          {state.status === 'opening' ? <ProgressBar value={null} label={s.opening} /> : null}
          {state.status === 'failed' ? <ErrorNotice error={state.error} /> : null}
          {state.status === 'locked' ? (
            <Notice tone="danger" role="alert">
              {s.lockedPdf}
            </Notice>
          ) : null}
        </div>
      </ToolLayout>
    );
  }

  const header = (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <span className="truncate text-sm font-medium text-ink">{preview.file.name}</span>
      {entries.length > 1 ? (
        <span className="shrink-0 font-mono text-2xs text-ink-faint tabular">
          {s.fileCount(entries.length)}
        </span>
      ) : null}
    </div>
  );

  const stage = (
    <PagePlacer
      pdf={opened.pdf}
      page={current}
      pageCount={pageCount}
      onPage={setPage}
      rect={rect}
      onPageInfo={setPageInfo}
      onChange={changePlacement}
      anchorOnly
      anchors={PAGE_ANCHORS}
      resizable={false}
      snapMargin={marginPoints}
      disabled={running}
      renderPreview={({ scale }) =>
        line ? (
          <span
            className="absolute top-1/2 left-1/2 block whitespace-nowrap"
            style={{
              fontFamily: faceCss(values.font),
              fontSize: `${Math.max(1, values.size * scale)}px`,
              lineHeight: 1,
              color: values.color,
              transform: 'translate(-50%, -50%)',
            }}
          >
            {text}
          </span>
        ) : null
      }
    />
  );

  const inspector = (
    <>
      <section className="flex flex-col gap-3">
        <h3 className="label-caps">{s.optionsTitle}</h3>
        <FieldsForm
          fields={fields}
          values={values}
          onChange={(key, value) => {
            set(key, value);
            edited();
          }}
        />
        <p className="text-xs text-ink-faint">{s.placementHint}</p>
      </section>
      <div className="mt-auto flex flex-col gap-3 border-t border-line pt-3">
        <Dropzone
          accept={accept}
          multiple
          compact
          onFiles={props.onAdd}
          title={s.dropTitle}
          disabled={running}
        />
        {entries.length > 1 ? (
          <ul className="flex flex-col gap-1">
            {entries.map((entry) => (
              <li key={entry.id} className="flex min-w-0 items-center gap-1">
                <span className="min-w-0 flex-1 truncate text-xs text-ink-soft">
                  {entry.file.name}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={s.removeFile(entry.file.name)}
                  disabled={running}
                  onClick={() => props.onRemove(entry.id)}
                >
                  {s.remove}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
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
            headline={saved ? s.done(saved.outputs.length, saved.numbered) : s.action}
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
