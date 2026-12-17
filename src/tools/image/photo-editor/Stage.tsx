import { Minus, Plus } from "lucide-react";
import {
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { cx } from "#/lib/cx";
import { clamp, formatNumber } from "#/lib/format";
import { IconButton, buttonClass, useCanvasDraw } from "#/ui";
import {
  applyAdjustments,
  appendStroke,
  aspectRatioOf,
  CROP_HANDLES,
  DEFAULT_BLEND_MODE,
  DEFAULT_LAYER_OPACITY,
  handlesFor,
  handlePosition,
  hitLayer,
  layerBounds,
  moveCrop,
  moveLayer,
  nextLayerId,
  orientationMatrix,
  orientedSize,
  outputSize,
  replaceLayer,
  resizeCrop,
  resizeLayer,
  straightenZoom,
  stepZoom,
  type BoxLayer,
  type CropAspect,
  type CropHandle,
  type Layer,
  type LayerHandle,
  type LineLayer,
  type PaintLayer,
  type PhotoDoc,
  type Point,
  type Size,
  type Stroke,
  type TextLayer,
  type ToolId,
} from "./logic";
import { drawAnnotationLayers, paintBase } from "./draw";
import type { BrushDraft, MarkDraft, TextDraft } from "./drafts";
import { s } from "./strings";

const PREVIEW_SIDE = 960;
const MAX_DISPLAY_SIDE = 2400;
const MAX_DISPLAY_PIXELS = 6_000_000;
const TAP_SLOP = 3;

const MARK = "#ffffff";
const MARK_EDGE = "rgba(12, 14, 16, 0.62)";
const SCRIM = "rgba(12, 14, 16, 0.55)";

const SELECTION_STYLE: CSSProperties = {
  outline: `1.5px dashed ${MARK}`,
  boxShadow: `0 0 0 1px ${MARK_EDGE}`,
};

const KNOB_STYLE: CSSProperties = {
  background: MARK,
  boxShadow: `0 0 0 1.5px ${MARK_EDGE}, 0 1px 3px ${MARK_EDGE}`,
};

const CROP_BOX_STYLE: CSSProperties = {
  border: `2px solid ${MARK}`,
  boxShadow: `0 0 0 1px ${MARK_EDGE}`,
};

const CROP_SCRIM_STYLE: CSSProperties = {
  boxShadow: `0 0 0 9999px ${SCRIM}`,
};

interface DragBase {
  pointer: number;
  started: boolean;
  current: PhotoDoc;
}

interface MoveDrag extends DragBase {
  kind: "move-layer";
  layerId: number;
  base: PhotoDoc;
  start: Point;
  startClient: Point;
}

interface ResizeDrag extends DragBase {
  kind: "resize-layer";
  layerId: number;
  handle: LayerHandle;
  base: PhotoDoc;
  startClient: Point;
}

interface DrawMarkDrag extends DragBase {
  kind: "draw-mark";
  base: PhotoDoc;
  layer: BoxLayer | LineLayer;
  start: Point;
  startClient: Point;
  moved: boolean;
}

interface PaintDrag extends DragBase {
  kind: "paint";
  base: PhotoDoc;
  layerId: number;
  stroke: Stroke;
}

interface CropMoveDrag extends DragBase {
  kind: "crop-move";
  base: PhotoDoc;
  start: Point;
  startClient: Point;
}

interface CropResizeDrag extends DragBase {
  kind: "crop-resize";
  base: PhotoDoc;
  handle: CropHandle;
  startClient: Point;
}

type Drag =
  | MoveDrag
  | ResizeDrag
  | DrawMarkDrag
  | PaintDrag
  | CropMoveDrag
  | CropResizeDrag;

interface BaseCache {
  key: string;
  canvas: HTMLCanvasElement;
  pixels: ImageData;
}

interface AdjustedCache {
  key: string;
  canvas: HTMLCanvasElement;
}

function updateDrawLayer(
  layer: BoxLayer | LineLayer,
  start: Point,
  point: Point,
): BoxLayer | LineLayer {
  switch (layer.kind) {
    case "rect":
    case "ellipse":
      return {
        id: layer.id,
        kind: layer.kind,
        visible: layer.visible,
        opacity: layer.opacity,
        blendMode: layer.blendMode,
        x: Math.min(start.x, point.x),
        y: Math.min(start.y, point.y),
        width: Math.max(1, Math.abs(point.x - start.x)),
        height: Math.max(1, Math.abs(point.y - start.y)),
        stroke: layer.stroke,
        fill: layer.fill,
        strokeWidth: layer.strokeWidth,
      };
    case "line":
    case "arrow":
      return {
        id: layer.id,
        kind: layer.kind,
        visible: layer.visible,
        opacity: layer.opacity,
        blendMode: layer.blendMode,
        from: layer.from,
        to: point,
        stroke: layer.stroke,
        strokeWidth: layer.strokeWidth,
      };
  }
}

function defaultDrawLayer(
  layer: BoxLayer | LineLayer,
  start: Point,
  size: Size,
): BoxLayer | LineLayer {
  const defaultW = Math.max(40, Math.round(size.width * 0.18));
  const defaultH = Math.max(30, Math.round(size.height * 0.18));
  const reach = Math.min(160, Math.max(40, size.width * 0.25));
  switch (layer.kind) {
    case "rect":
    case "ellipse":
      return {
        id: layer.id,
        kind: layer.kind,
        visible: layer.visible,
        opacity: layer.opacity,
        blendMode: layer.blendMode,
        x: clamp(start.x, 0, Math.max(0, size.width - defaultW)),
        y: clamp(start.y, 0, Math.max(0, size.height - defaultH)),
        width: Math.min(defaultW, size.width),
        height: Math.min(defaultH, size.height),
        stroke: layer.stroke,
        fill: layer.fill,
        strokeWidth: layer.strokeWidth,
      };
    case "line":
    case "arrow":
      return {
        id: layer.id,
        kind: layer.kind,
        visible: layer.visible,
        opacity: layer.opacity,
        blendMode: layer.blendMode,
        from: layer.from,
        to: { x: clamp(start.x + reach, 0, size.width), y: start.y },
        stroke: layer.stroke,
        strokeWidth: layer.strokeWidth,
      };
  }
}

const HANDLE_CURSOR: Record<LayerHandle, string> = {
  nw: "cursor-nwse-resize",
  n: "cursor-ns-resize",
  ne: "cursor-nesw-resize",
  e: "cursor-ew-resize",
  se: "cursor-nwse-resize",
  s: "cursor-ns-resize",
  sw: "cursor-nesw-resize",
  w: "cursor-ew-resize",
  from: "cursor-move",
  to: "cursor-move",
};

const CROP_CURSOR: Record<CropHandle, string> = {
  nw: "cursor-nwse-resize",
  n: "cursor-ns-resize",
  ne: "cursor-nesw-resize",
  e: "cursor-ew-resize",
  se: "cursor-nwse-resize",
  s: "cursor-ns-resize",
  sw: "cursor-nesw-resize",
  w: "cursor-ew-resize",
};

const CROP_PLACE: Record<CropHandle, { left: string; top: string }> = {
  nw: { left: "0%", top: "0%" },
  n: { left: "50%", top: "0%" },
  ne: { left: "100%", top: "0%" },
  e: { left: "100%", top: "50%" },
  se: { left: "100%", top: "100%" },
  s: { left: "50%", top: "100%" },
  sw: { left: "0%", top: "100%" },
  w: { left: "0%", top: "50%" },
};

export interface StageProps {
  photo: { id: number; bitmap: ImageBitmap; name: string };
  doc: PhotoDoc;
  tool: ToolId;
  selected: number | null;
  cropAspect: CropAspect;
  cropMode: boolean;
  checkerboard: boolean;
  display: Size;
  scale: number;
  zoom: number | "fit";
  textDraft: TextDraft;
  markDraft: MarkDraft;
  brushDraft: BrushDraft;
  onZoom: (zoom: number | "fit") => void;
  onRoom: (room: Size) => void;
  onSelect: (id: number | null) => void;
  onBeginEdit: () => void;
  onLiveDoc: (doc: PhotoDoc) => void;
  onEndEdit: (doc: PhotoDoc) => void;
  onAnnounce: (text: string) => void;
}

export function Stage(props: StageProps) {
  const wellObserver = useRef<ResizeObserver | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const baseRef = useRef<BaseCache | null>(null);
  const adjustedRef = useRef<AdjustedCache | null>(null);

  const [attachWell] = useState(() => (node: HTMLDivElement | null) => {
    wellObserver.current?.disconnect();
    wellObserver.current = null;
    if (!node) return;
    const measure = () =>
      props.onRoom({
        width: Math.max(1, node.clientWidth),
        height: Math.max(1, node.clientHeight),
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    wellObserver.current = observer;
  });

  const source = { width: props.photo.bitmap.width, height: props.photo.bitmap.height };
  const logical = outputSize(props.doc);
  const oriented = orientedSize(source, props.doc.geometry);
  const cropMode = props.cropMode;
  const selectedLayer =
    !cropMode && props.tool === "select" && props.selected !== null
      ? (props.doc.layers.find((layer) => layer.id === props.selected) ?? null)
      : null;

  function drawCanvas(canvas: HTMLCanvasElement): void {
    const display = props.display;
    if (!(display.width > 0 && display.height > 0)) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const area = display.width * display.height * dpr * dpr;
    const cap = Math.min(
      1,
      Math.sqrt(MAX_DISPLAY_PIXELS / Math.max(1, area)),
      MAX_DISPLAY_SIDE / Math.max(1, Math.max(display.width, display.height) * dpr),
    );
    const pixelScale = Math.max(0.05, dpr * cap);
    const targetW = Math.max(1, Math.round(display.width * pixelScale));
    const targetH = Math.max(1, Math.round(display.height * pixelScale));
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, targetW, targetH);

    if (cropMode) {
      const fit = display.width / Math.max(1, oriented.width);
      const cropCenterX = (props.doc.crop.x + props.doc.crop.width / 2) * fit;
      const cropCenterY = (props.doc.crop.y + props.doc.crop.height / 2) * fit;
      const sourceCenterX = props.doc.crop.x + props.doc.crop.width / 2;
      const sourceCenterY = props.doc.crop.y + props.doc.crop.height / 2;
      const zoom = straightenZoom(props.doc.crop.width, props.doc.crop.height, props.doc.straighten);
      context.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
      context.translate(cropCenterX, cropCenterY);
      context.rotate((props.doc.straighten * Math.PI) / 180);
      context.scale(zoom * fit, zoom * fit);
      context.translate(-sourceCenterX, -sourceCenterY);
      const orientation = orientationMatrix(source, props.doc.geometry);
      context.transform(
        orientation[0],
        orientation[1],
        orientation[2],
        orientation[3],
        orientation[4],
        orientation[5],
      );
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(props.photo.bitmap, 0, 0);
      return;
    }

    const previewScale = Math.min(1, PREVIEW_SIDE / Math.max(logical.width, logical.height));
    const previewW = Math.max(1, Math.round(logical.width * previewScale));
    const previewH = Math.max(1, Math.round(logical.height * previewScale));
    const geometryKey = [
      props.photo.id,
      props.doc.geometry.quarters,
      props.doc.geometry.flipH,
      props.doc.geometry.flipV,
      props.doc.crop.x,
      props.doc.crop.y,
      props.doc.crop.width,
      props.doc.crop.height,
      props.doc.straighten,
      previewW,
      previewH,
    ].join("|");
    let base = baseRef.current;
    if (!base || base.key !== geometryKey) {
      const baseCanvas = document.createElement("canvas");
      baseCanvas.width = previewW;
      baseCanvas.height = previewH;
      const baseCtx = baseCanvas.getContext("2d");
      if (!baseCtx) return;
      paintBase(baseCtx, props.photo.bitmap, props.doc, previewW, previewH, null);
      const pixels = baseCtx.getImageData(0, 0, previewW, previewH);
      base = { key: geometryKey, canvas: baseCanvas, pixels };
      baseRef.current = base;
    }

    const adjustKey = [
      props.doc.adjust.exposure,
      props.doc.adjust.brightness,
      props.doc.adjust.contrast,
      props.doc.adjust.highlights,
      props.doc.adjust.shadows,
      props.doc.adjust.saturation,
      props.doc.adjust.vibrance,
      props.doc.adjust.temperature,
      props.doc.adjust.tint,
      props.doc.adjust.sharpness,
      props.doc.adjust.vignette,
      props.doc.filter,
    ].join(",");
    const fullAdjustKey = `${geometryKey}|${adjustKey}`;
    let adjusted = adjustedRef.current;
    if (!adjusted || adjusted.key !== fullAdjustKey) {
      const adjustedCanvas = document.createElement("canvas");
      adjustedCanvas.width = previewW;
      adjustedCanvas.height = previewH;
      const adjustedCtx = adjustedCanvas.getContext("2d");
      if (!adjustedCtx) return;
      const result = applyAdjustments(base.pixels, props.doc.adjust, props.doc.filter);
      adjustedCtx.putImageData(new ImageData(result.data, previewW, previewH), 0, 0);
      adjusted = { key: fullAdjustKey, canvas: adjustedCanvas };
      adjustedRef.current = adjusted;
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(adjusted.canvas, 0, 0, previewW, previewH, 0, 0, targetW, targetH);
    drawAnnotationLayers(
      context,
      props.doc.layers,
      targetW,
      targetH,
      logical.width,
      logical.height,
    );
  }

  useCanvasDraw(canvasRef, drawCanvas, [
    props.photo.id,
    props.photo.bitmap,
    props.doc,
    props.display.width,
    props.display.height,
    props.cropMode,
    props.scale,
  ]);

  function capture(pointerId: number): void {
    try {
      overlayRef.current?.setPointerCapture(pointerId);
    } catch {
      // A pointer the browser does not track cannot be captured; the drag still works.
    }
  }

  function pointOf(event: { clientX: number; clientY: number }): Point {
    const box = frameRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return { x: 0, y: 0 };
    if (cropMode) {
      return {
        x: ((event.clientX - box.left) / box.width) * oriented.width,
        y: ((event.clientY - box.top) / box.height) * oriented.height,
      };
    }
    const x = ((event.clientX - box.left) / box.width) * logical.width;
    const y = ((event.clientY - box.top) / box.height) * logical.height;
    return {
      x: clamp(x, 0, logical.width),
      y: clamp(y, 0, logical.height),
    };
  }

  function beginEdit(): void {
    props.onBeginEdit();
  }

  function ensureStarted(drag: Drag): void {
    if (drag.started) return;
    drag.started = true;
    beginEdit();
  }

  function startResize(event: ReactPointerEvent<HTMLElement>, layer: Layer, handle: LayerHandle) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    capture(event.pointerId);
    dragRef.current = {
      kind: "resize-layer",
      pointer: event.pointerId,
      layerId: layer.id,
      handle,
      base: props.doc,
      started: false,
      current: props.doc,
      startClient: { x: event.clientX, y: event.clientY },
    };
  }

  function startCropMove(event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    capture(event.pointerId);
    dragRef.current = {
      kind: "crop-move",
      pointer: event.pointerId,
      base: props.doc,
      start: pointOf(event),
      startClient: { x: event.clientX, y: event.clientY },
      started: false,
      current: props.doc,
    };
  }

  function startCropResize(event: ReactPointerEvent<HTMLElement>, handle: CropHandle) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    capture(event.pointerId);
    dragRef.current = {
      kind: "crop-resize",
      pointer: event.pointerId,
      handle,
      base: props.doc,
      started: false,
      current: props.doc,
      startClient: { x: event.clientX, y: event.clientY },
    };
  }

  function startPaint(event: ReactPointerEvent<HTMLElement>, point: Point): void {
    const tool = props.tool;
    if (tool !== "brush" && tool !== "eraser") return;
    let base = props.doc;
    let target = base.layers.find(
      (layer) => layer.id === props.selected && layer.kind === "paint",
    );
    if (!target && tool === "eraser") {
      const paints = base.layers.filter((layer) => layer.kind === "paint");
      target = paints.at(-1);
    }
    if (!target) {
      if (tool === "eraser") {
        props.onAnnounce(s.noPaintLayer);
        return;
      }
      const id = nextLayerId(base.layers);
      const created: PaintLayer = {
        id,
        kind: "paint",
        visible: true,
        opacity: DEFAULT_LAYER_OPACITY,
        blendMode: DEFAULT_BLEND_MODE,
        strokes: [],
      };
      base = { ...base, layers: [...base.layers, created] };
      target = created;
      props.onAnnounce(s.paintLayerAdded);
    }
    const stroke: Stroke = {
      kind: tool === "brush" ? "brush" : "eraser",
      color: props.brushDraft.color,
      width: tool === "brush" ? props.brushDraft.width : props.brushDraft.eraserWidth,
      points: [point],
    };
    const nextDoc: PhotoDoc = {
      ...base,
      layers: appendStroke(base.layers, target.id, stroke),
    };
    beginEdit();
    props.onLiveDoc(nextDoc);
    props.onSelect(target.id);
    dragRef.current = {
      kind: "paint",
      pointer: event.pointerId,
      base,
      layerId: target.id,
      stroke,
      started: true,
      current: nextDoc,
    };
  }

  function press(event: ReactPointerEvent<HTMLDivElement>): void {
    if (cropMode) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    capture(event.pointerId);
    const point = pointOf(event);
    const tool = props.tool;

    if (tool === "select") {
      const tolerance = props.scale > 0 ? Math.max(0.5, 4 / props.scale) : 4;
      const hit = hitLayer(props.doc.layers, point, tolerance);
      props.onSelect(hit ? hit.id : null);
      if (!hit) return;
      dragRef.current = {
        kind: "move-layer",
        pointer: event.pointerId,
        layerId: hit.id,
        base: props.doc,
        start: point,
        startClient: { x: event.clientX, y: event.clientY },
        started: false,
        current: props.doc,
      };
      return;
    }

    if (tool === "text") {
      event.preventDefault();
      const id = nextLayerId(props.doc.layers);
      const layer: TextLayer = {
        id,
        kind: "text",
        visible: true,
        opacity: DEFAULT_LAYER_OPACITY,
        blendMode: DEFAULT_BLEND_MODE,
        text: props.textDraft.text.trim() === "" ? s.textPlaceholder : props.textDraft.text,
        x: point.x,
        y: point.y,
        size: props.textDraft.size,
        color: props.textDraft.color,
        weight: props.textDraft.weight,
      };
      const nextDoc: PhotoDoc = { ...props.doc, layers: [...props.doc.layers, layer] };
      beginEdit();
      props.onLiveDoc(nextDoc);
      props.onEndEdit(nextDoc);
      props.onSelect(id);
      props.onAnnounce(s.textAdded);
      return;
    }

    if (tool === "rect" || tool === "ellipse" || tool === "line" || tool === "arrow") {
      event.preventDefault();
      const id = nextLayerId(props.doc.layers);
      let layer: BoxLayer | LineLayer;
      if (tool === "rect" || tool === "ellipse") {
        layer = {
          id,
          kind: tool,
          visible: true,
          opacity: DEFAULT_LAYER_OPACITY,
          blendMode: DEFAULT_BLEND_MODE,
          x: point.x,
          y: point.y,
          width: 1,
          height: 1,
          stroke: props.markDraft.stroke,
          fill: props.markDraft.fillEnabled ? props.markDraft.fill : null,
          strokeWidth: props.markDraft.strokeWidth,
        };
      } else {
        layer = {
          id,
          kind: tool,
          visible: true,
          opacity: DEFAULT_LAYER_OPACITY,
          blendMode: DEFAULT_BLEND_MODE,
          from: point,
          to: point,
          stroke: props.markDraft.stroke,
          strokeWidth: props.markDraft.strokeWidth,
        };
      }
      const nextDoc: PhotoDoc = { ...props.doc, layers: [...props.doc.layers, layer] };
      beginEdit();
      props.onLiveDoc(nextDoc);
      props.onSelect(id);
      dragRef.current = {
        kind: "draw-mark",
        pointer: event.pointerId,
        base: props.doc,
        layer,
        start: point,
        startClient: { x: event.clientX, y: event.clientY },
        moved: false,
        started: true,
        current: nextDoc,
      };
      return;
    }

    if (tool === "brush" || tool === "eraser") {
      event.preventDefault();
      startPaint(event, point);
    }
  }

  function move(event: ReactPointerEvent<HTMLDivElement>): void {
    const drag = dragRef.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    const point = pointOf(event);

    if (drag.kind === "move-layer") {
      if (
        !drag.started &&
        Math.hypot(event.clientX - drag.startClient.x, event.clientY - drag.startClient.y) <
          TAP_SLOP
      ) {
        return;
      }
      ensureStarted(drag);
      const layer = drag.base.layers.find((item) => item.id === drag.layerId);
      if (!layer) return;
      const nextLayer = moveLayer(layer, point.x - drag.start.x, point.y - drag.start.y);
      const nextDoc: PhotoDoc = {
        ...drag.base,
        layers: replaceLayer(drag.base.layers, nextLayer),
      };
      drag.current = nextDoc;
      props.onLiveDoc(nextDoc);
      return;
    }

    if (drag.kind === "resize-layer") {
      if (
        !drag.started &&
        Math.hypot(event.clientX - drag.startClient.x, event.clientY - drag.startClient.y) <
          TAP_SLOP
      ) {
        return;
      }
      ensureStarted(drag);
      const layer = drag.base.layers.find((item) => item.id === drag.layerId);
      if (!layer) return;
      const nextLayer = resizeLayer(layer, drag.handle, point);
      const nextDoc: PhotoDoc = {
        ...drag.base,
        layers: replaceLayer(drag.base.layers, nextLayer),
      };
      drag.current = nextDoc;
      props.onLiveDoc(nextDoc);
      return;
    }

    if (drag.kind === "draw-mark") {
      if (
        !drag.moved &&
        Math.hypot(event.clientX - drag.startClient.x, event.clientY - drag.startClient.y) >=
          TAP_SLOP
      ) {
        drag.moved = true;
      }
      const nextLayer = updateDrawLayer(drag.layer, drag.start, point);
      drag.layer = nextLayer;
      const nextDoc: PhotoDoc = {
        ...drag.base,
        layers: [...drag.base.layers, nextLayer],
      };
      drag.current = nextDoc;
      props.onLiveDoc(nextDoc);
      return;
    }

    if (drag.kind === "paint") {
      const points = drag.stroke.points;
      const last = points.at(-1);
      const minDistance = Math.max(0.2, 0.75 / Math.max(0.01, props.scale));
      if (last && Math.hypot(point.x - last.x, point.y - last.y) < minDistance) return;
      drag.stroke = { ...drag.stroke, points: [...points, point] };
      const nextDoc: PhotoDoc = {
        ...drag.base,
        layers: appendStroke(drag.base.layers, drag.layerId, drag.stroke),
      };
      drag.current = nextDoc;
      props.onLiveDoc(nextDoc);
      return;
    }

    if (drag.kind === "crop-move") {
      if (
        !drag.started &&
        Math.hypot(event.clientX - drag.startClient.x, event.clientY - drag.startClient.y) <
          TAP_SLOP
      ) {
        return;
      }
      ensureStarted(drag);
      const bounds = orientedSize(source, drag.base.geometry);
      const crop = moveCrop(
        drag.base.crop,
        point.x - drag.start.x,
        point.y - drag.start.y,
        bounds,
      );
      const nextDoc: PhotoDoc = { ...drag.base, crop };
      drag.current = nextDoc;
      props.onLiveDoc(nextDoc);
      return;
    }

    if (drag.kind === "crop-resize") {
      if (
        !drag.started &&
        Math.hypot(event.clientX - drag.startClient.x, event.clientY - drag.startClient.y) <
          TAP_SLOP
      ) {
        return;
      }
      ensureStarted(drag);
      const bounds = orientedSize(source, drag.base.geometry);
      const crop = resizeCrop(
        drag.base.crop,
        drag.handle,
        point,
        bounds,
        aspectRatioOf(props.cropAspect),
      );
      const nextDoc: PhotoDoc = { ...drag.base, crop };
      drag.current = nextDoc;
      props.onLiveDoc(nextDoc);
    }
  }

  function finish(event: ReactPointerEvent<HTMLDivElement>): void {
    const drag = dragRef.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.started) return;
    if (drag.kind === "draw-mark" && !drag.moved && event.type === "pointerup") {
      const size = outputSize(drag.base);
      const finalLayer = defaultDrawLayer(drag.layer, drag.start, size);
      const finalDoc: PhotoDoc = {
        ...drag.base,
        layers: [...drag.base.layers, finalLayer],
      };
      drag.current = finalDoc;
      props.onLiveDoc(finalDoc);
    }
    props.onEndEdit(drag.current);
  }

  function zoomBy(direction: 1 | -1): void {
    const currentPercent = props.zoom === "fit" ? Math.round(props.scale * 100) : props.zoom;
    props.onZoom(stepZoom(currentPercent, direction));
  }

  const cropBounds = oriented;
  const selectedBounds = selectedLayer ? layerBounds(selectedLayer) : null;
  const cropPercent = {
    left: `${(props.doc.crop.x / Math.max(1, cropBounds.width)) * 100}%`,
    top: `${(props.doc.crop.y / Math.max(1, cropBounds.height)) * 100}%`,
    width: `${(props.doc.crop.width / Math.max(1, cropBounds.width)) * 100}%`,
    height: `${(props.doc.crop.height / Math.max(1, cropBounds.height)) * 100}%`,
  };

  return (
    <div ref={attachWell} className="relative min-h-0 flex-1 overflow-hidden bg-sunken">
      <div className={cx("absolute inset-0 overflow-auto", props.checkerboard && "checker")}>
        {props.display.width > 0 && props.display.height > 0 ? (
          <div className="flex h-max min-h-full w-max min-w-full items-center justify-center p-4">
            <div
              ref={frameRef}
              role="region"
              aria-label={s.stageLabel(props.photo.name)}
              tabIndex={0}
              className="relative shrink-0 shadow-lift outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              style={{ width: props.display.width, height: props.display.height }}
            >
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={s.canvasLabel(
                  props.photo.name,
                  formatNumber(logical.width, 0),
                  formatNumber(logical.height, 0),
                )}
                className="block size-full touch-none select-none"
              />
              {cropMode ? (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                  <div className="absolute" style={{ ...CROP_SCRIM_STYLE, ...cropPercent }} />
                </div>
              ) : null}
              <div
                ref={overlayRef}
                className={cx(
                  "absolute inset-0 touch-none",
                  cropMode
                    ? ""
                    : props.tool === "select"
                      ? "cursor-default"
                      : props.tool === "text"
                        ? "cursor-text"
                        : "cursor-crosshair",
                )}
                onPointerDown={press}
                onPointerMove={move}
                onPointerUp={finish}
                onPointerCancel={finish}
                onLostPointerCapture={finish}
              >
                {cropMode ? (
                  <div
                    className="absolute cursor-move touch-none"
                    style={{ ...CROP_BOX_STYLE, ...cropPercent }}
                    onPointerDown={startCropMove}
                  >
                    {CROP_HANDLES.map((handle) => {
                      const place = CROP_PLACE[handle];
                      return (
                        <span
                          key={handle}
                          aria-hidden="true"
                          className={cx(
                            "absolute flex size-7 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center max-sm:size-11 pointer-coarse:size-11",
                            CROP_CURSOR[handle],
                          )}
                          style={{ left: place.left, top: place.top }}
                          onPointerDown={(event) => startCropResize(event, handle)}
                        >
                          <span
                            className="pointer-events-none block size-3 rounded-full"
                            style={KNOB_STYLE}
                          />
                        </span>
                      );
                    })}
                  </div>
                ) : null}
                {selectedLayer && selectedBounds ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute"
                    style={{
                      ...SELECTION_STYLE,
                      left: `${(selectedBounds.x / Math.max(1, logical.width)) * 100}%`,
                      top: `${(selectedBounds.y / Math.max(1, logical.height)) * 100}%`,
                      width: `${(selectedBounds.width / Math.max(1, logical.width)) * 100}%`,
                      height: `${(selectedBounds.height / Math.max(1, logical.height)) * 100}%`,
                    }}
                  >
                    {handlesFor(selectedLayer).map((handle) => {
                      const at = handlePosition(selectedLayer, handle);
                      const left =
                        ((at.x - selectedBounds.x) / Math.max(1, selectedBounds.width)) * 100;
                      const top =
                        ((at.y - selectedBounds.y) / Math.max(1, selectedBounds.height)) * 100;
                      return (
                        <span
                          key={handle}
                          className={cx(
                            "pointer-events-auto absolute flex size-7 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center max-sm:size-11 pointer-coarse:size-11",
                            HANDLE_CURSOR[handle],
                          )}
                          style={{ left: `${left}%`, top: `${top}%` }}
                          onPointerDown={(event) => startResize(event, selectedLayer, handle)}
                        >
                          <span
                            className="pointer-events-none block size-3 rounded-full"
                            style={KNOB_STYLE}
                          />
                        </span>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {!cropMode ? (
        <div
          role="group"
          aria-label={s.zoomBar}
          className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-line bg-surface/95 px-1.5 py-1 shadow-lift"
        >
          <IconButton
            label={s.zoomOut}
            icon={<Minus aria-hidden="true" />}
            onClick={() => zoomBy(-1)}
          />
          <button
            type="button"
            aria-pressed={props.zoom === "fit"}
            onClick={() => props.onZoom("fit")}
            className={buttonClass(
              "secondary",
              "sm",
              cx(
                "rounded-full px-2",
                props.zoom === "fit" && "border-accent-line! bg-accent-soft! text-accent-text!",
              ),
            )}
          >
            {s.fit}
          </button>
          {[25, 50, 100, 200].map((preset) => (
            <button
              key={preset}
              type="button"
              aria-label={s.zoomTo(preset)}
              aria-pressed={props.zoom === preset}
              onClick={() => props.onZoom(preset)}
              className={buttonClass(
                "ghost",
                "sm",
                cx(
                  "rounded-full px-2 font-mono tabular",
                  props.zoom === preset && "border border-accent-line! bg-accent-soft! text-accent-text!",
                ),
              )}
            >
              {s.zoomPreset(preset)}
            </button>
          ))}
          <IconButton
            label={s.zoomIn}
            icon={<Plus aria-hidden="true" />}
            onClick={() => zoomBy(1)}
          />
        </div>
      ) : null}
    </div>
  );
}
