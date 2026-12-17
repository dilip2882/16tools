import type { TranscriptSegment } from "./types";

function sanitize(seconds: number): number {
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

function toMillis(seconds: number): number {
  return Math.round(sanitize(seconds) * 1000);
}

function pad(value: number, size = 2): string {
  return String(value).padStart(size, "0");
}

interface TimeParts {
  hours: number;
  minutes: number;
  seconds: number;
  millis: number;
}

function timeParts(totalMs: number): TimeParts {
  const millis = totalMs % 1000;
  const totalSeconds = Math.floor(totalMs / 1000);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  return { hours, minutes, seconds, millis };
}

/** `HH:MM:SS,mmm` for SRT or `HH:MM:SS.mmm` for WebVTT, hours included. */
export function formatTimestamp(seconds: number, style: "srt" | "vtt"): string {
  const { hours, minutes, seconds: whole, millis } = timeParts(toMillis(seconds));
  const separator = style === "srt" ? "," : ".";
  return `${pad(hours)}:${pad(minutes)}:${pad(whole)}${separator}${pad(millis, 3)}`;
}

/** `HH:MM:SS` for a readable transcript line. */
export function formatClock(seconds: number): string {
  const { hours, minutes, seconds: whole } = timeParts(toMillis(seconds));
  return `${pad(hours)}:${pad(minutes)}:${pad(whole)}`;
}

export function normalizeSegmentText(text: string): string {
  return text.replaceAll(/\s+/g, " ").trim();
}

interface Cue {
  start: number;
  end: number;
  text: string;
}

function cuesOf(segments: readonly TranscriptSegment[], duration: number): Cue[] {
  const fallbackEnd = sanitize(duration);
  const cues: Cue[] = [];
  for (const segment of segments) {
    const text = normalizeSegmentText(segment.text);
    if (text.length === 0) continue;
    const start = sanitize(segment.start);
    const rawEnd = segment.end === null ? fallbackEnd : sanitize(segment.end);
    const end = rawEnd > start ? rawEnd : start;
    cues.push({ start, end, text });
  }
  return cues;
}

/** The transcript as one line per spoken segment. */
export function toPlainText(segments: readonly TranscriptSegment[]): string {
  const lines: string[] = [];
  for (const segment of segments) {
    const text = normalizeSegmentText(segment.text);
    if (text.length > 0) lines.push(text);
  }
  return lines.join("\n");
}

/** The transcript with a `[HH:MM:SS]` start time on each line. */
export function toTimestampedText(segments: readonly TranscriptSegment[]): string {
  const lines: string[] = [];
  for (const segment of segments) {
    const text = normalizeSegmentText(segment.text);
    if (text.length > 0) lines.push(`[${formatClock(segment.start)}] ${text}`);
  }
  return lines.join("\n");
}

/** SubRip cues. A null end timestamp on the final segment uses the audio duration. */
export function toSrt(segments: readonly TranscriptSegment[], duration: number): string {
  const cues = cuesOf(segments, duration);
  if (cues.length === 0) return "";
  const blocks = cues.map(
    (cue, index) =>
      `${index + 1}\n${formatTimestamp(cue.start, "srt")} --> ${formatTimestamp(cue.end, "srt")}\n${cue.text}`,
  );
  return `${blocks.join("\n\n")}\n`;
}

/** WebVTT cues with the required header. A null end timestamp uses the audio duration. */
export function toVtt(segments: readonly TranscriptSegment[], duration: number): string {
  const cues = cuesOf(segments, duration);
  if (cues.length === 0) return "WEBVTT\n";
  const blocks = cues.map(
    (cue) =>
      `${formatTimestamp(cue.start, "vtt")} --> ${formatTimestamp(cue.end, "vtt")}\n${cue.text}`,
  );
  return `WEBVTT\n\n${blocks.join("\n\n")}\n`;
}
