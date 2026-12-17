import type { Backend, ModelId } from "#/engines/speech-to-text";
import { defineStrings } from "#/lib/strings";

export const s = defineStrings("media/speech-to-text", {
  model: "Model",
  modelEnglish: "English (fast)",
  modelMultilingual: "Any language",
  modelHelp:
    "English (fast) is the smaller, quicker model for English speech; Any language handles other languages and translation.",
  language: "Language",
  languageHelp: "The spoken language. Picking it helps accuracy when it is not English.",
  task: "Task",
  taskTranscribe: "Transcribe",
  taskTranslate: "Translate to English",
  taskHelp: "Translate writes English text from speech in another language.",
  optionsTitle: "Options",
  dropTitle: "Drop an audio or video file here",
  dropHint: "MP3, WAV, M4A, OGG, FLAC, or a video with sound. Nothing is uploaded.",
  replaceFile: "Replace file",
  firstUseTitle: "The model downloads once from Hugging Face",
  firstUseBody:
    "English (fast) is about 39 MB and Any language about 73 MB. Your browser caches the chosen model for next time. Your audio or video never leaves this device: it is decoded and transcribed here.",
  preparing: "Preparing the audio",
  downloading: (model: string, loaded: string, total: string | undefined) =>
    total
      ? `Downloading the ${model} model: ${loaded} of ${total}`
      : `Downloading the ${model} model: ${loaded} received`,
  loading: (model: string, backend: string) => `Loading ${model} on ${backend}`,
  running: (model: string, backend: string) => `Transcribing with ${model} on ${backend}`,
  done: (model: string, backend: string) => `Transcript ready (${model} on ${backend})`,
  action: "Transcribe",
  again: "Transcribe again",
  cancel: "Cancel",
  progressLabel: "Transcribing audio",
  resultTitle: "Transcript",
  transcriptLabel: "Transcript text",
  emptyTitle: "Your transcript appears here",
  emptyHint:
    "Choose an audio or video file, pick a model, then press Transcribe. The first run downloads the model once.",
  noSpeech: "No speech was detected in this file.",
  timestamps: "Show timestamps",
  copy: "Copy",
  copyTranscript: "Copy transcript",
  downloadTxt: ".txt",
  downloadSrt: ".srt",
  downloadVtt: ".vtt",
  downloadNamed: (name: string) => `Download ${name}`,
  modelName: (model: ModelId) => (model === "english" ? "English (fast)" : "Any language"),
  backendName: (backend: Backend) => (backend === "webgpu" ? "WebGPU" : "WebAssembly"),
  modelOnBackend: (model: string, backend: string) => `${model} · ${backend}`,
  segments: (count: number) => (count === 1 ? "1 segment" : `${count} segments`),
  withShortcut: (action: string, keys: string) => `${action} (${keys})`,
});
