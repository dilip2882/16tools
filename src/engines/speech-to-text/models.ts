import type { ModelId, Task } from "./types";

export interface ModelSpec {
  readonly id: ModelId;
  readonly label: string;
  readonly repo: string;
  readonly revision: string;
  readonly encoderFile: string;
  readonly decoderFile: string;
  readonly encoderBytes: number;
  readonly decoderBytes: number;
  readonly bytes: number;
}

/** Pinned q8 Whisper weights (Apache-2.0 / MIT), fetched from huggingface.co at these commits. */
export const MODELS: Readonly<Record<ModelId, ModelSpec>> = {
  english: {
    id: "english",
    label: "English (fast)",
    repo: "onnx-community/whisper-tiny.en",
    revision: "794207fec2761281fe63a23a94b7e9f53a4efbc1",
    encoderFile: "onnx/encoder_model_quantized.onnx",
    decoderFile: "onnx/decoder_model_merged_quantized.onnx",
    encoderBytes: 10_124_993,
    decoderBytes: 30_718_858,
    bytes: 40_843_851,
  },
  multilingual: {
    id: "multilingual",
    label: "Any language",
    repo: "onnx-community/whisper-base",
    revision: "27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c",
    encoderFile: "onnx/encoder_model_quantized.onnx",
    decoderFile: "onnx/decoder_model_merged_quantized.onnx",
    encoderBytes: 23_201_314,
    decoderBytes: 53_693_315,
    bytes: 76_894_629,
  },
};

export const MODEL_IDS = ["english", "multilingual"] as const;

export function modelSpec(id: ModelId): ModelSpec {
  return MODELS[id];
}

export function isModelId(value: string): value is ModelId {
  return value === "english" || value === "multilingual";
}

export function parseModelId(value: string | null | undefined): ModelId {
  if (value && isModelId(value)) return value;
  return "english";
}

export function parseTask(value: string | null | undefined): Task {
  return value === "translate" ? "translate" : "transcribe";
}
