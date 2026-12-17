import { describe, expect, it } from "vitest";
import {
  formatClock,
  formatTimestamp,
  normalizeSegmentText,
  toPlainText,
  toSrt,
  toTimestampedText,
  toVtt,
} from "./format";
import type { TranscriptSegment } from "./types";

const SEGMENTS: TranscriptSegment[] = [
  { start: 0, end: 2.5, text: "  Morning.  " },
  { start: 65.25, end: 3661.234, text: "Café ☕\nsecond line" },
  { start: 3, end: 4, text: "   " },
];

describe("timestamp helpers", () => {
  it("formats SRT and WebVTT timestamps with milliseconds and hours", () => {
    expect(formatTimestamp(0, "srt")).toBe("00:00:00,000");
    expect(formatTimestamp(3661.234, "srt")).toBe("01:01:01,234");
    expect(formatTimestamp(3661.234, "vtt")).toBe("01:01:01.234");
    expect(formatTimestamp(65.25, "vtt")).toBe("00:01:05.250");
    expect(formatTimestamp(59.999, "srt")).toBe("00:00:59,999");
  });

  it("clamps negative and non-finite times to zero", () => {
    expect(formatTimestamp(-3, "srt")).toBe("00:00:00,000");
    expect(formatTimestamp(Number.NaN, "vtt")).toBe("00:00:00.000");
    expect(formatClock(-1)).toBe("00:00:00");
  });

  it("formats a readable clock including hours", () => {
    expect(formatClock(0)).toBe("00:00:00");
    expect(formatClock(3725.9)).toBe("01:02:05");
  });
});

describe("plain text helpers", () => {
  it("trims, collapses whitespace and skips empty segments", () => {
    expect(normalizeSegmentText(" a \n  b ")).toBe("a b");
    expect(toPlainText(SEGMENTS)).toBe("Morning.\nCafé ☕ second line");
    expect(toPlainText([])).toBe("");
  });

  it("adds a bracketed start clock when timestamps are shown", () => {
    expect(toTimestampedText(SEGMENTS)).toBe(
      "[00:00:00] Morning.\n[00:01:05] Café ☕ second line",
    );
    expect(toTimestampedText([])).toBe("");
  });
});

describe("SRT output", () => {
  it("numbers cues and writes comma milliseconds", () => {
    expect(toSrt(SEGMENTS.slice(0, 2), 70)).toBe(
      "1\n00:00:00,000 --> 00:00:02,500\nMorning.\n\n2\n00:01:05,250 --> 01:01:01,234\nCafé ☕ second line\n",
    );
  });

  it("uses the audio duration for a null final end timestamp", () => {
    const segments: TranscriptSegment[] = [
      { start: 1.5, end: 2, text: "One" },
      { start: 2, end: null, text: "Last" },
    ];
    expect(toSrt(segments, 4.25)).toBe(
      "1\n00:00:01,500 --> 00:00:02,000\nOne\n\n2\n00:00:02,000 --> 00:00:04,250\nLast\n",
    );
  });

  it("returns an empty string with no spoken segments", () => {
    expect(toSrt([], 10)).toBe("");
    expect(toSrt([{ start: 0, end: 1, text: "   " }], 10)).toBe("");
  });
});

describe("WebVTT output", () => {
  it("starts with WEBVTT and uses dot milliseconds", () => {
    expect(toVtt(SEGMENTS.slice(0, 2), 70)).toBe(
      "WEBVTT\n\n00:00:00.000 --> 00:00:02.500\nMorning.\n\n00:01:05.250 --> 01:01:01.234\nCafé ☕ second line\n",
    );
  });

  it("uses the audio duration for a null end timestamp and handles silence", () => {
    expect(toVtt([{ start: 2, end: null, text: "Last" }], 4.25)).toBe(
      "WEBVTT\n\n00:00:02.000 --> 00:00:04.250\nLast\n",
    );
    expect(toVtt([], 4)).toBe("WEBVTT\n");
  });
});
