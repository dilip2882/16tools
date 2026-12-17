import { defineStrings } from "#/lib/strings";

export const s = defineStrings("engines/speech-to-text", {
  modelFailed: "The speech recognition model could not be loaded or run.",
  offlineFirstUse: (model: string) =>
    `The ${model} model has not been downloaded yet, and this device is offline. Connect to the internet once to fetch it from Hugging Face; it is then cached here.`,
  runtimeFailed: "Transcribing the audio failed on this device.",
  workerFailed: "The speech recognition worker could not start.",
  resultLost: "The speech recognition worker stopped before returning a result.",
  cannotDecode: "This file could not be decoded as audio.",
  cannotDecodeDetail:
    "The browser's audio decoder could not read the sound in this file. Try an MP3, WAV, M4A, OGG, FLAC or a common video format in Chrome.",
  noAudio: "This file has no audio to transcribe.",
  noWebAudio: "This browser does not support Web Audio, which this tool needs to decode the file.",
  badOutput: "The model returned an unexpected transcription result.",
});
