import { describe, expect, it } from "vitest";
import type { TranscriptionResult } from "#/engines/speech-to-text";
import {
  exportText,
  outputName,
  progressFraction,
  progressLabel,
  transcriptText,
} from "./logic";

const RESULT: TranscriptionResult = {
  text: "Morning.\nCafé second line",
  segments: [
    { start: 0, end: 2, text: "Morning." },
    { start: 65, end: null, text: "Café second line" },
  ],
  duration: 70,
  model: "english",
  backend: "wasm",
};

describe("outputName", () => {
  it("names each download after the source, Unicode included", () => {
    expect(outputName("Interview.MP4", "srt")).toBe("Interview-transcript.srt");
    expect(outputName("café ☕.mp3", "vtt")).toBe("café ☕-transcript.vtt");
    expect(outputName("archive.tar.wav", "txt")).toBe("archive.tar-transcript.txt");
    expect(outputName("   ", "txt")).toBe("audio-transcript.txt");
  });
});

describe("progress helpers", () => {
  it("labels each stage", () => {
    expect(progressLabel(null)).toBe("Preparing the audio");
    expect(progressLabel({ stage: "preparing", model: "english", backend: "wasm" })).toBe(
      "Preparing the audio",
    );
    expect(
      progressLabel({
        stage: "downloading",
        model: "multilingual",
        backend: "webgpu",
        loaded: 1024 * 1024,
        total: 4 * 1024 * 1024,
      }),
    ).toBe("Downloading the Any language model: 1 MB of 4 MB");
    expect(
      progressLabel({ stage: "downloading", model: "english", backend: "wasm", loaded: 2048 }),
    ).toBe("Downloading the English (fast) model: 2 KB received");
    expect(progressLabel({ stage: "loading", model: "english", backend: "wasm" })).toBe(
      "Loading English (fast) on WebAssembly",
    );
    expect(progressLabel({ stage: "running", model: "multilingual", backend: "webgpu" })).toBe(
      "Transcribing with Any language on WebGPU",
    );
    expect(progressLabel({ stage: "done", model: "english", backend: "wasm" })).toBe(
      "Transcript ready (English (fast) on WebAssembly)",
    );
  });

  it("measures download fractions", () => {
    expect(progressFraction(null)).toBeNull();
    expect(progressFraction({ stage: "running", model: "english", backend: "wasm" })).toBeNull();
    expect(
      progressFraction({
        stage: "downloading",
        model: "english",
        backend: "wasm",
        loaded: 1024,
        total: 4096,
      }),
    ).toBe(0.25);
    expect(
      progressFraction({ stage: "downloading", model: "english", backend: "wasm", loaded: 10 }),
    ).toBeNull();
  });
});

describe("transcript output", () => {
  it("switches between plain lines and timestamped lines", () => {
    expect(transcriptText(RESULT, false)).toBe("Morning.\nCafé second line");
    expect(transcriptText(RESULT, true)).toBe(
      "[00:00:00] Morning.\n[00:01:05] Café second line",
    );
  });

  it("falls back to the model text when there are no segments", () => {
    expect(transcriptText({ text: "Raw text", segments: [] }, false)).toBe("Raw text");
    expect(transcriptText({ text: "Raw text", segments: [] }, true)).toBe("Raw text");
  });

  it("exports plain text, SRT and WebVTT with the audio duration for an open end", () => {
    expect(exportText(RESULT, "txt")).toBe("Morning.\nCafé second line");
    expect(exportText(RESULT, "srt")).toBe(
      "1\n00:00:00,000 --> 00:00:02,000\nMorning.\n\n2\n00:01:05,000 --> 00:01:10,000\nCafé second line\n",
    );
    expect(exportText(RESULT, "vtt")).toBe(
      "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nMorning.\n\n00:01:05.000 --> 00:01:10.000\nCafé second line\n",
    );
  });
});
