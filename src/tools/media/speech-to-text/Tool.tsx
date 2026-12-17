import { AudioLines, Play, Square } from "lucide-react";
import { useState } from "react";
import type {
  TranscriptionProgress,
  TranscriptionResult,
} from "#/engines/speech-to-text";
import { formatBytes, formatDuration } from "#/lib/format";
import { limitStrings } from "#/strings/limits";
import {
  Button,
  CopyButton,
  DownloadButton,
  Dropzone,
  EmptyState,
  ErrorNotice,
  FieldsForm,
  FileName,
  Notice,
  Pane,
  ProgressBar,
  Toggle,
  ToolLayout,
  useCleanupValue,
  useFieldValues,
  useInputLimits,
  useRunShortcut,
  useToolRuntime,
} from "#/ui";
import { exportText, outputName, progressFraction, progressLabel, transcriptText } from "./logic";
import { fields } from "./options";
import { s } from "./strings";

interface Intake {
  refused: string[];
  warnings: string[];
}

export default function SpeechToText() {
  const runtime = useToolRuntime();
  const accept = runtime?.files?.accept ?? ["audio/*", "video/*"];
  const limits = useInputLimits();
  const { values, set } = useFieldValues(fields);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<TranscriptionResult | null>(null);
  const [progress, setProgress] = useState<TranscriptionProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<Error | null>(null);
  const [intake, setIntake] = useState<Intake | null>(null);
  const [controller, setController] = useState<AbortController | null>(null);
  const [showTimestamps, setShowTimestamps] = useState(false);
  useCleanupValue(controller, (current) => {
    if (current) current.abort();
  });

  const canRun = file !== null && !running;
  const runKeys = useRunShortcut(
    canRun
      ? () => {
          void run();
        }
      : undefined,
  );

  function clearOutcome(): void {
    setResult(null);
    setProgress(null);
    setFailure(null);
  }

  function changeOption<K extends keyof typeof fields>(key: K, value: (typeof values)[K]): void {
    set(key, value);
    clearOutcome();
  }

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
    setShowTimestamps(false);
    clearOutcome();
  }

  function cancel(): void {
    controller?.abort();
  }

  async function run(): Promise<void> {
    if (!file || running) return;
    const abort = new AbortController();
    setController(abort);
    setRunning(true);
    clearOutcome();
    setIntake(null);
    try {
      const { parseLanguage, parseModelId, parseTask, transcribe } = await import(
        "#/engines/speech-to-text"
      );
      if (abort.signal.aborted) return;
      const output = await transcribe(file, {
        model: parseModelId(values.model),
        language: parseLanguage(values.language),
        task: parseTask(values.task),
        signal: abort.signal,
        onProgress: (event) => {
          if (!abort.signal.aborted) setProgress(event);
        },
      });
      if (abort.signal.aborted) return;
      setResult(output);
      setProgress({ stage: "done", model: output.model, backend: output.backend });
    } catch (error) {
      if (abort.signal.aborted) return;
      setFailure(error instanceof Error ? error : new Error(String(error)));
    } finally {
      setRunning(false);
    }
  }

  const showProgress = running || progress !== null;
  const displayText = result ? transcriptText(result, showTimestamps) : "";
  const plainText = result ? exportText(result, "txt") : "";
  const srtText = result ? exportText(result, "srt") : "";
  const vttText = result ? exportText(result, "vtt") : "";

  return (
    <ToolLayout className="lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        <Dropzone
          accept={accept}
          multiple={false}
          onFiles={takeFiles}
          title={file ? s.replaceFile : s.dropTitle}
          hint={file ? undefined : s.dropHint}
          compact={file !== null}
          disabled={running}
        />

        {file ? (
          <div className="flex min-w-0 items-center justify-between gap-2 text-[13px] text-ink-soft">
            <FileName name={file.name} className="min-w-0" />
            <span className="shrink-0 font-mono text-2xs text-ink-faint tabular">
              {formatBytes(file.size)}
            </span>
          </div>
        ) : null}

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
          <FieldsForm fields={fields} values={values} onChange={changeOption} layout="stack" />
        </Pane>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={running ? "secondary" : "primary"}
            size="lg"
            icon={running ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
            aria-keyshortcuts={runKeys ? "Control+Enter Meta+Enter" : undefined}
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

        <Pane
          title={s.resultTitle}
          flush
          footer={
            result ? (
              <>
                <span>{formatDuration(result.duration)}</span>
                <span>{s.segments(result.segments.length)}</span>
                <span>
                  {s.modelOnBackend(s.modelName(result.model), s.backendName(result.backend))}
                </span>
              </>
            ) : undefined
          }
        >
          {result && file ? (
            <div className="flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
                <Toggle
                  label={s.timestamps}
                  checked={showTimestamps}
                  onChange={setShowTimestamps}
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <CopyButton text={displayText} label={s.copy} what={s.copyTranscript} />
                  <DownloadButton
                    filename={outputName(file.name, "txt")}
                    content={plainText}
                    type="text/plain"
                    label={s.downloadTxt}
                    what={s.downloadNamed(outputName(file.name, "txt"))}
                  />
                  <DownloadButton
                    filename={outputName(file.name, "srt")}
                    content={srtText}
                    type="application/x-subrip"
                    label={s.downloadSrt}
                    what={s.downloadNamed(outputName(file.name, "srt"))}
                  />
                  <DownloadButton
                    filename={outputName(file.name, "vtt")}
                    content={vttText}
                    type="text/vtt"
                    label={s.downloadVtt}
                    what={s.downloadNamed(outputName(file.name, "vtt"))}
                  />
                </div>
              </div>
              {displayText ? (
                <div className="max-h-[34rem] overflow-auto p-4" aria-live="polite">
                  <pre
                    tabIndex={0}
                    aria-label={s.transcriptLabel}
                    className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-ink"
                  >
                    {displayText}
                  </pre>
                </div>
              ) : (
                <div className="p-4" aria-live="polite">
                  <p className="text-sm text-ink-soft">{s.noSpeech}</p>
                </div>
              )}
            </div>
          ) : (
            <EmptyState icon={<AudioLines aria-hidden="true" />} title={s.emptyTitle}>
              {s.emptyHint}
            </EmptyState>
          )}
        </Pane>
      </div>
    </ToolLayout>
  );
}
