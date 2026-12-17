/**
 * Speech-to-text engine: transcribe audio or a video's soundtrack on the device with OpenAI
 * Whisper, using @huggingface/transformers in a Web Worker. Importing this module is cheap;
 * the runtime loads lazily inside the worker when transcription starts.
 */
export { SAMPLE_RATE } from "./constants";
export { decodeAudioFile } from "./decode";
export {
  formatClock,
  formatTimestamp,
  normalizeSegmentText,
  toPlainText,
  toSrt,
  toTimestampedText,
  toVtt,
} from "./format";
export {
  isLanguageCode,
  languageLabel,
  languageOptions,
  LANGUAGES,
  parseLanguage,
  type LanguageCode,
} from "./languages";
export {
  isModelId,
  MODEL_IDS,
  MODELS,
  modelSpec,
  parseModelId,
  parseTask,
  type ModelSpec,
} from "./models";
export {
  GPU_MIN_BUFFER_BYTES,
  GPU_MIN_STORAGE_BYTES,
  planBackends,
} from "./plan";
export { transcribe } from "./run";
export type {
  Backend,
  ModelId,
  Task,
  TranscribeOptions,
  TranscriptSegment,
  TranscriptionProgress,
  TranscriptionResult,
  TranscriptionStage,
} from "./types";
