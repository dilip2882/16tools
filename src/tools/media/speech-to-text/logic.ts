import {
  toPlainText,
  toSrt,
  toTimestampedText,
  toVtt,
  type TranscriptionProgress,
  type TranscriptionResult,
} from "#/engines/speech-to-text";
import { baseName } from "#/lib/files";
import { formatBytes } from "#/lib/format";
import { code } from "#/lib/strings";
import { s } from "./strings";

export type ExportFormat = "txt" | "srt" | "vtt";

/** "Interview.MP4" -> "Interview-transcript.srt". */
export function outputName(inputName: string, format: ExportFormat): string {
  const stem = baseName(inputName.trim()) || code`audio`;
  return code`${stem}-transcript.${format}`;
}

/** A one-line status for the progress panel. */
export function progressLabel(progress: TranscriptionProgress | null): string {
  if (!progress) return s.preparing;
  const model = s.modelName(progress.model);
  const backend = s.backendName(progress.backend);
  switch (progress.stage) {
    case "preparing":
      return s.preparing;
    case "downloading":
      return s.downloading(
        model,
        formatBytes(progress.loaded ?? 0),
        progress.total === undefined ? undefined : formatBytes(progress.total),
      );
    case "loading":
      return s.loading(model, backend);
    case "running":
      return s.running(model, backend);
    case "done":
      return s.done(model, backend);
  }
}

/** 0 to 1 while downloading known bytes; null while the length is unknown or another stage. */
export function progressFraction(progress: TranscriptionProgress | null): number | null {
  if (!progress || progress.stage !== "downloading") return null;
  const total = progress.total ?? 0;
  if (!(total > 0)) return null;
  return Math.min(1, (progress.loaded ?? 0) / total);
}

/** The transcript as plain lines, or with a `[HH:MM:SS]` start time when toggled on. */
export function transcriptText(
  result: Pick<TranscriptionResult, "text" | "segments">,
  timestamps: boolean,
): string {
  if (timestamps) {
    const stamped = toTimestampedText(result.segments);
    if (stamped.length > 0) return stamped;
  }
  return toPlainText(result.segments) || result.text;
}

/** Text for a downloaded transcript or subtitle file. */
export function exportText(result: TranscriptionResult, format: ExportFormat): string {
  if (format === "txt") return transcriptText(result, false);
  if (format === "srt") return toSrt(result.segments, result.duration);
  return toVtt(result.segments, result.duration);
}
