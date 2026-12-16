'use client';

import { Download, ImageUp, Play, Square } from 'lucide-react';
import { useState } from 'react';
import type {
  ModelChoice,
  RemovalProgress,
  RemovalResult,
} from '@/engines/background-removal';
import { cx } from '@/lib/cx';
import { downloadBlob } from '@/lib/download';
import { formatBytes } from '@/lib/format';
import { limitStrings } from '@/strings/limits';
import {
  Button,
  Dropzone,
  EmptyState,
  ErrorNotice,
  FieldsForm,
  Notice,
  Pane,
  ProgressBar,
  Segmented,
  ToolLayout,
  useCleanupValue,
  useFieldValues,
  useInputLimits,
  useObjectUrl,
  useRunShortcut,
  useStoredState,
  useToolRuntime,
} from '@/ui';
import {
  backgroundHex,
  outputName,
  progressFraction,
  progressLabel,
  storedModelChoice,
} from './logic';
import { fields, styleFields } from './options';
import { s } from './strings';

interface Intake {
  refused: string[];
  warnings: string[];
}

export default function RemoveBackground() {
  const runtime = useToolRuntime();
  const accept = runtime?.files?.accept ?? ['image/*'];
  const limits = useInputLimits();
  const { values, set } = useFieldValues(styleFields);
  const [model, setModel] = useStoredState<ModelChoice>(
    'image/remove-background:model',
    'auto',
    storedModelChoice,
  );
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<RemovalResult | null>(null);
  const [progress, setProgress] = useState<RemovalProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<Error | null>(null);
  const [intake, setIntake] = useState<Intake | null>(null);
  const [controller, setController] = useState<AbortController | null>(null);
  useCleanupValue(controller, (current) => {
    if (current) current.abort();
  });

  const sourceUrl = useObjectUrl(file);
  const resultUrl = useObjectUrl(result?.blob ?? null);
  const previewBackground = backgroundHex(values.background, values.color);
  const canRun = file !== null && !running;
  const runKeys = useRunShortcut(
    canRun
      ? () => {
          void run();
        }
      : undefined,
  );

  function takeFiles(files: File[]): void {
    const admitted = limits.admit(files);
    setIntake(
      admitted.refused.length > 0 || admitted.warnings.length > 0
        ? { refused: admitted.refused, warnings: admitted.warnings }
        : null,
    );
    const next = admitted.accepted[0];
    if (!next) return;
    setFile(next);
    setResult(null);
    setProgress(null);
    setFailure(null);
  }

  function changeModel(next: ModelChoice): void {
    setModel(next);
    setResult(null);
    setProgress(null);
    setFailure(null);
  }

  function cancel(): void {
    controller?.abort();
  }

  async function run(): Promise<void> {
    if (!file || running) return;
    const abort = new AbortController();
    setController(abort);
    setRunning(true);
    setFailure(null);
    setResult(null);
    setProgress(null);
    setIntake(null);
    try {
      const { removeBackground } = await import('@/engines/background-removal');
      if (abort.signal.aborted) return;
      const output = await removeBackground(file, {
        model,
        signal: abort.signal,
        onProgress: (event) => {
          if (!abort.signal.aborted) setProgress(event);
        },
      });
      if (abort.signal.aborted) return;
      setResult(output);
      setProgress({ stage: 'done', model: output.model, backend: output.backend });
    } catch (error) {
      if (abort.signal.aborted) return;
      setFailure(error instanceof Error ? error : new Error(String(error)));
    } finally {
      setRunning(false);
    }
  }

  async function save(): Promise<void> {
    if (!result || !file) return;
    const name = outputName(file.name);
    const hex = backgroundHex(values.background, values.color);
    try {
      if (!hex) {
        downloadBlob(result.blob, name);
        return;
      }
      const { convertImage } = await import('@/engines/image-canvas');
      const converted = await convertImage(result.blob, {
        type: 'image/png',
        background: hex,
      });
      downloadBlob(converted.blob, name);
    } catch (error) {
      setFailure(error instanceof Error ? error : new Error(String(error)));
    }
  }

  const downloadName = file ? outputName(file.name) : '';
  const showProgress = running || progress !== null;

  return (
    <ToolLayout className="lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        <Dropzone
          accept={accept}
          multiple={false}
          onFiles={takeFiles}
          title={file ? s.replaceImage : s.dropTitle}
          hint={file ? undefined : s.dropHint}
          compact={file !== null}
          disabled={running}
        />

        {intake && intake.refused.length > 0 ? (
          <Notice
            tone="danger"
            role="alert"
            title={limitStrings.refusedTitle(intake.refused.length)}
          >
            <ul className="flex flex-col gap-0.5">
              {intake.refused.map((reason, index) => (
                <li key={`${reason}-${index}`}>{reason}</li>
              ))}
            </ul>
          </Notice>
        ) : null}
        {intake && intake.warnings.length > 0 ? (
          <Notice tone="warn" role="status" title={limitStrings.warningTitle}>
            <ul className="flex flex-col gap-0.5">
              {intake.warnings.map((warning, index) => (
                <li key={`${warning}-${index}`}>{warning}</li>
              ))}
            </ul>
          </Notice>
        ) : null}

        <Notice tone="info" title={s.firstUseTitle}>
          {s.firstUseBody}
        </Notice>

        <Pane title={s.optionsTitle}>
          <div className="flex flex-col gap-4">
            <Segmented
              label={fields.model.label}
              options={fields.model.options}
              value={model}
              hint={fields.model.help}
              onChange={changeModel}
            />
            <FieldsForm fields={styleFields} values={values} onChange={set} layout="stack" />
          </div>
        </Pane>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={running ? 'secondary' : 'primary'}
            size="lg"
            icon={running ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
            aria-keyshortcuts={runKeys ? 'Control+Enter Meta+Enter' : undefined}
            title={runKeys && canRun ? s.withShortcut(s.action, runKeys) : undefined}
            disabled={!running && !canRun}
            onClick={running ? cancel : () => void run()}
          >
            {running ? s.cancel : result ? s.again : s.action}
          </Button>
          {runKeys && canRun ? (
            <span className="text-[13px] text-ink-faint">{runKeys}</span>
          ) : null}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {showProgress ? (
          <div
            role="status"
            aria-live="polite"
            aria-label={s.progressLabel}
            className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 shadow-lift"
          >
            <span className="text-sm font-medium text-ink">{progressLabel(progress)}</span>
            {running ? (
              <ProgressBar value={progressFraction(progress)} label={s.progressLabel} />
            ) : null}
          </div>
        ) : null}

        {failure ? <ErrorNotice error={failure} onRetry={() => void run()} /> : null}

        {file ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Pane
              title={s.originalTitle}
              flush
              footer={
                <span>{s.fileSize(formatBytes(file.size))}</span>
              }
            >
              <div className="flex min-h-48 items-center justify-center overflow-auto bg-sunken p-3">
                {sourceUrl ? (
                  <img
                    src={sourceUrl}
                    alt={s.originalAlt}
                    className="h-auto max-h-[30rem] w-auto max-w-full rounded-xs shadow-lift"
                  />
                ) : null}
              </div>
            </Pane>

            <Pane
              title={s.resultTitle}
              flush
              actions={
                result ? (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Download aria-hidden="true" />}
                    aria-label={s.downloadNamed(downloadName)}
                    onClick={() => void save()}
                  >
                    {s.download}
                  </Button>
                ) : undefined
              }
              footer={
                result ? (
                  <>
                    <span>{s.pixels(result.width, result.height)}</span>
                    <span>
                      {s.modelName(result.model)} · {s.backendName(result.backend)}
                    </span>
                  </>
                ) : undefined
              }
            >
              {result && resultUrl ? (
                <div
                  className={cx(
                    'flex max-h-[34rem] min-h-48 items-center justify-center overflow-auto p-4',
                    previewBackground === null && 'checker',
                  )}
                  style={
                    previewBackground === null ? undefined : { backgroundColor: previewBackground }
                  }
                >
                  <img
                    src={resultUrl}
                    alt={s.resultAlt}
                    className="h-auto max-h-[30rem] w-auto max-w-full rounded-xs shadow-lift"
                  />
                </div>
              ) : (
                <EmptyState icon={<ImageUp aria-hidden="true" />} title={s.emptyTitle}>
                  {s.emptyHint}
                </EmptyState>
              )}
            </Pane>
          </div>
        ) : (
          <Pane title={s.previewTitle}>
            <EmptyState icon={<ImageUp aria-hidden="true" />} title={s.emptyTitle}>
              {s.emptyHint}
            </EmptyState>
          </Pane>
        )}
      </div>
    </ToolLayout>
  );
}
