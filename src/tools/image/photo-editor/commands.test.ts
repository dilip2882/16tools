import { describe, expect, test } from "vite-plus/test";

import {
  applyCommand,
  applyOperations,
  COMMAND_NAMES,
  COMMAND_REFERENCE,
  COMMANDS,
  commandSchema,
  getState,
  MAX_OPERATIONS,
  parseOperations,
  validateCommandArgs,
} from "./commands";
import {
  ADJUSTMENT_KEYS,
  BLEND_MODES,
  commitDoc,
  DEFAULT_ADJUSTMENTS,
  FILTER_IDS,
  initialDoc,
  initialHistory,
  layerBounds,
  outputSize,
  undoDoc,
  type PhotoDoc,
  type Pixels,
  type Size,
} from "./logic";

const SOURCE: Size = { width: 400, height: 200 };

function freshDoc(): PhotoDoc {
  return initialDoc(SOURCE);
}

function withText(current: PhotoDoc, text: string): PhotoDoc {
  return applyCommand(current, "add_text", { text, x: 0.1, y: 0.1 });
}

function layeredDoc(): PhotoDoc {
  let current = freshDoc();
  current = withText(current, "First");
  current = applyCommand(current, "draw_shape", {
    kind: "rect",
    x: 0.1,
    y: 0.1,
    width: 0.2,
    height: 0.2,
  });
  return applyCommand(current, "draw_shape", {
    kind: "line",
    x: 0.1,
    y: 0.25,
    to_x: 0.9,
    to_y: 0.75,
  });
}

describe("command registry", () => {
  test("lists every command with fields, schema and reference text", () => {
    expect(COMMAND_NAMES).toEqual([
      "set_adjustment",
      "apply_filter",
      "crop",
      "rotate",
      "flip",
      "straighten",
      "add_text",
      "draw_shape",
      "update_layer",
      "delete_layer",
      "reorder_layer",
      "resize",
      "auto_enhance",
      "set_layer_opacity",
      "set_blend_mode",
      "duplicate_layer",
      "ai_edit",
      "reset",
    ]);
    expect(COMMANDS.map((command) => command.name)).toEqual([...COMMAND_NAMES]);
    for (const name of COMMAND_NAMES) {
      expect(COMMAND_REFERENCE).toContain(name);
    }
    const adjustment = COMMANDS.find((command) => command.name === "set_adjustment");
    expect(adjustment).toBeDefined();
    if (adjustment) {
      const schema = commandSchema(adjustment);
      expect(schema.required).toEqual(["adjustment", "value"]);
      expect(schema.properties.adjustment?.enum).toEqual(ADJUSTMENT_KEYS);
      expect(schema.properties.value).toMatchObject({
        type: "number",
        minimum: -100,
        maximum: 100,
      });
      expect(schema.additionalProperties).toBe(false);
    }
    const reset = COMMANDS.find((command) => command.name === "reset");
    expect(reset).toBeDefined();
    if (reset) {
      expect(commandSchema(reset).properties).toEqual({});
      expect(commandSchema(reset).required).toBeUndefined();
    }
  });

  test("every command returns a new document and keeps the original untouched", () => {
    const start = freshDoc();
    const snapshot = JSON.stringify(start);
    const changed = applyCommand(start, "set_adjustment", { adjustment: "exposure", value: 20 });
    expect(changed).not.toBe(start);
    expect(JSON.stringify(start)).toBe(snapshot);
    const reset = applyCommand(changed, "reset", {});
    expect(reset).not.toBe(changed);
    expect(reset).toEqual(start);
  });

  test("command results work with the existing undo/redo history", () => {
    const start = freshDoc();
    const first = applyCommand(start, "apply_filter", { preset: "vivid" });
    const second = applyCommand(first, "straighten", { degrees: 10 });
    let history = initialHistory(start);
    history = commitDoc(history, first);
    history = commitDoc(history, second);
    expect(history.past).toHaveLength(2);
    const undone = undoDoc(history);
    expect(undone.present).toEqual(first);
    expect(undone.present.filter).toBe("vivid");
  });
});

describe("set_adjustment and apply_filter", () => {
  test("set_adjustment updates all 11 adjustments and clamps to each range", () => {
    for (const key of ADJUSTMENT_KEYS) {
      const next = applyCommand(freshDoc(), "set_adjustment", { adjustment: key, value: 25 });
      expect(next.adjust[key]).toBe(25);
      expect(next.adjust).not.toBe(DEFAULT_ADJUSTMENTS);
    }
    const high = applyCommand(freshDoc(), "set_adjustment", {
      adjustment: "exposure",
      value: 250,
    });
    expect(high.adjust.exposure).toBe(100);
    const low = applyCommand(freshDoc(), "set_adjustment", {
      adjustment: "brightness",
      value: -250,
    });
    expect(low.adjust.brightness).toBe(-100);
    const sharpness = applyCommand(freshDoc(), "set_adjustment", {
      adjustment: "sharpness",
      value: -40,
    });
    expect(sharpness.adjust.sharpness).toBe(0);
    const vignette = applyCommand(freshDoc(), "set_adjustment", {
      adjustment: "vignette",
      value: 150,
    });
    expect(vignette.adjust.vignette).toBe(100);
  });

  test("set_adjustment reports bad names and values actionably", () => {
    expect(() =>
      applyCommand(freshDoc(), "set_adjustment", { adjustment: "warmth", value: 10 }),
    ).toThrow(/"adjustment" must be one of/);
    expect(() =>
      applyCommand(freshDoc(), "set_adjustment", { adjustment: "exposure", value: "bright" }),
    ).toThrow(/"value" must be a number/);
    expect(() =>
      applyCommand(freshDoc(), "set_adjustment", { adjustment: "exposure" }),
    ).toThrow(/"value" is required/);
    expect(() =>
      applyCommand(freshDoc(), "set_adjustment", {
        adjustment: "exposure",
        value: 0,
        extra: true,
      }),
    ).toThrow(/Unknown option "extra"/);
  });

  test("apply_filter sets every preset and rejects unknown ones", () => {
    for (const preset of FILTER_IDS) {
      const next = applyCommand(freshDoc(), "apply_filter", { preset });
      expect(next.filter).toBe(preset);
    }
    expect(() => applyCommand(freshDoc(), "apply_filter", { preset: "noir" })).toThrow(
      /"preset" must be one of/,
    );
  });
});

describe("crop, rotate, flip and straighten", () => {
  test("crop fits aspect presets centred", () => {
    const square = applyCommand(freshDoc(), "crop", { aspect: "1:1" });
    expect(square.crop).toEqual({ x: 100, y: 0, width: 200, height: 200 });
    const wide = applyCommand(freshDoc(), "crop", { aspect: "16:9" });
    expect(wide.crop.width).toBe(356);
    expect(wide.crop.height).toBe(200);
    const free = applyCommand(square, "crop", { aspect: "free" });
    expect(free.crop).toEqual({ x: 0, y: 0, width: 400, height: 200 });
  });

  test("crop clamps explicit pixels to the image", () => {
    const next = applyCommand(freshDoc(), "crop", { x: -50, y: 10, width: 600, height: 80 });
    expect(next.crop).toEqual({ x: 0, y: 10, width: 400, height: 80 });
    const shifted = applyCommand(freshDoc(), "crop", { x: 350, y: 150 });
    expect(shifted.crop).toEqual({ x: 0, y: 0, width: 400, height: 200 });
    const partial = applyCommand(freshDoc(), "crop", { x: 50, y: 20, width: 100, height: 100 });
    expect(partial.crop).toEqual({ x: 50, y: 20, width: 100, height: 100 });
  });

  test("crop reports missing, conflicting and impossible bounds", () => {
    expect(() => applyCommand(freshDoc(), "crop", {})).toThrow(/Provide "aspect" or/);
    expect(() =>
      applyCommand(freshDoc(), "crop", { aspect: "1:1", width: 100 }),
    ).toThrow(/not both/);
    expect(() => applyCommand(freshDoc(), "crop", { width: 0 })).toThrow(
      /"width" must be greater than 0/,
    );
    expect(() => applyCommand(freshDoc(), "crop", { height: -5 })).toThrow(
      /"height" must be greater than 0/,
    );
  });

  test("crop bounds follow the oriented image after rotation", () => {
    const turned = applyCommand(freshDoc(), "rotate", { degrees: 90 });
    const cropped = applyCommand(turned, "crop", { aspect: "1:1" });
    expect(cropped.crop).toEqual({ x: 0, y: 100, width: 200, height: 200 });
  });

  test("rotate turns 90, -90 and 180 degrees", () => {
    const clockwise = applyCommand(freshDoc(), "rotate", { degrees: 90 });
    expect(clockwise.geometry.quarters).toBe(1);
    expect(clockwise.crop).toEqual({ x: 0, y: 0, width: 200, height: 400 });
    const counter = applyCommand(freshDoc(), "rotate", { degrees: -90 });
    expect(counter.geometry.quarters).toBe(3);
    const half = applyCommand(freshDoc(), "rotate", { degrees: 180 });
    expect(half.geometry.quarters).toBe(2);
    expect(half.crop).toEqual({ x: 0, y: 0, width: 400, height: 200 });
    expect(() => applyCommand(freshDoc(), "rotate", { degrees: 45 })).toThrow(
      /"degrees" must be one of 90, -90, 180/,
    );
  });

  test("flip mirrors horizontally or vertically", () => {
    const horizontal = applyCommand(freshDoc(), "flip", { axis: "horizontal" });
    expect(horizontal.geometry.flipH).toBe(true);
    expect(horizontal.geometry.flipV).toBe(false);
    const vertical = applyCommand(freshDoc(), "flip", { axis: "vertical" });
    expect(vertical.geometry.flipV).toBe(true);
    expect(() => applyCommand(freshDoc(), "flip", { axis: "diagonal" })).toThrow(
      /"axis" must be one of/,
    );
  });

  test("straighten sets the angle and rejects out-of-range values", () => {
    const next = applyCommand(freshDoc(), "straighten", { degrees: 12.5 });
    expect(next.straighten).toBe(12.5);
    expect(() => applyCommand(freshDoc(), "straighten", { degrees: 60 })).toThrow(
      /"degrees" must be between -45 and 45 \(got 60\)/,
    );
    expect(() => validateCommandArgs("straighten", { degrees: -60 })).toThrow(/between -45 and 45/);
  });
});

describe("add_text and draw_shape", () => {
  test("add_text converts normalized coordinates to pixels with defaults", () => {
    const next = applyCommand(freshDoc(), "add_text", { text: "Hello", x: 0.1, y: 0.2 });
    expect(next.layers).toHaveLength(1);
    const layer = next.layers[0];
    expect(layer).toMatchObject({
      id: 1,
      kind: "text",
      visible: true,
      text: "Hello",
      x: 40,
      y: 40,
      size: 64,
      color: "#ffffff",
      weight: 700,
    });
  });

  test("add_text applies styles and clamps text inside the image", () => {
    const next = applyCommand(freshDoc(), "add_text", {
      text: "Styled",
      x: 1,
      y: 1,
      size: 32,
      color: "#112233",
      weight: 500,
    });
    const layer = next.layers[0];
    expect(layer?.kind).toBe("text");
    if (layer?.kind === "text") {
      expect(layer.size).toBe(32);
      expect(layer.color).toBe("#112233");
      expect(layer.weight).toBe(500);
      expect(layer.x).toBeGreaterThanOrEqual(0);
      expect(layer.y).toBeGreaterThanOrEqual(0);
      expect(layer.x).toBeLessThanOrEqual(400);
      expect(layer.y).toBeLessThanOrEqual(200);
    }
  });

  test("add_text validates text, colour, weight and size", () => {
    expect(() => applyCommand(freshDoc(), "add_text", { text: "   ", x: 0.1, y: 0.1 })).toThrow(
      /"text" must not be empty/,
    );
    expect(() =>
      applyCommand(freshDoc(), "add_text", { text: "Hi", x: 0, y: 0, color: "white" }),
    ).toThrow(/hex colour/);
    expect(() =>
      applyCommand(freshDoc(), "add_text", { text: "Hi", x: 0, y: 0, weight: 600 }),
    ).toThrow(/must be one of 400, 500, 700/);
    const tiny = applyCommand(freshDoc(), "add_text", { text: "Hi", x: 0, y: 0, size: 4 });
    expect(tiny.layers[0]?.kind === "text" ? tiny.layers[0].size : 0).toBe(12);
  });

  test("draw_shape adds rect, ellipse, line and arrow layers", () => {
    const rect = applyCommand(freshDoc(), "draw_shape", {
      kind: "rect",
      x: 0.25,
      y: 0.25,
      width: 0.5,
      height: 0.5,
    });
    expect(rect.layers[0]).toEqual({
      id: 1,
      kind: "rect",
      visible: true,
      opacity: 100,
      blendMode: "normal",
      x: 100,
      y: 50,
      width: 200,
      height: 100,
      stroke: "#e5484d",
      fill: null,
      strokeWidth: 8,
    });
    const ellipse = applyCommand(freshDoc(), "draw_shape", {
      kind: "ellipse",
      x: 0.1,
      y: 0.1,
      width: 0.2,
      height: 0.2,
      stroke: "#000000",
      fill: "#ff0000",
      strokeWidth: 4,
    });
    expect(ellipse.layers[0]).toMatchObject({
      kind: "ellipse",
      fill: "#ff0000",
      stroke: "#000000",
      strokeWidth: 4,
    });
    const line = applyCommand(freshDoc(), "draw_shape", {
      kind: "line",
      x: 0.1,
      y: 0.25,
      to_x: 0.9,
      to_y: 0.75,
    });
    expect(line.layers[0]).toMatchObject({
      kind: "line",
      from: { x: 40, y: 50 },
      to: { x: 360, y: 150 },
    });
    const arrow = applyCommand(freshDoc(), "draw_shape", {
      kind: "arrow",
      x: 0,
      y: 0,
      to_x: 1,
      to_y: 1,
    });
    expect(arrow.layers[0]?.kind).toBe("arrow");
    expect(arrow.layers[0]?.id).toBe(1);
  });

  test("draw_shape validates required geometry and styles", () => {
    expect(() =>
      applyCommand(freshDoc(), "draw_shape", { kind: "rect", x: 0.1, y: 0.1 }),
    ).toThrow(/requires "width" and "height"/);
    expect(() =>
      applyCommand(freshDoc(), "draw_shape", { kind: "line", x: 0.1, y: 0.1 }),
    ).toThrow(/requires "to_x" and "to_y"/);
    expect(() =>
      applyCommand(freshDoc(), "draw_shape", {
        kind: "line",
        x: 0.5,
        y: 0.5,
        to_x: 0.5,
        to_y: 0.5,
      }),
    ).toThrow(/must be different points/);
    expect(() =>
      applyCommand(freshDoc(), "draw_shape", {
        kind: "rect",
        x: 0.1,
        y: 0.1,
        width: 0.2,
        height: 0.2,
        fill: "red",
      }),
    ).toThrow(/hex colour/);
    expect(() =>
      applyCommand(freshDoc(), "draw_shape", { kind: "star", x: 0, y: 0 }),
    ).toThrow(/"kind" must be one of/);
  });
});

describe("layer commands", () => {
  test("update_layer edits text, box and line layers", () => {
    const start = layeredDoc();
    const text = applyCommand(start, "update_layer", {
      id: 1,
      text: "Bye",
      x: 0.5,
      y: 0.5,
      size: 40,
      color: "#00ff00",
      weight: 400,
      visible: false,
    });
    const textLayer = text.layers.find((layer) => layer.id === 1);
    expect(textLayer).toMatchObject({
      kind: "text",
      text: "Bye",
      size: 40,
      color: "#00ff00",
      weight: 400,
      visible: false,
    });
    expect(start.layers.find((layer) => layer.id === 1)).toMatchObject({
      text: "First",
      visible: true,
    });
    const box = applyCommand(start, "update_layer", {
      id: 2,
      x: 0.1,
      y: 0.1,
      width: 0.2,
      height: 0.2,
      stroke: "#abcdef",
      fill: "#123456",
      strokeWidth: 12,
    });
    expect(box.layers.find((layer) => layer.id === 2)).toMatchObject({
      kind: "rect",
      x: 40,
      y: 20,
      width: 80,
      height: 40,
      stroke: "#abcdef",
      fill: "#123456",
      strokeWidth: 12,
    });
    const noFill = applyCommand(box, "update_layer", { id: 2, fill: "none" });
    expect(noFill.layers.find((layer) => layer.id === 2)?.kind === "rect").toBe(true);
    const line = applyCommand(start, "update_layer", {
      id: 3,
      x: 0,
      y: 0,
      to_x: 1,
      to_y: 1,
      strokeWidth: 5,
    });
    expect(line.layers.find((layer) => layer.id === 3)).toMatchObject({
      kind: "line",
      from: { x: 0, y: 0 },
      to: { x: 400, y: 200 },
      strokeWidth: 5,
    });
  });

  test("update_layer reports missing ids and fields that do not apply", () => {
    const start = layeredDoc();
    expect(() => applyCommand(start, "update_layer", { id: 99, visible: false })).toThrow(
      /Layer 99 does not exist\. Available layers: 1 \(text\), 2 \(rect\), 3 \(line\)/,
    );
    expect(() => applyCommand(start, "update_layer", { id: 1, width: 0.5 })).toThrow(
      /"width" does not apply to a text layer/,
    );
    expect(() => applyCommand(start, "update_layer", { id: 2, text: "x" })).toThrow(
      /"text" does not apply to a rect layer/,
    );
    expect(() => applyCommand(start, "update_layer", { id: 3, fill: "#fff" })).toThrow(
      /"fill" does not apply to a line layer/,
    );
    expect(() => applyCommand(start, "update_layer", { id: 1, bogus: 1 })).toThrow(
      /Unknown option "bogus"/,
    );
    expect(() =>
      applyCommand(freshDoc(), "update_layer", { id: 1, visible: true }),
    ).toThrow(/The document has no layers/);
  });

  test("delete_layer removes a layer and lists available ids when missing", () => {
    const start = layeredDoc();
    const next = applyCommand(start, "delete_layer", { id: 2 });
    expect(next.layers.map((layer) => layer.id)).toEqual([1, 3]);
    expect(() => applyCommand(start, "delete_layer", { id: 9 })).toThrow(
      /Layer 9 does not exist/,
    );
    expect(() => applyCommand(freshDoc(), "delete_layer", { id: 1 })).toThrow(
      /The document has no layers/,
    );
  });

  test("reorder_layer moves up, down, front and back", () => {
    const start = layeredDoc();
    const up = applyCommand(start, "reorder_layer", { id: 1, direction: "up" });
    expect(up.layers.map((layer) => layer.id)).toEqual([2, 1, 3]);
    const down = applyCommand(start, "reorder_layer", { id: 3, direction: "down" });
    expect(down.layers.map((layer) => layer.id)).toEqual([1, 3, 2]);
    const front = applyCommand(start, "reorder_layer", { id: 1, direction: "front" });
    expect(front.layers.map((layer) => layer.id)).toEqual([2, 3, 1]);
    const back = applyCommand(start, "reorder_layer", { id: 3, direction: "back" });
    expect(back.layers.map((layer) => layer.id)).toEqual([3, 1, 2]);
    const unchanged = applyCommand(start, "reorder_layer", { id: 3, direction: "front" });
    expect(unchanged).not.toBe(start);
    expect(unchanged.layers.map((layer) => layer.id)).toEqual([1, 2, 3]);
    expect(() => applyCommand(start, "reorder_layer", { id: 9, direction: "up" })).toThrow(
      /Layer 9 does not exist/,
    );
    expect(() =>
      applyCommand(start, "reorder_layer", { id: 1, direction: "sideways" }),
    ).toThrow(/"direction" must be one of/);
  });
});

describe("resize, auto_enhance and layer appearance commands", () => {
  test("resize scales the output and every layer, and clamps bounds", () => {
    const start = layeredDoc();
    const resized = applyCommand(start, "resize", { width: 800, height: 400 });
    expect(outputSize(resized)).toEqual({ width: 800, height: 400 });
    expect(resized.crop).toEqual(start.crop);
    expect(resized.layers.find((layer) => layer.id === 2)).toMatchObject({
      kind: "rect",
      x: 80,
      y: 40,
      width: 160,
      height: 80,
      strokeWidth: 16,
    });
    const text = resized.layers.find((layer) => layer.id === 1);
    expect(text?.kind === "text" ? text.size : 0).toBe(128);
    const cropped = applyCommand(resized, "crop", { width: 200, height: 100 });
    expect(outputSize(cropped)).toEqual({ width: 400, height: 200 });
    const clamped = applyCommand(freshDoc(), "resize", { width: 100_000, height: 0 });
    expect(outputSize(clamped)).toEqual({ width: 16_384, height: 1 });
    expect(() => applyCommand(freshDoc(), "resize", { width: 100 })).toThrow(
      /"height" is required/,
    );
    expect(() =>
      applyCommand(freshDoc(), "resize", { width: 100, height: 100, filter: "mono" }),
    ).toThrow(/Unknown option "filter"/);
  });

  test("auto_enhance sets exposure, contrast and saturation from the pixels", () => {
    const pixels: Pixels = {
      data: new Uint8ClampedArray([30, 30, 30, 255, 32, 32, 32, 255]),
      width: 2,
      height: 1,
    };
    const bumped = applyCommand(freshDoc(), "set_adjustment", {
      adjustment: "brightness",
      value: 20,
    });
    const next = applyCommand(bumped, "auto_enhance", {}, { pixels });
    expect(next.adjust.exposure).toBeGreaterThan(20);
    expect(next.adjust.contrast).toBeGreaterThan(0);
    expect(next.adjust.saturation).toBeGreaterThan(0);
    expect(next.adjust.brightness).toBe(20);
    expect(() => applyCommand(freshDoc(), "auto_enhance", {})).toThrow(
      /needs the photo pixels/,
    );
    expect(() =>
      applyCommand(freshDoc(), "auto_enhance", { extra: true }, { pixels }),
    ).toThrow(/takes no arguments/);
    expect(() => validateCommandArgs("auto_enhance", {})).not.toThrow();
    const operations = parseOperations([{ command: "auto_enhance", args: {} }]);
    expect(applyOperations(freshDoc(), operations, { pixels }).adjust.exposure).toBeGreaterThan(
      20,
    );
  });

  test("set_layer_opacity and set_blend_mode edit one layer with validation", () => {
    const start = layeredDoc();
    const faded = applyCommand(start, "set_layer_opacity", { id: 1, opacity: 50 });
    expect(faded.layers.find((layer) => layer.id === 1)?.opacity).toBe(50);
    expect(start.layers.find((layer) => layer.id === 1)?.opacity).toBe(100);
    const capped = applyCommand(faded, "set_layer_opacity", { id: 1, opacity: 150 });
    expect(capped.layers.find((layer) => layer.id === 1)?.opacity).toBe(100);
    for (const mode of BLEND_MODES) {
      const blended = applyCommand(start, "set_blend_mode", { id: 2, mode });
      expect(blended.layers.find((layer) => layer.id === 2)?.blendMode).toBe(mode);
    }
    expect(() =>
      applyCommand(start, "set_blend_mode", { id: 2, mode: "add" }),
    ).toThrow(/"mode" must be one of/);
    expect(() => applyCommand(start, "set_layer_opacity", { id: 99, opacity: 50 })).toThrow(
      /Layer 99 does not exist/,
    );
    const state = getState(applyCommand(start, "set_blend_mode", { id: 2, mode: "multiply" }));
    expect(state.layers.find((layer) => layer.id === 2)).toMatchObject({
      opacity: 100,
      blendMode: "multiply",
    });
  });

  test("duplicate_layer copies a layer directly above the original with a new id", () => {
    const start = layeredDoc();
    const duplicated = applyCommand(start, "duplicate_layer", { id: 1 });
    expect(duplicated.layers.map((layer) => layer.id)).toEqual([1, 4, 2, 3]);
    const copy = duplicated.layers.find((layer) => layer.id === 4);
    expect(copy).toMatchObject({ kind: "text", text: "First", opacity: 100, blendMode: "normal" });
    expect(copy).not.toBe(start.layers.find((layer) => layer.id === 1));
    expect(() => applyCommand(start, "duplicate_layer", { id: 99 })).toThrow(
      /Layer 99 does not exist/,
    );
  });
});

describe("ai_edit and image layers", () => {
  const DATA_URL = "data:image/png;base64,AAAA";

  test("ai_edit adds a new image layer on top and requires the provider image", () => {
    const start = layeredDoc();
    expect(() => applyCommand(start, "ai_edit", { prompt: "Make it night" })).toThrow(
      /saved OpenRouter key/,
    );
    expect(() => applyCommand(start, "ai_edit", { prompt: "   " })).toThrow(
      /"prompt" must not be empty/,
    );
    const next = applyCommand(
      start,
      "ai_edit",
      { prompt: "  Make it night  ", model: "google/gemini-2.5-flash-image" },
      { aiEditImage: { dataUrl: DATA_URL, width: 400, height: 200 } },
    );
    expect(next.layers).toHaveLength(start.layers.length + 1);
    const added = next.layers.at(-1);
    expect(added).toMatchObject({
      kind: "image",
      visible: true,
      opacity: 100,
      blendMode: "normal",
      x: 0,
      y: 0,
      width: 400,
      height: 200,
      src: DATA_URL,
      prompt: "Make it night",
    });
    expect(getState(next).layers.at(-1)).toMatchObject({
      kind: "image",
      bounds: { x: 0, y: 0, width: 400, height: 200 },
    });
  });

  test("ai_edit fits a result of another aspect inside the canvas", () => {
    const next = applyCommand(
      freshDoc(),
      "ai_edit",
      { prompt: "Square" },
      { aiEditImage: { dataUrl: DATA_URL, width: 100, height: 100 } },
    );
    expect(next.layers.at(-1)).toMatchObject({
      kind: "image",
      x: 100,
      y: 0,
      width: 200,
      height: 200,
    });
  });

  test("image layers move, resize, scale and update through commands", () => {
    const withImage = applyCommand(
      freshDoc(),
      "ai_edit",
      { prompt: "Edit" },
      { aiEditImage: { dataUrl: DATA_URL, width: 400, height: 200 } },
    );
    const updated = applyCommand(withImage, "update_layer", {
      id: 1,
      x: 0.25,
      y: 0.5,
      width: 0.5,
      height: 0.5,
      visible: false,
    });
    expect(updated.layers[0]).toMatchObject({
      kind: "image",
      x: 100,
      y: 100,
      width: 200,
      height: 100,
      visible: false,
      src: DATA_URL,
    });
    const resized = applyCommand(withImage, "resize", { width: 800, height: 400 });
    expect(resized.layers[0]).toMatchObject({
      kind: "image",
      x: 0,
      y: 0,
      width: 800,
      height: 400,
    });
  });
});

describe("reset and get_state", () => {
  test("reset restores the initial document and keeps the source size", () => {
    let current = freshDoc();
    current = applyCommand(current, "crop", { aspect: "1:1" });
    current = applyCommand(current, "rotate", { degrees: 90 });
    current = applyCommand(current, "flip", { axis: "horizontal" });
    current = applyCommand(current, "straighten", { degrees: 8 });
    current = applyCommand(current, "set_adjustment", { adjustment: "contrast", value: 30 });
    current = applyCommand(current, "apply_filter", { preset: "mono" });
    current = withText(current, "Hello");
    const next = applyCommand(current, "reset", {});
    expect(next).toEqual(initialDoc(SOURCE));
    expect(next).not.toBe(current);
    expect(next.layers).toHaveLength(0);
  });

  test("get_state returns a compact summary with layer bounds", () => {
    let current = applyCommand(freshDoc(), "crop", { aspect: "1:1" });
    current = applyCommand(current, "set_adjustment", { adjustment: "exposure", value: 20 });
    current = applyCommand(current, "apply_filter", { preset: "mono" });
    current = withText(current, "Hi");
    current = applyCommand(current, "draw_shape", {
      kind: "rect",
      x: 0.1,
      y: 0.2,
      width: 0.3,
      height: 0.4,
    });
    const state = getState(current);
    expect(state.width).toBe(200);
    expect(state.height).toBe(200);
    expect(state.source).toEqual(SOURCE);
    expect(state.filter).toBe("mono");
    expect(state.adjustments.exposure).toBe(20);
    expect(state.layers).toHaveLength(2);
    const text = state.layers[0];
    const rect = state.layers[1];
    expect(text).toMatchObject({ id: 1, kind: "text", visible: true });
    expect(rect).toMatchObject({ id: 2, kind: "rect", visible: true });
    const first = current.layers[0];
    if (first) {
      const bounds = layerBounds(first);
      expect(text?.bounds).toEqual({
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
      });
    }
    expect(rect?.bounds).toEqual({ x: 20, y: 40, width: 60, height: 80 });
  });
});

describe("operations list", () => {
  test("parses an ordered list within the limit", () => {
    const operations = parseOperations([
      { command: "apply_filter", args: { preset: "vivid" } },
      { command: "crop", args: { aspect: "1:1" } },
    ]);
    expect(operations).toEqual([
      { command: "apply_filter", args: { preset: "vivid" } },
      { command: "crop", args: { aspect: "1:1" } },
    ]);
    const max = Array.from({ length: MAX_OPERATIONS }, () => ({ command: "reset" }));
    expect(parseOperations(max)).toHaveLength(MAX_OPERATIONS);
  });

  test("rejects missing, short, long, malformed and unknown operations", () => {
    expect(() => parseOperations(undefined)).toThrow(/"operations" is required/);
    expect(() => parseOperations("nope")).toThrow(/"operations" must be an array/);
    expect(() => parseOperations([])).toThrow(/at least 1 command/);
    const tooMany = Array.from({ length: MAX_OPERATIONS + 1 }, () => ({ command: "reset" }));
    expect(() => parseOperations(tooMany)).toThrow(/At most 30 operations/);
    expect(() => parseOperations(["nope"])).toThrow(/Operation 1 must be an object/);
    expect(() => parseOperations([{ command: "reset", extra: true }])).toThrow(
      /unknown key "extra"/,
    );
    expect(() => parseOperations([{ args: {} }])).toThrow(/missing a string "command"/);
    expect(() => parseOperations([{ command: "blur", args: {} }])).toThrow(
      /unknown command "blur"/,
    );
    expect(() => parseOperations([{ command: "reset", args: [] }])).toThrow(
      /"args" must be an object/,
    );
  });

  test("validates each operation's arguments and names the failing operation", () => {
    expect(() =>
      parseOperations([{ command: "set_adjustment", args: { adjustment: "exposure" } }]),
    ).toThrow(/Operation 1 \(set_adjustment\): "value" is required/);
    expect(() =>
      parseOperations([
        { command: "reset", args: {} },
        { command: "set_adjustment", args: { adjustment: "exposure", value: "loud" } },
      ]),
    ).toThrow(/Operation 2 \(set_adjustment\): "value" must be a number/);
    expect(() =>
      parseOperations([{ command: "straighten", args: { degrees: 60 } }]),
    ).toThrow(/between -45 and 45/);
  });

  test("applies operations in order and wraps the failing command", () => {
    const operations = parseOperations([
      { command: "crop", args: { aspect: "1:1" } },
      { command: "set_adjustment", args: { adjustment: "saturation", value: -100 } },
      { command: "add_text", args: { text: "Done", x: 0.5, y: 0.5 } },
    ]);
    const result = applyOperations(freshDoc(), operations);
    expect(result.crop).toEqual({ x: 100, y: 0, width: 200, height: 200 });
    expect(result.adjust.saturation).toBe(-100);
    expect(result.layers).toHaveLength(1);
    expect(result.layers[0]).toMatchObject({ kind: "text", text: "Done" });

    const bad = parseOperations([
      { command: "reset", args: {} },
      { command: "draw_shape", args: { kind: "rect", x: 0.1, y: 0.1 } },
    ]);
    expect(() => applyOperations(freshDoc(), bad)).toThrow(
      /Operation 2 \(draw_shape\): draw_shape with kind "rect" requires "width" and "height"/,
    );
  });

  test("applyCommand rejects unknown command names", () => {
    expect(() => applyCommand(freshDoc(), "blur", {})).toThrow(/Unknown command "blur"/);
    expect(() => validateCommandArgs("blur", {})).toThrow(/Unknown command "blur"/);
  });
});
