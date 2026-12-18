'use client';

import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  formatCalendarDate,
  localCalendarDate,
  mmToPoints,
  rasterizeWithCanvas,
} from '@/engines/pdf-text-overlay';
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
  anchorToRect,
  faceCss,
  fitLine,
  type Anchor,
  type PageInfo,
} from '@/ui/pdf-place';
import { usePdfFile } from '@/ui/pdf-stage';
import {
  SLOTS,
  addHeaderFooter,
  pagesToStamp,
  slotTexts,
  type Context,
  type SlotKey,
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
  stamped: number;
}

interface MarginDrag {
  pointer: number;
  edge: 'header' | 'footer';
}

interface IntakeNoticeProps {
  intake: Intake | null;
}

const POINTS_TO_MM = 25.4 / 72;
const ignorePlacement = () => undefined;

function previewContext(fileName: string, pageCount: number, options: Options): Context {
  return {
    fileName,
    pageCount,
    today: formatCalendarDate(localCalendarDate(new Date()), options.dateFormat),
  };
}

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

export default function PdfHeaderFooter() {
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
        <IntakeNotices intake={intake} />
      </ToolLayout>
    );
  }

  return (
    <HeaderWorkbench
      key={preview.id}
      preview={preview}
      entries={entries}
      values={values}
      set={set}
      intake={intake}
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
  intake: Intake | null;
  onAdd: (files: File[]) => void;
  onRemove: (id: number) => void;
}

function HeaderWorkbench(props: WorkbenchProps) {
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
  const marginDrag = useRef<MarginDrag | null>(null);
  const inspectorRef = useRef<HTMLElement | null>(null);

  useUnmount(() => job.current?.abort());

  const opened = state.status === 'ready' ? state : null;
  const pageCount = opened?.pageCount ?? 1;
  const current = Math.min(page, pageCount);
  const currentInfo = pageInfo && pageInfo.page === current ? pageInfo : null;
  const running = progress !== null;
  const marginPoints = mmToPoints(values.margin);

  const context = previewContext(preview.file.name, pageCount, values);
  let stampedPages: number[] | null = null;
  try {
    stampedPages = pagesToStamp(values, pageCount);
  } catch {
    stampedPages = null;
  }
  const pageStamped = stampedPages === null || stampedPages.includes(current - 1);
  const texts = new Map<Anchor, string>();
  if (currentInfo && pageStamped) {
    for (const [anchor, text] of slotTexts(values, current - 1, context)) texts.set(anchor, text);
  }
  const hasHeader = texts.has('top-left') || texts.has('top-center') || texts.has('top-right');
  const hasFooter =
    texts.has('bottom-left') || texts.has('bottom-center') || texts.has('bottom-right');

  function edited() {
    setSaved(null);
    setProblem(null);
  }

  function changeField<K extends keyof Options>(key: K, value: Options[K]) {
    set(key, value);
    edited();
  }

  function focusSlot(key: SlotKey) {
    const section = inspectorRef.current;
    if (!section) return;
    const labelText = fields[key].label;
    for (const label of section.querySelectorAll('label')) {
      if (label.textContent !== labelText || !label.htmlFor) continue;
      document.getElementById(label.htmlFor)?.focus();
      return;
    }
  }

  function changeMargin(mm: number) {
    set('margin', Math.round(clamp(mm, 2, 60)));
    edited();
  }

  function startMarginDrag(event: ReactPointerEvent<HTMLButtonElement>, edge: 'header' | 'footer') {
    if (running) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser does not track cannot be captured; the drag still works.
    }
    marginDrag.current = { pointer: event.pointerId, edge };
  }

  function moveMarginDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const active = marginDrag.current;
    if (!active || active.pointer !== event.pointerId || !currentInfo) return;
    const paper = event.currentTarget.closest('[data-page-paper]');
    if (!paper) return;
    const bounds = paper.getBoundingClientRect();
    if (!(bounds.height > 0)) return;
    const shown = currentInfo.shown;
    const y = shown.height - ((event.clientY - bounds.top) / bounds.height) * shown.height;
    const points = active.edge === 'header' ? shown.height - y : y;
    changeMargin(points * POINTS_TO_MM);
  }

  function endMarginDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    if (marginDrag.current?.pointer === event.pointerId) marginDrag.current = null;
  }

  function marginKeys(event: ReactKeyboardEvent<HTMLButtonElement>, edge: 'header' | 'footer') {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const step = event.shiftKey ? 5 : 1;
    const grow = edge === 'header' ? event.key === 'ArrowDown' : event.key === 'ArrowUp';
    changeMargin(values.margin + (grow ? step : -step));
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
    let stamped = 0;
    const total = entries.length;
    try {
      for (const [index, entry] of entries.entries()) {
        controller.signal.throwIfAborted();
        setProgress({ fraction: index / total, label: s.reading });
        const data = await readBytes(entry.file);
        controller.signal.throwIfAborted();
        const output = await addHeaderFooter(data, entry.file.name, values, {
          signal: controller.signal,
          rasterize: rasterizeWithCanvas,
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
        stamped += output.stamped;
      }
      setSaved({ outputs, stamped });
      preloadResultBar();
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) {
        if (outputs.length > 0) setSaved({ outputs, stamped });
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
      rect={null}
      onPageInfo={setPageInfo}
      onChange={ignorePlacement}
      resizable={false}
      snapMargin={marginPoints}
      disabled={running}
      renderInteractive={({ shown, scale }) => (
        <>
          {hasHeader ? (
            <button
              type="button"
              aria-label={s.marginHandle(s.headerEdge, values.margin)}
              style={{ top: `${(marginPoints / shown.height) * 100}%` }}
              className="pointer-events-auto absolute right-0 left-0 flex h-3 -translate-y-1/2 cursor-ns-resize items-center justify-center border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-accent"
              onPointerDown={(event) => startMarginDrag(event, 'header')}
              onPointerMove={moveMarginDrag}
              onPointerUp={endMarginDrag}
              onPointerCancel={endMarginDrag}
              onLostPointerCapture={endMarginDrag}
              onKeyDown={(event) => marginKeys(event, 'header')}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-accent/40"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none relative h-1 w-10 rounded-full bg-accent shadow-lift"
              />
            </button>
          ) : null}
          {hasFooter ? (
            <button
              type="button"
              aria-label={s.marginHandle(s.footerEdge, values.margin)}
              style={{ top: `${(1 - marginPoints / shown.height) * 100}%` }}
              className="pointer-events-auto absolute right-0 left-0 flex h-3 -translate-y-1/2 cursor-ns-resize items-center justify-center border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-accent"
              onPointerDown={(event) => startMarginDrag(event, 'footer')}
              onPointerMove={moveMarginDrag}
              onPointerUp={endMarginDrag}
              onPointerCancel={endMarginDrag}
              onLostPointerCapture={endMarginDrag}
              onKeyDown={(event) => marginKeys(event, 'footer')}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-accent/40"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none relative h-1 w-10 rounded-full bg-accent shadow-lift"
              />
            </button>
          ) : null}
          {SLOTS.map(([key, anchor]) => {
            const text = texts.get(anchor);
            if (!text) return null;
            const fitted = fitLine(text, values.fontSize, 'sans', values.bold, 0, shown, marginPoints);
            const box = anchorToRect(shown, fitted.bounds, anchor, marginPoints);
            return (
              <button
                key={key}
                type="button"
                aria-label={s.editSlot(fields[key].label)}
                onClick={() => focusSlot(key)}
                className="pointer-events-auto absolute block cursor-pointer rounded-xs border border-transparent p-0 hover:border-accent-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                style={{
                  left: `${(box.x / shown.width) * 100}%`,
                  top: `${(1 - (box.y + box.height) / shown.height) * 100}%`,
                  width: `${(box.width / shown.width) * 100}%`,
                  height: `${(box.height / shown.height) * 100}%`,
                }}
              >
                <span
                  className="pointer-events-none absolute top-1/2 left-1/2 block whitespace-nowrap"
                  style={{
                    fontFamily: faceCss('sans'),
                    fontSize: `${Math.max(1, fitted.size * scale)}px`,
                    fontWeight: values.bold ? 700 : 400,
                    lineHeight: 1,
                    color: values.color,
                    transform: 'translate(-50%, -50%)',
                  }}
                >
                  {text}
                </span>
              </button>
            );
          })}
        </>
      )}
    />
  );

  const inspector = (
    <>
      <section ref={inspectorRef} className="flex flex-col gap-3">
        <h3 className="label-caps">{s.optionsTitle}</h3>
        <p className="text-xs text-ink-faint">{s.tokensHelp}</p>
        <FieldsForm
          fields={fields}
          values={values}
          onChange={(key, value) => changeField(key, value)}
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
            headline={saved ? s.done(saved.outputs.length, saved.stamped) : s.action}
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
