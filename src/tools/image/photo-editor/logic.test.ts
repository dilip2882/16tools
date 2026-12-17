import { describe, expect, test } from "vite-plus/test";
import {
  appendStroke,
  applyAdjustments,
  applyPoint,
  autoEnhance,
  baseMatrix,
  canRedo,
  canUndo,
  clampCrop,
  clearPaint,
  commitDoc,
  cropWithField,
  DEFAULT_ADJUSTMENTS,
  describeDocChange,
  duplicateLayer,
  effectiveAdjustments,
  exportName,
  exportSize,
  FILTER_IDS,
  FILTER_PRESETS,
  fitAspectCrop,
  fitScaleFor,
  flipDocument,
  handlesFor,
  historyEntries,
  hitLayer,
  initialDoc,
  initialHistory,
  jumpToHistory,
  layerBounds,
  layerContains,
  moveCrop,
  moveLayer,
  moveLayerTo,
  nextLayerId,
  orientedSize,
  outputSize,
  redoDoc,
  removeLayer,
  reorderLayer,
  resizeCrop,
  resizeDocument,
  resizeLayer,
  rotateDocument,
  scaleLayer,
  straightenZoom,
  textWidth,
  toggleLayerVisible,
  undoDoc,
  viewScale,
  stepZoom,
  amendDoc,
  type Adjustments,
  type Geometry,
  type Layer,
  type Pixels,
  type Point,
  type Rect,
  type Size,
} from "./logic";

function pixels(width: number, height: number, data: number[]): Pixels {
  return { data: new Uint8ClampedArray(data), width, height };
}

function single(r: number, g: number, b: number, a = 255): Pixels {
  return pixels(1, 1, [r, g, b, a]);
}

function adjust(partial: Partial<Adjustments>): Adjustments {
  return { ...DEFAULT_ADJUSTMENTS, ...partial };
}

const SOURCE: Size = { width: 200, height: 100 };

function sampleLayers(): readonly Layer[] {
  return [
    { id: 1, kind: "rect", visible: true, opacity: 100, blendMode: "normal", x: 10, y: 20, width: 30, height: 40, stroke: "#fff", fill: null, strokeWidth: 2 },
    { id: 2, kind: "line", visible: true, opacity: 100, blendMode: "normal", from: { x: 10, y: 20 }, to: { x: 50, y: 60 }, stroke: "#fff", strokeWidth: 4 },
    { id: 3, kind: "text", visible: true, opacity: 100, blendMode: "normal", text: "Hi", x: 5, y: 6, size: 20, color: "#fff", weight: 700 },
  ];
}

describe("effectiveAdjustments", () => {
  test("a neutral adjustment with no filter stays neutral", () => {
    const eff = effectiveAdjustments(DEFAULT_ADJUSTMENTS, "none");
    expect(eff).toEqual(DEFAULT_ADJUSTMENTS);
  });

  test("mono is a greyscale combination", () => {
    const eff = effectiveAdjustments(DEFAULT_ADJUSTMENTS, "mono");
    expect(eff.saturation).toBe(-100);
    expect(eff.contrast).toBe(12);
  });

  test("presets add to the person's own sliders and clamp to range", () => {
    const eff = effectiveAdjustments(adjust({ saturation: 90, vignette: 95 }), "vivid");
    expect(eff.saturation).toBe(100);
    expect(eff.vibrance).toBe(32);
    expect(eff.vignette).toBe(95);
  });

  test("every filter id has a complete preset", () => {
    for (const id of FILTER_IDS) {
      expect(Object.keys(FILTER_PRESETS[id]).toSorted()).toEqual(
        Object.keys(DEFAULT_ADJUSTMENTS).toSorted(),
      );
    }
  });
});

describe("applyAdjustments", () => {
  test("neutral settings return a copy without changing the input", () => {
    const input = single(10, 20, 30, 128);
    const out = applyAdjustments(input, DEFAULT_ADJUSTMENTS, "none");
    expect(out).not.toBe(input);
    expect(out.data).not.toBe(input.data);
    expect([...out.data]).toEqual([10, 20, 30, 128]);
    expect([...input.data]).toEqual([10, 20, 30, 128]);
  });

  test("empty pixel data is accepted", () => {
    const out = applyAdjustments(pixels(0, 0, []), adjust({ exposure: 50 }), "vivid");
    expect(out.data.length).toBe(0);
    expect(out.width).toBe(0);
  });

  test("malformed pixel data is refused", () => {
    expect(() => applyAdjustments(pixels(2, 2, [1, 2, 3]), DEFAULT_ADJUSTMENTS)).toThrow();
  });

  test("exposure doubles at +50 and halves at -50", () => {
    const bright = applyAdjustments(single(100, 50, 25), adjust({ exposure: 50 }));
    expect([...bright.data]).toEqual([200, 100, 50, 255]);
    const dark = applyAdjustments(single(100, 50, 25), adjust({ exposure: -50 }));
    expect([...dark.data]).toEqual([50, 25, 13, 255]);
  });

  test("brightness and contrast move levels as expected", () => {
    const lighter = applyAdjustments(single(100, 100, 100), adjust({ brightness: 50 }));
    expect(lighter.data[0]).toBe(155);
    const contrasty = applyAdjustments(single(100, 100, 100), adjust({ contrast: 50 }));
    expect(contrasty.data[0]).toBe(86);
  });

  test("shadows lift dark tones more than highlights and highlights lift bright tones", () => {
    const dark = applyAdjustments(single(30, 30, 30), adjust({ shadows: 100 }));
    const bright = applyAdjustments(single(230, 230, 230), adjust({ shadows: 100 }));
    expect(dark.data[0] ?? 0).toBeGreaterThan(30);
    expect(Math.abs((bright.data[0] ?? 0) - 230)).toBeLessThanOrEqual(2);
    const high = applyAdjustments(single(230, 230, 230), adjust({ highlights: -100 }));
    expect(high.data[0] ?? 255).toBeLessThan(230);
  });

  test("saturation -100 makes greys and mono filter is greyscale", () => {
    const grey = applyAdjustments(single(200, 100, 50), adjust({ saturation: -100 }));
    expect(grey.data[0]).toBe(grey.data[1]);
    expect(grey.data[1]).toBe(grey.data[2]);
    const mono = applyAdjustments(single(200, 100, 50), DEFAULT_ADJUSTMENTS, "mono");
    expect(mono.data[0]).toBe(mono.data[1]);
    expect(mono.data[1]).toBe(mono.data[2]);
  });

  test("sepia warms a greyscale picture", () => {
    const sepia = applyAdjustments(single(200, 100, 50), DEFAULT_ADJUSTMENTS, "sepia");
    expect(sepia.data[0] ?? 0).toBeGreaterThan(sepia.data[1] ?? 0);
    expect(sepia.data[1] ?? 0).toBeGreaterThan(sepia.data[2] ?? 0);
  });

  test("warm and cool move red and blue in opposite directions", () => {
    const warm = applyAdjustments(single(120, 120, 120), adjust({ temperature: 100 }));
    const cool = applyAdjustments(single(120, 120, 120), adjust({ temperature: -100 }));
    expect(warm.data[0] ?? 0).toBeGreaterThan(warm.data[2] ?? 0);
    expect(cool.data[0] ?? 0).toBeLessThan(cool.data[2] ?? 0);
  });

  test("tint shifts green against magenta", () => {
    const magenta = applyAdjustments(single(120, 120, 120), adjust({ tint: 100 }));
    expect(magenta.data[1] ?? 0).toBeLessThan(magenta.data[0] ?? 0);
  });

  test("vibrance lifts muted colours", () => {
    const out = applyAdjustments(single(130, 120, 115), adjust({ vibrance: 100 }));
    expect(out.data[0] ?? 0).toBeGreaterThan(130);
  });

  test("vignette darkens corners more than the centre", () => {
    const data = Array.from({ length: 9 * 9 * 4 }, () => 255);
    const out = applyAdjustments(pixels(9, 9, data), adjust({ vignette: 100 }));
    const centre = (4 * 9 + 4) * 4;
    const corner = 0;
    expect(out.data[corner] ?? 255).toBeLessThan(out.data[centre] ?? 0);
    expect(out.data[centre]).toBe(255);
    expect(out.data[corner]).toBe(55);
  });

  test("sharpness increases local contrast at an edge", () => {
    const data = [
      100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100, 255,
      100, 100, 100, 255, 200, 100, 100, 255, 100, 100, 100, 255,
      100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100, 255,
    ];
    const out = applyAdjustments(pixels(3, 3, data), adjust({ sharpness: 100 }));
    const centre = (1 * 3 + 1) * 4;
    expect(out.data[centre]).toBe(255);
    expect(out.data[0] ?? 255).toBeLessThan(100);
  });

  test("alpha is preserved", () => {
    const out = applyAdjustments(single(100, 100, 100, 77), adjust({ exposure: 100 }));
    expect(out.data[3]).toBe(77);
    expect(out.data[0]).toBe(255);
  });
});

describe("crop helpers", () => {
  test("fitAspectCrop centres the largest frame of the chosen ratio", () => {
    expect(fitAspectCrop({ width: 400, height: 200 }, 1)).toEqual({
      x: 100,
      y: 0,
      width: 200,
      height: 200,
    });
    const wide = fitAspectCrop({ width: 400, height: 200 }, 16 / 9);
    expect(wide.height).toBe(200);
    expect(wide.width).toBe(356);
    expect(wide.x).toBe(22);
    const tall = fitAspectCrop({ width: 400, height: 200 }, 9 / 16);
    expect(tall.height).toBe(200);
    expect(tall.width).toBe(113);
    expect(fitAspectCrop({ width: 400, height: 200 }, null)).toEqual({
      x: 0,
      y: 0,
      width: 400,
      height: 200,
    });
    const small = fitAspectCrop({ width: 10, height: 400 }, 1);
    expect(small).toEqual({ x: 0, y: 195, width: 10, height: 10 });
  });

  test("clampCrop keeps the frame inside the picture", () => {
    const bounds = { width: 200, height: 100 };
    expect(clampCrop({ x: -50, y: 80, width: 300, height: 50 }, bounds)).toEqual({
      x: 0,
      y: 50,
      width: 200,
      height: 50,
    });
    expect(clampCrop({ x: 0, y: 0, width: Number.NaN, height: 0 }, bounds)).toEqual({
      x: 0,
      y: 0,
      width: 200,
      height: 1,
    });
  });

  test("moveCrop slides and stops at the edges", () => {
    const bounds = { width: 200, height: 100 };
    const start: Rect = { x: 50, y: 20, width: 80, height: 40 };
    expect(moveCrop(start, 20, 10, bounds)).toEqual({ x: 70, y: 30, width: 80, height: 40 });
    expect(moveCrop(start, 500, -500, bounds)).toEqual({ x: 120, y: 0, width: 80, height: 40 });
  });

  test("cropWithField respects bounds and a locked ratio", () => {
    const bounds = { width: 400, height: 200 };
    const rect = { x: 100, y: 50, width: 100, height: 100 };
    expect(cropWithField(rect, "x", 500, bounds, null)).toEqual({
      x: 300,
      y: 50,
      width: 100,
      height: 100,
    });
    const wider = cropWithField(rect, "width", 200, bounds, 1);
    expect(wider.width).toBe(200);
    expect(wider.height).toBe(200);
    const fromHeight = cropWithField(rect, "height", 150, bounds, 4 / 3);
    expect(fromHeight.height).toBe(150);
    expect(fromHeight.width).toBe(200);
    expect(cropWithField(rect, "width", Number.NaN, bounds, null)).toEqual(rect);
  });

  test("free resize moves one side and never goes below the minimum", () => {
    const bounds = { width: 400, height: 400 };
    const rect = { x: 100, y: 100, width: 100, height: 100 };
    const grown = resizeCrop(rect, "se", { x: 300, y: 250 }, bounds, null);
    expect(grown).toEqual({ x: 100, y: 100, width: 200, height: 150 });
    const nw = resizeCrop(rect, "nw", { x: 50, y: 60 }, bounds, null);
    expect(nw).toEqual({ x: 50, y: 60, width: 150, height: 140 });
    const tiny = resizeCrop(rect, "se", { x: -500, y: 0 }, bounds, null);
    expect(tiny.width).toBe(8);
    expect(tiny.height).toBe(8);
  });

  test("locked resize keeps the chosen ratio", () => {
    const bounds = { width: 400, height: 400 };
    const rect = { x: 100, y: 100, width: 100, height: 100 };
    const square = resizeCrop(rect, "se", { x: 300, y: 250 }, bounds, 1);
    expect(square.width).toBe(square.height);
    expect(square.width).toBe(200);
    const wide = resizeCrop(rect, "e", { x: 350, y: 0 }, bounds, 2);
    expect(wide.width / wide.height).toBeCloseTo(2, 5);
    expect(wide.y + wide.height / 2).toBeCloseTo(150, 5);
    const tall = resizeCrop(rect, "n", { x: 0, y: 20 }, bounds, 0.5);
    expect(tall.width / tall.height).toBeCloseTo(0.5, 5);
  });
});

describe("orientation, crop and layers", () => {
  test("orientedSize swaps sides on odd quarter turns", () => {
    expect(orientedSize(SOURCE, { quarters: 0, flipH: false, flipV: false })).toEqual(SOURCE);
    expect(orientedSize(SOURCE, { quarters: 1, flipH: false, flipV: false })).toEqual({
      width: 100,
      height: 200,
    });
    expect(orientedSize(SOURCE, { quarters: 2, flipH: true, flipV: false })).toEqual(SOURCE);
  });

  test("rotateDocument turns crop and layers clockwise", () => {
    const doc = { ...initialDoc(SOURCE), layers: sampleLayers() };
    const turned = rotateDocument(doc, SOURCE, "cw");
    expect(turned.geometry.quarters).toBe(1);
    expect(turned.crop).toEqual({ x: 0, y: 0, width: 100, height: 200 });
    expect(outputSize(turned)).toEqual({ width: 100, height: 200 });
    const rect = turned.layers[0];
    expect(rect?.kind).toBe("rect");
    if (rect?.kind === "rect") {
      expect({ x: rect.x, y: rect.y, width: rect.width, height: rect.height }).toEqual({
        x: 40,
        y: 10,
        width: 40,
        height: 30,
      });
    }
    const line = turned.layers[1];
    if (line?.kind === "line") {
      expect(line.from).toEqual({ x: 80, y: 10 });
      expect(line.to).toEqual({ x: 40, y: 50 });
    }
    const back = rotateDocument(turned, SOURCE, "ccw");
    expect(back.geometry.quarters).toBe(0);
    expect(back.crop).toEqual(doc.crop);
    expect(back.layers[0]).toEqual(doc.layers[0]);
  });

  test("rotateDocument turns a non-full crop and back", () => {
    const doc = { ...initialDoc(SOURCE), crop: { x: 20, y: 10, width: 80, height: 40 } };
    const turned = rotateDocument(doc, SOURCE, "cw");
    expect(turned.crop).toEqual({ x: 50, y: 20, width: 40, height: 80 });
    const back = rotateDocument(turned, SOURCE, "ccw");
    expect(back.crop.x).toBeCloseTo(20, 5);
    expect(back.crop.y).toBeCloseTo(10, 5);
    expect(back.crop.width).toBeCloseTo(80, 5);
    expect(back.crop.height).toBeCloseTo(40, 5);
  });

  test("flipDocument mirrors crop and layers", () => {
    const doc = { ...initialDoc(SOURCE), layers: sampleLayers() };
    const flipped = flipDocument(doc, SOURCE, "h");
    expect(flipped.geometry.flipH).toBe(true);
    const flippedStraight = flipDocument({ ...doc, straighten: 12 }, SOURCE, "h");
    expect(flippedStraight.straighten).toBe(-12);
    const rect = flipped.layers[0];
    if (rect?.kind === "rect") {
      expect(rect.x).toBe(160);
      expect(rect.y).toBe(20);
    }
    const line = flipped.layers[1];
    if (line?.kind === "line") {
      expect(line.from).toEqual({ x: 190, y: 20 });
      expect(line.to).toEqual({ x: 150, y: 60 });
    }
    const vertical = flipDocument(doc, SOURCE, "v");
    const rectV = vertical.layers[0];
    if (rectV?.kind === "rect") {
      expect(rectV.y).toBe(40);
    }
  });

  test("flip on a rotated picture toggles the raw axis that mirrors the shown image", () => {
    const turned = rotateDocument(initialDoc(SOURCE), SOURCE, "cw");
    const flipped = flipDocument(turned, SOURCE, "h");
    expect(flipped.geometry.quarters).toBe(1);
    expect(flipped.geometry.flipH).toBe(false);
    expect(flipped.geometry.flipV).toBe(true);
  });
});

function solidPixels(r: number, g: number, b: number, count = 16): Pixels {
  const data = new Uint8ClampedArray(count * 4);
  for (let index = 0; index < count; index += 1) {
    data[index * 4] = r;
    data[index * 4 + 1] = g;
    data[index * 4 + 2] = b;
    data[index * 4 + 3] = 255;
  }
  return { data, width: count, height: 1 };
}

describe("autoEnhance", () => {
  test("flat mid grey gains contrast and saturation but no exposure", () => {
    const out = autoEnhance(solidPixels(128, 128, 128));
    expect(out.exposure).toBe(0);
    expect(out.contrast).toBeGreaterThan(10);
    expect(out.saturation).toBeGreaterThan(10);
  });

  test("dark photos brighten and bright photos darken", () => {
    const dark = autoEnhance(solidPixels(30, 30, 30));
    const bright = autoEnhance(solidPixels(230, 230, 230));
    expect(dark.exposure).toBeGreaterThan(20);
    expect(bright.exposure).toBeLessThan(-20);
    expect(dark.exposure).toBe(50);
    expect(bright.exposure).toBeGreaterThanOrEqual(-50);
  });

  test("a wide histogram lowers contrast and vivid colour lowers saturation", () => {
    const data = new Uint8ClampedArray(8 * 4);
    data.set([0, 0, 0, 255], 0);
    data.set([255, 255, 255, 255], 4);
    for (let index = 2; index < 8; index += 1) {
      data.set([255, 0, 0, 255], index * 4);
    }
    const out = autoEnhance({ data, width: 8, height: 1 });
    expect(out.contrast).toBeLessThan(0);
    expect(out.saturation).toBeLessThan(0);
  });

  test("transparent pixels are ignored and empty images are neutral", () => {
    const transparent: Pixels = {
      data: new Uint8ClampedArray([255, 255, 255, 0]),
      width: 1,
      height: 1,
    };
    expect(autoEnhance(transparent)).toEqual({ exposure: 0, contrast: 0, saturation: 0 });
    expect(() => autoEnhance(pixels(2, 2, [1, 2, 3]))).toThrow();
  });
});

describe("history labels and jumping", () => {
  test("labels follow undo, redo, amend and jumping keeps the future stack", () => {
    const first = initialDoc(SOURCE);
    let history = initialHistory(first, "Opened");
    const second = { ...first, straighten: 5 };
    history = commitDoc(history, second, "Straighten +5");
    const third = rotateDocument(second, SOURCE, "cw");
    history = commitDoc(history, third, "Rotate right");
    expect(history.pastLabels).toEqual(["Opened", "Straighten +5"]);
    expect(history.presentLabel).toBe("Rotate right");
    history = undoDoc(history);
    expect(history.presentLabel).toBe("Straighten +5");
    expect(history.futureLabels).toEqual(["Rotate right"]);
    history = redoDoc(history);
    expect(history.presentLabel).toBe("Rotate right");
    const edited = { ...third, straighten: 3 };
    history = amendDoc(history, edited, "Rotate again");
    expect(history.presentLabel).toBe("Rotate again");
    history = jumpToHistory(history, 0);
    expect(history.present).toBe(first);
    expect(history.future).toEqual([second, edited]);
    expect(history.futureLabels).toEqual(["Straighten +5", "Rotate again"]);
    history = jumpToHistory(history, 2);
    expect(history.present).toBe(edited);
    expect(history.past).toEqual([first, second]);
    expect(history.future).toEqual([]);
    expect(jumpToHistory(history, 2)).toBe(history);
    expect(jumpToHistory(history, 9)).toBe(history);
    const entries = historyEntries(history);
    expect(entries.map((entry) => entry.label)).toEqual([
      "Opened",
      "Straighten +5",
      "Rotate again",
    ]);
    expect(entries.map((entry) => entry.current)).toEqual([false, false, true]);
    expect(entries.map((entry) => entry.future)).toEqual([false, false, false]);
  });

  test("describeDocChange names adjustments, filters, layers and resizes", () => {
    const base = initialDoc(SOURCE);
    const exposure = { ...base, adjust: { ...base.adjust, exposure: 30 } };
    expect(describeDocChange(base, exposure)).toBe("Exposure +30");
    const negative = { ...base, adjust: { ...base.adjust, contrast: -12 } };
    expect(describeDocChange(base, negative)).toBe("Contrast -12");
    const filter = { ...base, filter: "vivid" as const };
    expect(describeDocChange(base, filter)).toBe("Filter: Vivid");
    const resized = resizeDocument(base, 400, 200);
    expect(describeDocChange(base, resized)).toBe("Resize 400 × 200");
    const text: Layer = {
      id: 1,
      kind: "text",
      visible: true,
      opacity: 100,
      blendMode: "normal",
      text: "Hi",
      x: 10,
      y: 10,
      size: 20,
      color: "#ffffff",
      weight: 700,
    };
    const withText = { ...base, layers: [text] };
    expect(describeDocChange(base, withText)).toBe("Add text");
    const faded = { ...withText, layers: [{ ...text, opacity: 40 }] };
    expect(describeDocChange(withText, faded)).toBe("Opacity 40");
    const blended = { ...withText, layers: [{ ...text, blendMode: "multiply" as const }] };
    expect(describeDocChange(withText, blended)).toBe("Blend mode: Multiply");
    const hidden = { ...withText, layers: [{ ...text, visible: false }] };
    expect(describeDocChange(withText, hidden)).toBe("Hide layer");
  });
});

describe("resize and layer helpers", () => {
  test("resizeDocument scales output and layers, and crop keeps the new density", () => {
    const base = initialDoc(SOURCE);
    const rect: Layer = {
      id: 1,
      kind: "rect",
      visible: true,
      opacity: 100,
      blendMode: "normal",
      x: 10,
      y: 20,
      width: 30,
      height: 40,
      stroke: "#fff",
      fill: null,
      strokeWidth: 2,
    };
    const text: Layer = {
      id: 2,
      kind: "text",
      visible: true,
      opacity: 100,
      blendMode: "normal",
      text: "Hi",
      x: 5,
      y: 6,
      size: 20,
      color: "#fff",
      weight: 700,
    };
    const resized = resizeDocument({ ...base, layers: [rect, text] }, 800, 400);
    expect(outputSize(resized)).toEqual({ width: 800, height: 400 });
    expect(resized.layers[0]).toMatchObject({
      x: 40,
      y: 80,
      width: 120,
      height: 160,
      strokeWidth: 8,
    });
    expect(resized.layers[1]?.kind === "text" ? resized.layers[1].size : 0).toBe(80);
    const cropped = { ...resized, crop: { x: 0, y: 0, width: 100, height: 50 } };
    expect(outputSize(cropped)).toEqual({ width: 400, height: 200 });
    const turned = rotateDocument(resized, SOURCE, "cw");
    expect(turned.scale).toEqual({ x: 4, y: 4 });
    expect(outputSize(turned)).toEqual({ width: 400, height: 800 });
    const clamped = resizeDocument(base, 0, 100_000);
    expect(outputSize(clamped)).toEqual({ width: 1, height: 16_384 });
  });

  test("duplicateLayer, moveLayerTo and scaleLayer copy instead of mutating", () => {
    const layers: readonly Layer[] = [
      { id: 1, kind: "paint", visible: true, opacity: 100, blendMode: "normal", strokes: [{ kind: "brush", color: "#fff", width: 10, points: [{ x: 10, y: 10 }, { x: 30, y: 30 }] }] },
      { id: 2, kind: "text", visible: true, opacity: 100, blendMode: "normal", text: "Hi", x: 0, y: 0, size: 20, color: "#fff", weight: 400 },
    ];
    const duplicated = duplicateLayer(layers, 2);
    expect(duplicated.map((layer) => layer.id)).toEqual([1, 2, 3]);
    expect(duplicateLayer(layers, 9)).toBe(layers);
    expect(moveLayerTo(layers, 1, 1).map((layer) => layer.id)).toEqual([2, 1]);
    expect(moveLayerTo(layers, 1, 0)).toBe(layers);
    expect(moveLayerTo(layers, 9, 0)).toBe(layers);
    const scaled = scaleLayer(layers[0] ?? layers[1] ?? { id: 9, kind: "paint", visible: true, opacity: 100, blendMode: "normal", strokes: [] }, 2, 3);
    expect(scaled.kind).toBe("paint");
    if (scaled.kind === "paint") {
      expect(scaled.strokes[0]?.width).toBe(25);
      expect(scaled.strokes[0]?.points[1]).toEqual({ x: 60, y: 90 });
    }
  });
});

describe("layers", () => {
  test("bounds and hit testing prefer the topmost visible layer", () => {
    const layers = sampleLayers();
    const text = layers[2];
    expect(text).toBeDefined();
    if (text) {
      const bounds = layerBounds(text);
      expect(bounds.x).toBe(5);
      expect(bounds.y).toBe(6);
      expect(bounds.height).toBe(24);
    }
    const hit = hitLayer(layers, { x: 35, y: 45 }, 0);
    expect(hit?.id).toBe(2);
    const hidden = toggleLayerVisible(layers, 2);
    const next = hitLayer(hidden, { x: 35, y: 45 }, 0);
    expect(next?.id).toBe(1);
    expect(hitLayer(layers, { x: 15, y: 25 }, 0)?.id).toBe(3);
    expect(hitLayer(hidden, { x: 150, y: 90 }, 1)).toBeNull();
  });

  test("ellipse hit testing ignores the corners of its box", () => {
    const ellipse: Layer = {
      id: 1,
      kind: "ellipse",
      visible: true,
      opacity: 100,
      blendMode: "normal",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      stroke: "#fff",
      fill: null,
      strokeWidth: 2,
    };
    expect(layerContains(ellipse, { x: 50, y: 25 }, 0)).toBe(true);
    expect(layerContains(ellipse, { x: 2, y: 2 }, 0)).toBe(false);
  });

  test("paint layers hit test strokes and ignore gaps", () => {
    const paint: Layer = {
      id: 1,
      kind: "paint",
      visible: true,
      opacity: 100,
      blendMode: "normal",
      strokes: [
        { kind: "brush", color: "#fff", width: 10, points: [{ x: 10, y: 10 }, { x: 50, y: 10 }] },
        { kind: "eraser", color: "#000", width: 10, points: [{ x: 100, y: 100 }] },
      ],
    };
    expect(layerContains(paint, { x: 30, y: 14 }, 0)).toBe(true);
    expect(layerContains(paint, { x: 30, y: 40 }, 0)).toBe(false);
    expect(layerContains(paint, { x: 100, y: 100 }, 0)).toBe(true);
    const bounds = layerBounds(paint);
    expect(bounds.x).toBe(5);
    expect(bounds.width).toBe(100);
  });

  test("move and resize update geometry", () => {
    const rect: Layer = {
      id: 1,
      kind: "rect",
      visible: true,
      opacity: 100,
      blendMode: "normal",
      x: 10,
      y: 20,
      width: 30,
      height: 40,
      stroke: "#fff",
      fill: null,
      strokeWidth: 2,
    };
    expect(moveLayer(rect, 5, -5)).toMatchObject({ x: 15, y: 15 });
    const line: Layer = {
      id: 2,
      kind: "arrow",
      visible: true,
      opacity: 100,
      blendMode: "normal",
      from: { x: 0, y: 0 },
      to: { x: 100, y: 100 },
      stroke: "#fff",
      strokeWidth: 4,
    };
    expect(handlesFor(line)).toEqual(["from", "to"]);
    const movedEnd = resizeLayer(line, "to", { x: 40, y: 80 });
    if (movedEnd.kind === "arrow") expect(movedEnd.to).toEqual({ x: 40, y: 80 });
    const resized = resizeLayer(rect, "nw", { x: 0, y: 0 });
    if (resized.kind === "rect") {
      expect({ x: resized.x, y: resized.y, width: resized.width, height: resized.height }).toEqual({
        x: 0,
        y: 0,
        width: 40,
        height: 60,
      });
    }
  });

  test("reorder, visibility, removal and strokes work on copies", () => {
    const layers = sampleLayers();
    const up = reorderLayer(layers, 1, 1);
    expect(up.map((layer) => layer.id)).toEqual([2, 1, 3]);
    expect(reorderLayer(layers, 3, 1).map((layer) => layer.id)).toEqual([1, 2, 3]);
    expect(reorderLayer(layers, 1, -1).map((layer) => layer.id)).toEqual([1, 2, 3]);
    expect(removeLayer(layers, 2).map((layer) => layer.id)).toEqual([1, 3]);
    expect(nextLayerId(layers)).toBe(4);
    const paint: Layer = {
      id: 9,
      kind: "paint",
      visible: true,
      opacity: 100,
      blendMode: "normal",
      strokes: [],
    };
    const withPaint = appendStroke([...layers, paint], 9, {
      kind: "brush",
      color: "#fff",
      width: 4,
      points: [{ x: 1, y: 2 }],
    });
    const added = withPaint.find((layer) => layer.id === 9);
    expect(added?.kind === "paint" ? added.strokes.length : 0).toBe(1);
    const cleared = clearPaint(withPaint, 9);
    const empty = cleared.find((layer) => layer.id === 9);
    expect(empty?.kind === "paint" ? empty.strokes.length : -1).toBe(0);
  });

  test("text width grows with wide characters and weight", () => {
    expect(textWidth("hello", 20, 400)).toBeGreaterThan(20);
    expect(textWidth("hello", 20, 700)).toBeGreaterThan(textWidth("hello", 20, 400));
    expect(textWidth("你好", 20, 400)).toBeGreaterThan(textWidth("ab", 20, 400));
    expect(textWidth("", 20, 400)).toBe(1);
  });
});

describe("history", () => {
  test("commit, undo, redo and future clearing", () => {
    const first = initialDoc(SOURCE);
    const second = rotateDocument(first, SOURCE, "cw");
    const third = rotateDocument(second, SOURCE, "cw");
    let history = initialHistory(first);
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);
    history = commitDoc(history, second);
    history = commitDoc(history, third);
    expect(history.present).toBe(third);
    expect(canUndo(history)).toBe(true);
    history = undoDoc(history);
    expect(history.present).toBe(second);
    expect(canRedo(history)).toBe(true);
    history = redoDoc(history);
    expect(history.present).toBe(third);
    history = undoDoc(history);
    const other = initialDoc(SOURCE);
    history = commitDoc(history, other);
    expect(history.present).toBe(other);
    expect(canRedo(history)).toBe(false);
  });

  test("committing an identical document adds no step", () => {
    const doc = initialDoc(SOURCE);
    const history = initialHistory(doc);
    expect(commitDoc(history, { ...doc })).toBe(history);
    expect(amendDoc(history, { ...doc })).toBe(history);
  });

  test("amend replaces the present without adding a past step", () => {
    const first = initialDoc(SOURCE);
    let history = initialHistory(first);
    history = amendDoc(history, { ...first, straighten: 5 });
    expect(history.past.length).toBe(0);
    expect(history.present.straighten).toBe(5);
  });

  test("past steps are capped", () => {
    let doc = initialDoc(SOURCE);
    let history = initialHistory(doc);
    for (let i = 1; i <= 105; i += 1) {
      doc = { ...doc, straighten: i % 2 === 0 ? 2 : -2, crop: { ...doc.crop, x: i } };
      history = commitDoc(history, doc);
    }
    expect(history.past.length).toBe(100);
  });
});

describe("scale, matrices and export", () => {
  test("straightenZoom is 1 with no angle and grows with rotation", () => {
    expect(straightenZoom(100, 100, 0)).toBe(1);
    expect(straightenZoom(100, 100, 45)).toBeCloseTo(Math.SQRT2, 5);
    expect(straightenZoom(200, 100, 45)).toBeCloseTo(2.12132, 4);
    expect(straightenZoom(100, 100, -45)).toBeCloseTo(Math.SQRT2, 5);
  });

  test("baseMatrix maps identity, scaling and cropping", () => {
    const identity = baseMatrix(SOURCE, { quarters: 0, flipH: false, flipV: false }, { x: 0, y: 0, width: 200, height: 100 }, 0, { width: 200, height: 100 });
    expect([...identity].map((value) => Math.round(value))).toEqual([1, 0, 0, 1, 0, 0]);
    const doubled = baseMatrix(SOURCE, { quarters: 0, flipH: false, flipV: false }, { x: 0, y: 0, width: 200, height: 100 }, 0, { width: 400, height: 200 });
    expect(applyPoint(doubled, { x: 50, y: 25 })).toEqual({ x: 100, y: 50 });
    const cropped = baseMatrix(SOURCE, { quarters: 0, flipH: false, flipV: false }, { x: 10, y: 20, width: 50, height: 25 }, 0, { width: 50, height: 25 });
    expect(applyPoint(cropped, { x: 35, y: 32.5 })).toEqual({ x: 25, y: 12.5 });
  });

  test("baseMatrix rotates a picture clockwise into its new output", () => {
    const geo: Geometry = { quarters: 1, flipH: false, flipV: false };
    const matrix = baseMatrix(SOURCE, geo, { x: 0, y: 0, width: 100, height: 200 }, 0, { width: 100, height: 200 });
    const topLeft = applyPoint(matrix, { x: 0, y: 0 });
    const bottomRight = applyPoint(matrix, { x: 200, y: 100 });
    expect(topLeft.x).toBeCloseTo(100, 5);
    expect(topLeft.y).toBeCloseTo(0, 5);
    expect(bottomRight.x).toBeCloseTo(0, 5);
    expect(bottomRight.y).toBeCloseTo(200, 5);
  });

  test("fit scale fits the room with padding and caps enlargement", () => {
    expect(fitScaleFor({ width: 1032, height: 832 }, { width: 800, height: 400 })).toBeCloseTo(1.25, 5);
    expect(fitScaleFor({ width: 2000, height: 2000 }, { width: 100, height: 50 })).toBe(4);
    expect(viewScale(null, { width: 100, height: 50 }, 100)).toBe(1);
    expect(viewScale(null, { width: 100, height: 50 }, "fit")).toBe(0);
    expect(viewScale({ width: 800, height: 600 }, { width: 100, height: 50 }, 100)).toBe(1);
    expect(viewScale({ width: 800, height: 600 }, { width: 100, height: 50 }, 50)).toBe(0.5);
    expect(viewScale({ width: 800, height: 600 }, { width: 100, height: 50 }, "fit")).toBeGreaterThan(1);
  });

  test("zoom steps move through the preset ladder and stop at the ends", () => {
    expect(stepZoom(100, 1)).toBe(150);
    expect(stepZoom(100, -1)).toBe(75);
    expect(stepZoom(400, 1)).toBe(400);
    expect(stepZoom(10, -1)).toBe(10);
  });

  test("export names, sizes and formats", () => {
    expect(exportName("Beach.HEIC", "jpeg")).toBe("Beach-edited.jpg");
    expect(exportName("photo", "png")).toBe("photo-edited.png");
    expect(exportName("   ", "webp")).toBe("image-edited.webp");
    const doc = initialDoc(SOURCE);
    expect(exportSize(doc, 100_000_000)).toEqual({ width: 200, height: 100 });
    expect(exportSize(doc, 5000)).toEqual({ width: 100, height: 50 });
    expect(exportSize(doc, 10)).toEqual({ width: 4, height: 2 });
    expect(outputSize(doc)).toEqual({ width: 200, height: 100 });
  });

  test("applyPoint composes translations", () => {
    const point: Point = { x: 3, y: 4 };
    expect(applyPoint([2, 0, 0, 2, 10, 20], point)).toEqual({ x: 16, y: 28 });
  });
});
