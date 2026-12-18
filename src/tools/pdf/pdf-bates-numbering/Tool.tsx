'use client';

import { useRef, useState } from 'react';
import { canvasTextRasterizer, mmToPt } from '@/engines/pdf-stamp';
import { isAbortError } from '@/lib/errors';
import { bytesToBlob, readBytes, type OutputFile } from '@/lib/files';
import { clamp } from '@/lib/format';
import { limitStrings } from '@/strings/limits';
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
  faceCss,
  measureLine,
  type PageInfo,
  type PlacementChange,
  type Rect,
} from '@/ui/pdf-place';
import { usePdfFile } from '@/ui/pdf-stage';
import {
  PRESET_POSITIONS,
  batesLabel,
  batesNumber,
  isPresetPosition,
  placementRect,
  placementShares,
  type Input,
} from './logic';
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
}

interface IntakeNoticeProps {
  intake: Intake | null;
}

const POINTS_TO_MM = 25.4 / 72;

function IntakeNotices(props: IntakeNoticeProps) {
  if (!props.intake) return null;
  return (
    <>
      {props.intake.refused.length > 0 ? (
        <Notice
          tone="danger"
          role="alert"
          title={limitStrings.refusedTitle(props.intake.refused.length)}
        >
          <ul className="flex flex-col gap-0.5">
            {props.intake.refused.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {props.intake.warnings.length > 0 ? (
        <Notice tone="warn" role="status" title={limitStrings.warningTitle}>
          <ul className="flex flex-col gap-0.5">
            {props.intake.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
    </>
  );
}

export default function PdfBatesNumbering() {
  const runtime = useToolRuntime();
  const { admit } = useInputLimits();
  const accept = runtime?.files?.accept ?? [];
  const { values, set, patch } = useFieldValues(fields);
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

  function moveEntry(id: number, delta: -1 | 1) {
    setEntries((current) => {
      const at = current.findIndex((entry) => entry.id === id);
      const there = at + delta;
      const from = current[at];
      const to = current[there];
      if (at < 0 || !from || !to) return current;
      const next = [...current];
      next[at] = to;
      next[there] = from;
      return next;
    });
  }

  const preview = entries[0];

  if (!preview) {
    return (
      <ToolLayout>
        <Dropzone
          accept={accept}
          multiple
          onFiles={addFiles}
          title={s.dropTitle}
          hint={s.dropHint}
        />
        <IntakeNotices intake={intake} />
      </ToolLayout>
    );
  }

  return (
    <BatesWorkbench
      key={preview.id}
      preview={preview}
      entries={entries}
      values={values}
      set={set}
      patch={patch}
      intake={intake}
      onAdd={addFiles}
      onRemove={removeEntry}
      onMove={moveEntry}
    />
  );
}

interface WorkbenchProps {
  preview: Entry;
  entries: Entry[];
  values: Options;
  set: <K extends keyof Options>(key: K, value: Options[K]) => void;
  patch: (partial: Partial<Options>) => void;
  intake: Intake | null;
  onAdd: (files: File[]) => void;
  onRemove: (id: number) => void;
  onMove: (id: number, delta: -1 | 1) => void;
}

function BatesWorkbench(props: WorkbenchProps) {
  const preview = props.preview;
  const entries = props.entries;
  const values = props.values;
  const set = props.set;
  const patch = props.patch;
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
  const marginPoints = mmToPt(values.margin);
  const digits = Number.isFinite(values.digits) ? Math.max(0, Math.trunc(values.digits)) : 0;
  const text = batesLabel({ ...values, digits }, values.start + current - 1);
  const line = measureLine(text, values.size, values.font, false);
  const box = { width: line.width, height: line.ascent + line.descent };

  let rect: Rect | null = null;
  if (currentInfo) rect = placementRect(currentInfo.shown, box, values);

  function edited() {
    setSaved(null);
    setProblem(null);
  }

  function changePlacement(next: Rect, change: PlacementChange) {
    if (!currentInfo) return;
    if (change.snapped && isPresetPosition(change.snapped)) {
      const margin = Math.round(clamp(change.spec.margin * POINTS_TO_MM, 0, 100) * 10) / 10;
      patch({ position: change.snapped, margin });
    } else {
      const shares = placementShares(next, currentInfo.shown);
      patch({
        position: 'custom',
        x: Math.round(shares.x),
        y: Math.round(shares.y),
      });
    }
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
    const total = entries.length;
    try {
      const inputs: Input[] = [];
      for (const [index, entry] of entries.entries()) {
        controller.signal.throwIfAborted();
        setProgress({ fraction: index / total, label: s.reading(entry.file.name) });
        inputs.push({ name: entry.file.name, data: await readBytes(entry.file) });
      }
      controller.signal.throwIfAborted();
      setProgress({ fraction: null, label: s.action });
      const results = await batesNumber(inputs, values, {
        rasterize: canvasTextRasterizer(),
        signal: controller.signal,
        onStep: (step, name) => {
          if (!controller.signal.aborted) {
            setProgress({
              fraction: null,
              label: step === 'reading' ? s.reading(name) : s.stamping(name),
            });
          }
        },
      });
      if (controller.signal.aborted) return;
      for (const result of results) {
        outputs.push({ name: result.name, blob: bytesToBlob(result.data, 'application/pdf') });
      }
      setSaved({ outputs });
      preloadResultBar();
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) {
        if (outputs.length > 0) setSaved({ outputs });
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
      anchors={PRESET_POSITIONS}
      resizable={false}
      snapMargin={marginPoints}
      disabled={running}
      renderPreview={({ scale }) => (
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
      )}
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
          title={s.addMore}
          disabled={running}
        />
        <section className="flex flex-col gap-1">
          <h3 className="label-caps">{s.filesTitle}</h3>
          <ul className="flex flex-col gap-1">
            {entries.map((entry, index) => (
              <li key={entry.id} className="flex min-w-0 items-center gap-0.5">
                <span className="min-w-0 flex-1 truncate text-xs text-ink-soft">
                  {entry.file.name}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={s.moveUpFile(entry.file.name)}
                  disabled={running || index === 0}
                  onClick={() => props.onMove(entry.id, -1)}
                >
                  {s.moveUp}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={s.moveDownFile(entry.file.name)}
                  disabled={running || index === entries.length - 1}
                  onClick={() => props.onMove(entry.id, 1)}
                >
                  {s.moveDown}
                </Button>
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
        </section>
      </div>
    </>
  );

  const notices =
    props.intake || problem ? (
      <>
        <IntakeNotices intake={props.intake} />
        {problem ? <ErrorNotice error={problem} /> : null}
      </>
    ) : null;

  return (
    <PlaceLayout
      header={header}
      stage={stage}
      inspector={inspector}
      notices={notices}
      bar={
        showBar ? (
          <LazyResultBar
            region
            status={running ? 'working' : 'done'}
            headline={saved ? s.done(saved.outputs.length) : s.action}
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
