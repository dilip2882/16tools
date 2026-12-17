import type { LanguageCode } from "./languages";

export type ModelId = "english" | "multilingual";
export type Backend = "webgpu" | "wasm";
export type Task = "transcribe" | "translate";
export type TranscriptionStage = "preparing" | "downloading" | "loading" | "running" | "done";

/** One timed piece of speech, in seconds. `end` is null when the model left it open. */
export interface TranscriptSegment {
  start: number;
  end: number | null;
  text: string;
}

export interface TranscriptionProgress {
  stage: TranscriptionStage;
  model: ModelId;
  backend: Backend;
  /** Bytes received so far while downloading the model files. */
  loaded?: number;
  /** Total bytes when known. */
  total?: number;
}

export interface TranscriptionResult {
  text: string;
  segments: TranscriptSegment[];
  /** Audio length in seconds. */
  duration: number;
  model: ModelId;
  backend: Backend;
}

export interface TranscribeOptions {
  /** `english` is the smaller Whisper tiny.en model; `multilingual` is Whisper base. */
  model?: ModelId;
  /** Whisper language code, or `auto` to leave it to the model. Ignored by the English model. */
  language?: LanguageCode;
  /** Transcribe or translate to English. Ignored by the English model. */
  task?: Task;
  signal?: AbortSignal;
  onProgress?: (event: TranscriptionProgress) => void;
}
