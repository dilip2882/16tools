import { describe, expect, it } from "vitest";
import { isModelId, MODEL_IDS, MODELS, modelSpec, parseModelId, parseTask } from "./models";

describe("model choices", () => {
  it("lists both model ids", () => {
    expect(MODEL_IDS).toEqual(["english", "multilingual"]);
    expect(isModelId("english")).toBe(true);
    expect(isModelId("multilingual")).toBe(true);
    expect(isModelId("huge")).toBe(false);
  });

  it("parses explicit ids and defaults everything else to english", () => {
    expect(parseModelId("english")).toBe("english");
    expect(parseModelId("multilingual")).toBe("multilingual");
    expect(parseModelId("")).toBe("english");
    expect(parseModelId(null)).toBe("english");
    expect(parseModelId(undefined)).toBe("english");
    expect(parseModelId("huge")).toBe("english");
  });

  it("parses tasks with transcribe as the default", () => {
    expect(parseTask("transcribe")).toBe("transcribe");
    expect(parseTask("translate")).toBe("translate");
    expect(parseTask("")).toBe("transcribe");
    expect(parseTask(null)).toBe("transcribe");
    expect(parseTask("other")).toBe("transcribe");
  });

  it("pins the Hugging Face repositories, revisions and q8 file sizes", () => {
    expect(modelSpec("english")).toEqual({
      id: "english",
      label: "English (fast)",
      repo: "onnx-community/whisper-tiny.en",
      revision: "794207fec2761281fe63a23a94b7e9f53a4efbc1",
      encoderFile: "onnx/encoder_model_quantized.onnx",
      decoderFile: "onnx/decoder_model_merged_quantized.onnx",
      encoderBytes: 10_124_993,
      decoderBytes: 30_718_858,
      bytes: 40_843_851,
    });
    expect(modelSpec("multilingual")).toEqual({
      id: "multilingual",
      label: "Any language",
      repo: "onnx-community/whisper-base",
      revision: "27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c",
      encoderFile: "onnx/encoder_model_quantized.onnx",
      decoderFile: "onnx/decoder_model_merged_quantized.onnx",
      encoderBytes: 23_201_314,
      decoderBytes: 53_693_315,
      bytes: 76_894_629,
    });
    for (const spec of Object.values(MODELS)) {
      expect(spec.encoderBytes + spec.decoderBytes).toBe(spec.bytes);
    }
    expect(MODELS.english.bytes).toBeLessThan(MODELS.multilingual.bytes);
  });
});
