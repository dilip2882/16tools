import {
  ArrowUpRight,
  Brush,
  Circle,
  Crop,
  Download,
  Eraser,
  Layers,
  Minus,
  MousePointer2,
  Redo2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Type,
  Undo2,
  X,
} from "lucide-react";
import { Suspense, lazy, useRef, useState, type ReactNode } from "react";
import { decodeBitmap } from "#/engines/image-canvas";
import { cx } from "#/lib/cx";
import { downloadBlob } from "#/lib/download";
import { ToolError } from "#/lib/errors";
import { dataUrlToBlob } from "#/lib/files";
import { formatBytes, clamp, formatNumber } from "#/lib/format";
import { isString } from "#/lib/guards";
import type { JsonValue } from "#/lib/json-value";
import {
  Button,
  Dropzone,
  ErrorNotice,
  IconButton,
  Notice,
  NumberInput,
  Segmented,
  Slider,
  Spinner,
  Toggle,
  useCleanupValue,
  useInputLimits,
  useToolFileTarget,
  useToolRuntime,
  useUnmount,
  useWindowEvent,
} from "#/ui";
import {
  ADJUSTMENT_KEYS,
  ADJUSTMENT_LABELS,
  BLEND_LABELS,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_BLEND_MODE,
  DEFAULT_LAYER_OPACITY,
  FILTER_IDS,
  FILTER_LABELS,
  MAX_RESIZE_SIDE,
  amendDoc,
  canRedo,
  canUndo,
  clearPaint,
  commitDoc,
  describeDocChange,
  exportName,
  initialDoc,
  initialHistory,
  jumpToHistory,
  moveLayer,
  nextLayerId,
  orientedSize,
  outputSize,
  redoDoc,
  reorderLayer,
  replaceLayer,
  resetCrop,
  stepZoom,
  textHeight,
  textWidth,
  toggleLayerVisible,
  undoDoc,
  viewScale,
  type AdjustmentKey,
  type BlendMode,
  type CropAspect,
  type ExportFormat,
  type FilterId,
  type History,
  type PaintLayer,
  type PhotoDoc,
  type Pixels,
  type Point,
  type Size,
  type ToolId,
} from "./logic";
import {
  applyCommand,
  getState,
  parseOperations,
  type AiEditImage,
  type AiEditOutcome,
  type CommandContext,
  type PhotoStateSummary,
} from "./commands";
import {
  DEFAULT_BRUSH_DRAFT,
  DEFAULT_MARK_DRAFT,
  DEFAULT_TEXT_DRAFT,
  type BrushDraft,
  type MarkDraft,
  type TextDraft,
} from "./drafts";
import {
  blobToDataUrl,
  exportAiPreview,
  exportPhoto,
  registerLayerImage,
  samplePixels,
} from "./draw";
import { HistoryPanel } from "./HistoryPanel";
import { LayersPanel } from "./LayersPanel";
import { MenuBar, type MenuGroup } from "./MenuBar";
import {
  registerPhotoEditorTools,
  type PhotoEditorController,
  type PhotoExportSummary,
} from "./webmcp";
import { Inspector } from "./Inspector";
import { Stage } from "./Stage";
import { s } from "./strings";

const AiEditDialog = lazy(() => import("./AiEditDialog"));

interface Photo {
  id: number;
  bitmap: ImageBitmap;
  name: string;
  fileSize: number;
  warning: string | null;
}

const RAIL_TOOLS: readonly { id: ToolId; label: string; icon: ReactNode }[] = [
  { id: "select", label: s.toolSelect, icon: <MousePointer2 aria-hidden="true" /> },
  { id: "crop", label: s.toolCrop, icon: <Crop aria-hidden="true" /> },
  { id: "adjust", label: s.toolAdjust, icon: <SlidersHorizontal aria-hidden="true" /> },
  { id: "filters", label: s.toolFilters, icon: <Sparkles aria-hidden="true" /> },
  { id: "text", label: s.toolText, icon: <Type aria-hidden="true" /> },
  { id: "rect", label: s.toolRect, icon: <Square aria-hidden="true" /> },
  { id: "ellipse", label: s.toolEllipse, icon: <Circle aria-hidden="true" /> },
  { id: "arrow", label: s.toolArrow, icon: <ArrowUpRight aria-hidden="true" /> },
  { id: "line", label: s.toolLine, icon: <Minus aria-hidden="true" /> },
  { id: "brush", label: s.toolBrush, icon: <Brush aria-hidden="true" /> },
  { id: "eraser", label: s.toolEraser, icon: <Eraser aria-hidden="true" /> },
  { id: "layers", label: s.toolLayers, icon: <Layers aria-hidden="true" /> },
];

const FORMAT_OPTIONS: readonly { value: ExportFormat; label: string }[] = [
  { value: "png", label: s.formatPng },
  { value: "jpeg", label: s.formatJpeg },
  { value: "webp", label: s.formatWebp },
];

const SHORTCUTS: readonly { keys: string; label: string }[] = [
  { keys: "V", label: s.shortcutToolSelect },
  { keys: "C", label: s.shortcutToolCrop },
  { keys: "T", label: s.shortcutToolText },
  { keys: "U", label: s.shortcutToolRect },
  { keys: "B", label: s.shortcutToolBrush },
  { keys: "E", label: s.shortcutToolEraser },
  { keys: "Ctrl+Z", label: s.shortcutUndo },
  { keys: "Ctrl+Shift+Z", label: s.shortcutRedo },
  { keys: "Ctrl+J", label: s.shortcutDuplicate },
  { keys: "Ctrl+] / Ctrl+[", label: s.shortcutReorder },
  { keys: "Ctrl+0", label: s.shortcutFit },
  { keys: "Ctrl+1", label: s.shortcutActual },
  { keys: "Delete", label: s.shortcutDelete },
  { keys: "Arrows", label: s.shortcutNudge },
  { keys: "Esc", label: s.shortcutDeselect },
  { keys: "Ctrl+V", label: s.shortcutPaste },
];

function arrowDelta(key: string): Point | null {
  switch (key) {
    case "ArrowLeft":
      return { x: -1, y: 0 };
    case "ArrowRight":
      return { x: 1, y: 0 };
    case "ArrowUp":
      return { x: 0, y: -1 };
    case "ArrowDown":
      return { x: 0, y: 1 };
    default:
      return null;
  }
}

export default function PhotoEditor() {
  const runtime = useToolRuntime();
  const accept = runtime?.files?.accept ?? ["image/*"];
  const limits = useInputLimits();
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const opened = useRef(0);

  useCleanupValue(photo, (current) => {
    current?.bitmap.close();
  });
  useUnmount(() => {
    controllerRef.current?.abort();
  });

  function open(file: File | undefined): void {
    if (!file) return;
    const refusal = limits.checkFile(file);
    if (refusal) {
      setError(refusal);
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const bitmap = await decodeBitmap(file, { signal: controller.signal });
        if (controller.signal.aborted) {
          bitmap.close();
          return;
        }
        opened.current += 1;
        setPhoto({
          id: opened.current,
          bitmap,
          name: file.name,
          fileSize: file.size,
          warning: limits.warnFile(file),
        });
      } catch (error_) {
        if (!controller.signal.aborted) {
          setError(error_ instanceof Error ? error_ : new Error(String(error_)));
        }
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
          setLoading(false);
        }
      }
    })();
  }

  useToolFileTarget({
    accept,
    multiple: false,
    disabled: photo === null,
    receive: (files) => {
      const [file] = files;
      if (file) open(file);
    },
  });

  if (photo) {
    return (
      <Editor
        key={photo.id}
        photo={photo}
        accept={accept.join(",")}
        loadError={error}
        onClearLoadError={() => setError(null)}
        onOpenFile={open}
      />
    );
  }

  return (
    <div className="flex h-full min-h-[560px] flex-col items-center lg:flex-1 justify-center gap-4 rounded-lg border border-line bg-surface p-6 shadow-lift">
      {error ? (
        <div className="w-full max-w-xl">
          <ErrorNotice error={error} />
        </div>
      ) : null}
      <div className="w-full max-w-xl">
        <Dropzone
          accept={accept}
          multiple={false}
          onFiles={(files) => {
            const [file] = files;
            if (file) open(file);
          }}
          title={loading ? s.opening : s.dropTitle}
          hint={loading ? undefined : s.dropHint}
          disabled={loading}
        />
      </div>
      {loading ? (
        <p role="status" className="flex items-center gap-2 text-sm text-ink-soft">
          <Spinner />
          {s.opening}
        </p>
      ) : (
        <p className="max-w-md text-center text-xs text-ink-faint">{s.privacyNote}</p>
      )}
    </div>
  );
}

function Editor({
  photo,
  accept,
  loadError,
  onClearLoadError,
  onOpenFile,
}: {
  photo: Photo;
  accept: string;
  loadError: Error | null;
  onClearLoadError: () => void;
  onOpenFile: (file: File | undefined) => void;
}) {
  const source: Size = { width: photo.bitmap.width, height: photo.bitmap.height };
  const [history, setHistory] = useState<History>(() => initialHistory(initialDoc(source)));
  const [tool, setTool] = useState<ToolId>("select");
  const [selected, setSelected] = useState<number | null>(null);
  const [cropAspect, setCropAspect] = useState<CropAspect>("free");
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [room, setRoom] = useState<Size | null>(null);
  const [textDraft, setTextDraft] = useState<TextDraft>(DEFAULT_TEXT_DRAFT);
  const [markDraft, setMarkDraft] = useState<MarkDraft>(DEFAULT_MARK_DRAFT);
  const [brushDraft, setBrushDraft] = useState<BrushDraft>(DEFAULT_BRUSH_DRAFT);
  const [format, setFormat] = useState<ExportFormat>("png");
  const [quality, setQuality] = useState(92);
  const [exportOpen, setExportOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resizeOpen, setResizeOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [resizeWidth, setResizeWidth] = useState(1);
  const [resizeHeight, setResizeHeight] = useState(1);
  const [resizeLock, setResizeLock] = useState(true);
  const [checkerboard, setCheckerboard] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [outputBytes, setOutputBytes] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const [error, setError] = useState<Error | null>(null);

  const dragRef = useRef<{ committed: boolean } | null>(null);
  const estimateTimer = useRef<number | null>(null);
  const estimateTicket = useRef(0);
  const estimateStarted = useRef(false);
  const blobCache = useRef<{ key: string; blob: Blob } | null>(null);
  const docRef = useRef<PhotoDoc | null>(null);
  const formatRef = useRef<ExportFormat>("png");
  const qualityRef = useRef(92);
  const pixelsRef = useRef<Pixels | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useUnmount(() => {
    if (estimateTimer.current !== null) window.clearTimeout(estimateTimer.current);
    estimateTicket.current += 1;
  });

  const doc = history.present;
  const logical = outputSize(doc);
  const cropBounds = orientedSize(source, doc.geometry);
  const cropMode = tool === "crop";
  const displayImage = cropMode ? cropBounds : logical;
  const scale = viewScale(room, displayImage, cropMode ? "fit" : zoom);
  const displayWidth = displayImage.width * scale;
  const displayHeight = displayImage.height * scale;
  const zoomPercent = scale > 0 ? Math.round(scale * 100) : 100;

  const dimSource = s.dimensions(
    formatNumber(source.width, 0),
    formatNumber(source.height, 0),
  );
  const dimOutput = s.dimensions(
    formatNumber(logical.width, 0),
    formatNumber(logical.height, 0),
  );
  const sizeText =
    outputBytes === null ? formatBytes(photo.fileSize) : formatBytes(outputBytes);
  const status = s.statusLine(
    dimSource,
    dimOutput,
    sizeText,
    formatNumber(zoomPercent, 0),
  );
  const shownError = error ?? loadError;

  function scheduleEstimate(
    nextDoc: PhotoDoc,
    nextFormat: ExportFormat,
    nextQuality: number,
  ): void {
    estimateTicket.current += 1;
    const ticket = estimateTicket.current;
    if (estimateTimer.current !== null) window.clearTimeout(estimateTimer.current);
    estimateTimer.current = window.setTimeout(() => {
      estimateTimer.current = null;
      const key = JSON.stringify([photo.id, nextDoc, nextFormat, nextQuality]);
      const cached = blobCache.current;
      if (cached && cached.key === key) {
        if (ticket === estimateTicket.current) setOutputBytes(cached.blob.size);
        return;
      }
      void exportPhoto(photo.bitmap, nextDoc, nextFormat, nextQuality)
        .then((result) => {
          blobCache.current = { key, blob: result.blob };
          if (ticket === estimateTicket.current) setOutputBytes(result.blob.size);
        })
        .catch(() => {
          if (ticket === estimateTicket.current) setOutputBytes(null);
        });
    }, 350);
  }

  function autoPixels(): Pixels {
    const cached = pixelsRef.current;
    if (cached) return cached;
    const pixels = samplePixels(photo.bitmap);
    pixelsRef.current = pixels;
    return pixels;
  }

  function applyToolDoc(nextDoc: PhotoDoc): void {
    const previous = docRef.current;
    docRef.current = nextDoc;
    setHistory((current) =>
      commitDoc(current, nextDoc, describeDocChange(previous ?? nextDoc, nextDoc)),
    );
    setSelected((current) =>
      current !== null && nextDoc.layers.some((layer) => layer.id === current) ? current : null,
    );
    setError(null);
    onClearLoadError();
    scheduleEstimate(nextDoc, formatRef.current, qualityRef.current);
  }

  async function aiImageForTools(
    current: PhotoDoc,
    prompt: string,
    model: string | undefined,
  ): Promise<AiEditImage> {
    const { keyStore, loadSettings } = await import("#/agent/keys");
    const settings = loadSettings();
    if (settings.provider !== "openrouter") {
      throw new ToolError(
        "ai_edit needs OpenRouter selected in the chat settings. Choose OpenRouter and save an OpenRouter key there.",
      );
    }
    const apiKey = await keyStore.load();
    if (!apiKey) {
      throw new ToolError(
        "ai_edit needs a saved OpenRouter key in the chat settings. Add your key in Image → AI edit… or the chat settings and try again.",
      );
    }
    const preview = await exportAiPreview(photo.bitmap, current);
    const imageDataUrl = await blobToDataUrl(preview.blob);
    const { requestImageEdit } = await import("#/agent/image-edit");
    const result = await requestImageEdit({
      apiKey,
      prompt,
      model,
      imageDataUrl,
    });
    const bitmap = await decodeBitmap(dataUrlToBlob(result.imageDataUrl));
    registerLayerImage(result.imageDataUrl, bitmap);
    return {
      dataUrl: result.imageDataUrl,
      width: bitmap.width,
      height: bitmap.height,
    };
  }

  async function runToolOperations(operations: JsonValue): Promise<PhotoStateSummary> {
    const current = docRef.current;
    if (!current) throw new Error("No photo is open.");
    const parsed = parseOperations(operations);
    let next = current;
    for (const operation of parsed) {
      if (operation.command === "ai_edit") {
        const rawPrompt = operation.args["prompt"];
        const prompt = isString(rawPrompt) ? rawPrompt.trim() : "";
        if (prompt.length === 0) throw new ToolError('"prompt" must not be empty.');
        const rawModel = operation.args["model"];
        const model = isString(rawModel) && rawModel.trim().length > 0 ? rawModel.trim() : undefined;
        const image = await aiImageForTools(next, prompt, model);
        next = applyCommand(next, "ai_edit", operation.args, { aiEditImage: image });
      } else {
        const context: CommandContext =
          operation.command === "auto_enhance" ? { pixels: autoPixels() } : {};
        next = applyCommand(next, operation.command, operation.args, context);
      }
    }
    applyToolDoc(next);
    return getState(next);
  }

  async function exportForTools(
    formatChoice: ExportFormat,
    qualityChoice: number,
  ): Promise<PhotoExportSummary> {
    const current = docRef.current;
    if (!current) throw new Error("No photo is open.");
    const result = await exportPhoto(photo.bitmap, current, formatChoice, qualityChoice);
    const name = exportName(photo.name, formatChoice);
    downloadBlob(result.blob, name);
    return {
      name,
      type: result.blob.type,
      size: result.blob.size,
      width: result.width,
      height: result.height,
      format: formatChoice,
    };
  }

  const toolsController: PhotoEditorController = {
    getState: () => {
      const current = docRef.current;
      if (!current) throw new Error("No photo is open.");
      return getState(current);
    },
    runOperations: (operations) => runToolOperations(operations),
    exportPhoto: (formatChoice, qualityChoice) => exportForTools(formatChoice, qualityChoice),
  };

  const [attachRoot] = useState(() => {
    let detach: (() => void) | null = null;
    return (node: HTMLDivElement | null) => {
      if (!node) {
        detach?.();
        detach = null;
        docRef.current = null;
        return;
      }
      docRef.current = doc;
      detach = registerPhotoEditorTools(toolsController);
      if (estimateStarted.current) return;
      estimateStarted.current = true;
      scheduleEstimate(initialDoc(source), "png", 92);
    };
  });

  function commit(nextDoc: PhotoDoc, announce?: string, label?: string): void {
    const previous = docRef.current;
    docRef.current = nextDoc;
    const resolved = label ?? describeDocChange(previous ?? nextDoc, nextDoc);
    setHistory((current) => commitDoc(current, nextDoc, resolved));
    setSelected((current) =>
      current !== null && nextDoc.layers.some((layer) => layer.id === current) ? current : null,
    );
    if (announce) setSaid(announce);
    setError(null);
    if (loadError) onClearLoadError();
    scheduleEstimate(nextDoc, format, quality);
  }

  function beginEdit(): void {
    dragRef.current = { committed: false };
  }

  function liveDoc(nextDoc: PhotoDoc): void {
    const previous = docRef.current;
    docRef.current = nextDoc;
    const resolved = describeDocChange(previous ?? nextDoc, nextDoc);
    const drag = dragRef.current;
    if (drag) {
      if (!drag.committed) {
        drag.committed = true;
        setHistory((current) => commitDoc(current, nextDoc, resolved));
      } else {
        setHistory((current) => amendDoc(current, nextDoc, resolved));
      }
    } else {
      setHistory((current) => commitDoc(current, nextDoc, resolved));
    }
    setError(null);
    if (loadError) onClearLoadError();
  }

  function endEdit(finalDoc: PhotoDoc): void {
    dragRef.current = null;
    scheduleEstimate(finalDoc, format, quality);
  }

  function undo(): void {
    if (!canUndo(history)) return;
    const next = undoDoc(history);
    docRef.current = next.present;
    setHistory(next);
    setSaid(s.undone);
    if (selected !== null && !next.present.layers.some((layer) => layer.id === selected)) {
      setSelected(null);
    }
    scheduleEstimate(next.present, format, quality);
  }

  function redo(): void {
    if (!canRedo(history)) return;
    const next = redoDoc(history);
    docRef.current = next.present;
    setHistory(next);
    setSaid(s.redone);
    if (selected !== null && !next.present.layers.some((layer) => layer.id === selected)) {
      setSelected(null);
    }
    scheduleEstimate(next.present, format, quality);
  }

  function deleteLayer(id: number): void {
    if (!doc.layers.some((layer) => layer.id === id)) return;
    commit(applyCommand(doc, "delete_layer", { id }), s.layerDeleted, s.historyDeleteLayer);
    if (selected === id) setSelected(null);
  }

  function duplicateSelected(): void {
    if (selected === null) return;
    if (!doc.layers.some((layer) => layer.id === selected)) return;
    const newId = nextLayerId(doc.layers);
    commit(
      applyCommand(doc, "duplicate_layer", { id: selected }),
      s.layerDuplicated,
      s.historyDuplicateLayer,
    );
    setSelected(newId);
  }

  function reorderSelected(direction: "up" | "down" | "front" | "back"): void {
    if (selected === null) return;
    if (!doc.layers.some((layer) => layer.id === selected)) return;
    const label =
      direction === "up"
        ? s.layerBringForward
        : direction === "down"
          ? s.layerSendBackward
          : direction === "front"
            ? s.layerBringFront
            : s.layerSendBack;
    commit(
      applyCommand(doc, "reorder_layer", { id: selected, direction }),
      s.layerMoved,
      label,
    );
  }

  function toggleLayerAction(id: number): void {
    const layer = doc.layers.find((item) => item.id === id);
    if (!layer) return;
    commit(
      { ...doc, layers: toggleLayerVisible(doc.layers, id) },
      undefined,
      layer.visible ? s.historyHideLayer : s.historyShowLayer,
    );
  }

  function reorderLayerAction(id: number, direction: -1 | 1): void {
    if (!doc.layers.some((layer) => layer.id === id)) return;
    commit(
      { ...doc, layers: reorderLayer(doc.layers, id, direction) },
      s.layerMoved,
      s.historyReorderLayer,
    );
  }

  function setLayerOpacityAction(id: number, opacity: number): void {
    commit(
      applyCommand(doc, "set_layer_opacity", { id, opacity }),
      undefined,
      s.historyOpacity(Math.round(opacity)),
    );
  }

  function setLayerBlendAction(id: number, mode: BlendMode): void {
    commit(
      applyCommand(doc, "set_blend_mode", { id, mode }),
      undefined,
      s.historyBlend(BLEND_LABELS[mode]),
    );
  }

  function jumpHistory(index: number): void {
    const next = jumpToHistory(history, index);
    if (next === history) return;
    docRef.current = next.present;
    setHistory(next);
    setSaid(s.jumpedHistory(next.presentLabel));
    if (selected !== null && !next.present.layers.some((layer) => layer.id === selected)) {
      setSelected(null);
    }
    scheduleEstimate(next.present, format, quality);
  }

  function nudgeSelected(dx: number, dy: number): void {
    if (selected === null) return;
    const layer = doc.layers.find((item) => item.id === selected);
    if (!layer) return;
    commit({ ...doc, layers: replaceLayer(doc.layers, moveLayer(layer, dx, dy)) });
  }

  useWindowEvent("keydown", (event) => {
    const target = event.target;
    const element = target instanceof HTMLElement ? target : null;
    const inControl =
      element !== null &&
      element.closest("input, textarea, select, [contenteditable='true']") !== null;
    const textEntry =
      element instanceof HTMLInputElement
        ? element.type === "text" ||
          element.type === "number" ||
          element.type === "search" ||
          element.type === "url" ||
          element.type === "email" ||
          element.type === "password"
        : element !== null && element.closest("textarea, [contenteditable='true']") !== null;
    const inMenu =
      element !== null && element.closest('[role="menubar"], [role="menu"]') !== null;
    const modifier = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (event.key === "Escape") {
      if (aiOpen) {
        if (document.querySelector("dialog[open]") !== null) return;
        setAiOpen(false);
        return;
      }
      if (exportOpen || helpOpen || resizeOpen) {
        setExportOpen(false);
        setHelpOpen(false);
        setResizeOpen(false);
        return;
      }
      if (!inControl && !inMenu && selected !== null) {
        setSelected(null);
        setSaid(s.deselect);
      }
      return;
    }
    if (inMenu) return;
    if (modifier && key === "z") {
      if (textEntry) return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (inControl) return;
    if (exportOpen || helpOpen || resizeOpen || aiOpen) return;
    if (modifier && key === "j") {
      event.preventDefault();
      duplicateSelected();
      return;
    }
    if (modifier && (event.key === "]" || event.code === "BracketRight")) {
      event.preventDefault();
      reorderSelected("up");
      return;
    }
    if (modifier && (event.key === "[" || event.code === "BracketLeft")) {
      event.preventDefault();
      reorderSelected("down");
      return;
    }
    if (modifier && (event.key === "0" || event.code === "Digit0")) {
      event.preventDefault();
      setZoom("fit");
      return;
    }
    if (modifier && (event.key === "1" || event.code === "Digit1")) {
      event.preventDefault();
      setZoom(100);
      return;
    }
    if (modifier || event.altKey || event.shiftKey) return;
    if (key === "v") {
      chooseTool("select");
      return;
    }
    if (key === "c") {
      chooseTool("crop");
      return;
    }
    if (key === "t") {
      chooseTool("text");
      return;
    }
    if (key === "u") {
      chooseTool("rect");
      return;
    }
    if (key === "b") {
      chooseTool("brush");
      return;
    }
    if (key === "e") {
      chooseTool("eraser");
      return;
    }
    if ((event.key === "Delete" || event.key === "Backspace") && selected !== null) {
      event.preventDefault();
      deleteLayer(selected);
      return;
    }
    const arrow = arrowDelta(event.key);
    if (arrow && selected !== null) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      nudgeSelected(arrow.x * step, arrow.y * step);
    }
  });

  function chooseTool(next: ToolId): void {
    setTool(next);
    setExportOpen(false);
    setHelpOpen(false);
    setResizeOpen(false);
    setAiOpen(false);
  }

  function chooseAdjustment(key: AdjustmentKey): void {
    setTool("adjust");
    setExportOpen(false);
    setHelpOpen(false);
    setResizeOpen(false);
    setAiOpen(false);
    requestAnimationFrame(() => {
      const row = document.querySelector(`[data-adjustment="${key}"]`);
      const input = row?.querySelector("input[type='range']");
      if (input instanceof HTMLInputElement) {
        input.focus();
        row?.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function chooseCropAspect(aspect: CropAspect): void {
    setCropAspect(aspect);
    if (aspect === "free") return;
    commit(applyCommand(doc, "crop", { aspect }), s.cropChanged, s.historyCrop);
  }

  function resetCropAction(): void {
    setCropAspect("free");
    commit(resetCrop(doc, source), s.cropChanged, s.resetCrop);
  }

  function resetAdjustAction(): void {
    commit({ ...doc, adjust: { ...DEFAULT_ADJUSTMENTS } }, undefined, s.resetAdjust);
  }

  function resetFilterAction(): void {
    commit(
      applyCommand(doc, "apply_filter", { preset: "none" }),
      undefined,
      s.resetFilter,
    );
  }

  function autoEnhanceAction(): void {
    setTool("adjust");
    commit(
      applyCommand(doc, "auto_enhance", {}, { pixels: autoPixels() }),
      s.autoEnhanced,
      s.adjustAuto,
    );
  }

  function rotateAction(degrees: 90 | -90 | 180): void {
    const label =
      degrees === 90
        ? s.imageRotateRight
        : degrees === -90
          ? s.imageRotateLeft
          : s.imageRotate180;
    commit(applyCommand(doc, "rotate", { degrees }), s.rotated, label);
  }

  function flipAction(axis: "horizontal" | "vertical"): void {
    commit(
      applyCommand(doc, "flip", { axis }),
      s.flipped,
      axis === "horizontal" ? s.imageFlipH : s.imageFlipV,
    );
  }

  function filterAction(preset: FilterId): void {
    commit(
      applyCommand(doc, "apply_filter", { preset }),
      undefined,
      s.historyFilter(FILTER_LABELS[preset]),
    );
  }

  function openAiEdit(): void {
    setAiOpen(true);
    setExportOpen(false);
    setHelpOpen(false);
    setResizeOpen(false);
  }

  function applyAiEditResult(result: AiEditOutcome): void {
    const current = docRef.current ?? doc;
    const next = applyCommand(
      current,
      "ai_edit",
      { prompt: result.prompt, model: result.model },
      {
        aiEditImage: {
          dataUrl: result.dataUrl,
          width: result.width,
          height: result.height,
        },
      },
    );
    setAiOpen(false);
    commit(next, s.aiAdded, s.historyAiEdit);
    const added = next.layers.at(-1);
    if (added) setSelected(added.id);
  }

  function revertAction(): void {
    setCropAspect("free");
    setSelected(null);
    commit(applyCommand(doc, "reset", {}), s.reverted, s.fileRevert);
  }

  function newPaintLayer(): void {
    const id = nextLayerId(doc.layers);
    const layer: PaintLayer = {
      id,
      kind: "paint",
      visible: true,
      opacity: DEFAULT_LAYER_OPACITY,
      blendMode: DEFAULT_BLEND_MODE,
      strokes: [],
    };
    commit({ ...doc, layers: [...doc.layers, layer] }, s.paintLayerAdded, s.historyAddPaint);
    setSelected(id);
    setTool("brush");
  }

  function clearPaintLayer(id: number): void {
    commit(
      { ...doc, layers: clearPaint(doc.layers, id) },
      s.paintCleared,
      s.historyEditPaint,
    );
  }

  function addTextLayer(): void {
    const id = nextLayerId(doc.layers);
    const text = textDraft.text.trim() === "" ? s.textPlaceholder : textDraft.text;
    const width = textWidth(text, textDraft.size, textDraft.weight);
    const height = textHeight(textDraft.size);
    const x =
      clamp((logical.width - width) / 2, 0, Math.max(0, logical.width - width)) /
      Math.max(1, logical.width);
    const y =
      clamp((logical.height - height) / 2, 0, Math.max(0, logical.height - height)) /
      Math.max(1, logical.height);
    commit(
      applyCommand(doc, "add_text", {
        text,
        x,
        y,
        size: textDraft.size,
        color: textDraft.color,
        weight: textDraft.weight,
      }),
      s.textAdded,
      s.historyAddText,
    );
    setSelected(id);
  }

  function addMarkAction(kind: "rect" | "ellipse"): void {
    const id = nextLayerId(doc.layers);
    commit(
      applyCommand(doc, "draw_shape", {
        kind,
        x: 0.25,
        y: 0.25,
        width: 0.5,
        height: 0.5,
        stroke: markDraft.stroke,
        fill: markDraft.fillEnabled ? markDraft.fill : "none",
        strokeWidth: markDraft.strokeWidth,
      }),
      s.markAdded,
      s.historyAddMark,
    );
    setSelected(id);
  }

  function clearLayers(): void {
    commit({ ...doc, layers: [] }, s.layersCleared, s.clearLayers);
    setSelected(null);
  }

  function zoomBy(direction: 1 | -1): void {
    const currentPercent = zoom === "fit" ? Math.round(scale * 100) : zoom;
    setZoom(stepZoom(currentPercent, direction));
  }

  function openResize(): void {
    setResizeWidth(logical.width);
    setResizeHeight(logical.height);
    setResizeLock(true);
    setResizeOpen(true);
    setExportOpen(false);
    setHelpOpen(false);
  }

  function changeResizeWidth(value: number): void {
    const width = clamp(Math.round(value), 1, MAX_RESIZE_SIDE);
    setResizeWidth(width);
    if (resizeLock) {
      const aspect = logical.width / Math.max(1, logical.height);
      setResizeHeight(clamp(Math.round(width / aspect), 1, MAX_RESIZE_SIDE));
    }
  }

  function changeResizeHeight(value: number): void {
    const height = clamp(Math.round(value), 1, MAX_RESIZE_SIDE);
    setResizeHeight(height);
    if (resizeLock) {
      const aspect = logical.width / Math.max(1, logical.height);
      setResizeWidth(clamp(Math.round(height * aspect), 1, MAX_RESIZE_SIDE));
    }
  }

  function changeResizeLock(checked: boolean): void {
    setResizeLock(checked);
    if (checked) {
      const aspect = logical.width / Math.max(1, logical.height);
      setResizeHeight(clamp(Math.round(resizeWidth / aspect), 1, MAX_RESIZE_SIDE));
    }
  }

  function applyResizeAction(): void {
    const width = clamp(Math.round(resizeWidth), 1, MAX_RESIZE_SIDE);
    const height = clamp(Math.round(resizeHeight), 1, MAX_RESIZE_SIDE);
    setResizeOpen(false);
    commit(
      applyCommand(doc, "resize", { width, height }),
      s.resized(width, height),
      s.historyResize(width, height),
    );
  }

  function chooseFormat(next: ExportFormat): void {
    formatRef.current = next;
    setFormat(next);
    scheduleEstimate(doc, next, quality);
  }

  function chooseQuality(next: number): void {
    qualityRef.current = next;
    setQuality(next);
    scheduleEstimate(doc, format, next);
  }

  async function downloadAs(formatChoice: ExportFormat, qualityChoice: number): Promise<void> {
    if (exporting) return;
    setExporting(true);
    setError(null);
    try {
      const key = JSON.stringify([photo.id, doc, formatChoice, qualityChoice]);
      let blob: Blob;
      const cached = blobCache.current;
      if (cached && cached.key === key) {
        blob = cached.blob;
      } else {
        const result = await exportPhoto(photo.bitmap, doc, formatChoice, qualityChoice);
        blob = result.blob;
        blobCache.current = { key, blob };
      }
      const name = exportName(photo.name, formatChoice);
      downloadBlob(blob, name);
      setSaid(s.exported(name));
    } catch (error_) {
      setError(error_ instanceof Error ? error_ : new Error(s.exportFailed));
    } finally {
      setExporting(false);
    }
  }

  async function downloadFile(): Promise<void> {
    await downloadAs(format, quality);
  }

  const selectedLayer =
    selected !== null ? (doc.layers.find((layer) => layer.id === selected) ?? null) : null;
  const selectedIndex = selectedLayer
    ? doc.layers.findIndex((layer) => layer.id === selectedLayer.id)
    : -1;
  const menus: MenuGroup[] = [
    {
      label: s.menuFile,
      actions: [
        {
          label: s.fileOpenAnother,
          onSelect: () => fileInputRef.current?.click(),
        },
        {
          label: s.fileExportPng,
          onSelect: () => void downloadAs("png", quality),
          disabled: exporting,
        },
        {
          label: s.fileExportJpeg,
          onSelect: () => void downloadAs("jpeg", quality),
          disabled: exporting,
        },
        {
          label: s.fileExportWebp,
          onSelect: () => void downloadAs("webp", quality),
          disabled: exporting,
        },
        {
          label: s.fileExportDialog,
          onSelect: () => {
            setExportOpen(true);
            setHelpOpen(false);
            setResizeOpen(false);
          },
        },
        {
          label: s.fileRevert,
          onSelect: revertAction,
        },
      ],
    },
    {
      label: s.menuEdit,
      actions: [
        {
          label: s.editUndo,
          shortcut: "Ctrl+Z",
          onSelect: undo,
          disabled: !canUndo(history),
        },
        {
          label: s.editRedo,
          shortcut: "Ctrl+Shift+Z",
          onSelect: redo,
          disabled: !canRedo(history),
        },
        {
          label: s.editDuplicateLayer,
          shortcut: "Ctrl+J",
          onSelect: duplicateSelected,
          disabled: selected === null,
        },
        {
          label: s.editDeleteLayer,
          shortcut: "Delete",
          onSelect: () => {
            if (selected !== null) deleteLayer(selected);
          },
          disabled: selected === null,
        },
      ],
    },
    {
      label: s.menuImage,
      actions: [
        { label: s.imageRotateLeft, onSelect: () => rotateAction(-90) },
        { label: s.imageRotateRight, onSelect: () => rotateAction(90) },
        { label: s.imageRotate180, onSelect: () => rotateAction(180) },
        { label: s.imageFlipH, onSelect: () => flipAction("horizontal") },
        { label: s.imageFlipV, onSelect: () => flipAction("vertical") },
        { label: s.imageCrop, onSelect: () => chooseTool("crop") },
        { label: s.imageResize, onSelect: openResize },
        { label: s.imageAiEdit, onSelect: openAiEdit },
      ],
    },
    {
      label: s.menuLayer,
      actions: [
        { label: s.layerNewText, onSelect: addTextLayer },
        { label: s.layerNewRect, onSelect: () => addMarkAction("rect") },
        { label: s.layerNewEllipse, onSelect: () => addMarkAction("ellipse") },
        {
          label: s.layerDuplicate,
          shortcut: "Ctrl+J",
          onSelect: duplicateSelected,
          disabled: selected === null,
        },
        {
          label: s.layerDelete,
          shortcut: "Delete",
          onSelect: () => {
            if (selected !== null) deleteLayer(selected);
          },
          disabled: selected === null,
        },
        {
          label: s.layerBringForward,
          shortcut: "Ctrl+]",
          onSelect: () => reorderSelected("up"),
          disabled: selected === null || selectedIndex === doc.layers.length - 1,
        },
        {
          label: s.layerSendBackward,
          shortcut: "Ctrl+[",
          onSelect: () => reorderSelected("down"),
          disabled: selected === null || selectedIndex <= 0,
        },
        {
          label: s.layerBringFront,
          onSelect: () => reorderSelected("front"),
          disabled: selected === null || selectedIndex === doc.layers.length - 1,
        },
        {
          label: s.layerSendBack,
          onSelect: () => reorderSelected("back"),
          disabled: selected === null || selectedIndex <= 0,
        },
        {
          label:
            selectedLayer === null
              ? s.layerToggle
              : selectedLayer.visible
                ? s.layerHide
                : s.layerShow,
          onSelect: () => {
            if (selected !== null) toggleLayerAction(selected);
          },
          disabled: selectedLayer === null,
        },
      ],
    },
    {
      label: s.menuAdjust,
      actions: [
        ...ADJUSTMENT_KEYS.map((key) => ({
          label: ADJUSTMENT_LABELS[key],
          onSelect: () => chooseAdjustment(key),
        })),
        { label: s.adjustAuto, onSelect: autoEnhanceAction },
        { label: s.adjustReset, onSelect: resetAdjustAction },
      ],
    },
    {
      label: s.menuFilter,
      actions: FILTER_IDS.map((preset) => ({
        label: FILTER_LABELS[preset],
        checked: doc.filter === preset,
        onSelect: () => filterAction(preset),
      })),
    },
    {
      label: s.menuView,
      actions: [
        { label: s.viewZoomIn, onSelect: () => zoomBy(1) },
        { label: s.viewZoomOut, onSelect: () => zoomBy(-1) },
        {
          label: s.viewFit,
          shortcut: "Ctrl+0",
          checked: zoom === "fit",
          onSelect: () => setZoom("fit"),
        },
        {
          label: s.viewActual,
          shortcut: "Ctrl+1",
          checked: zoom === 100,
          onSelect: () => setZoom(100),
        },
        {
          label: s.viewChecker,
          checked: checkerboard,
          onSelect: () => setCheckerboard((value) => !value),
        },
      ],
    },
    {
      label: s.menuHelp,
      actions: [
        {
          label: s.helpShortcutsMenu,
          onSelect: () => {
            setHelpOpen(true);
            setExportOpen(false);
            setResizeOpen(false);
          },
        },
      ],
    },
  ];

  return (
    <div
      ref={attachRoot}
      className="relative flex h-full min-h-[560px] flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-lift lg:h-[calc(100dvh-var(--topbar-h)-7.75rem)] lg:flex-none"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        aria-label={s.fileOpenAnother}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          onOpenFile(file);
        }}
      />
      <header className="flex items-center gap-2 border-b border-line px-2 py-1">
        <div className="min-w-0 flex-1 overflow-x-auto">
          <MenuBar label={s.menuBarLabel} menus={menus} />
        </div>
        <span className="hidden min-w-0 max-w-[16rem] truncate text-sm font-medium text-ink md:inline">
          {photo.name}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <IconButton
            label={s.undo}
            icon={<Undo2 aria-hidden="true" />}
            aria-keyshortcuts="Control+Z Meta+Z"
            disabled={!canUndo(history)}
            onClick={undo}
            className="max-sm:hidden"
          />
          <IconButton
            label={s.redo}
            icon={<Redo2 aria-hidden="true" />}
            aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z"
            disabled={!canRedo(history)}
            onClick={redo}
            className="max-sm:hidden"
          />
          <IconButton
            label={s.imageAiEdit}
            icon={<Sparkles aria-hidden="true" />}
            aria-haspopup="dialog"
            aria-expanded={aiOpen}
            onClick={openAiEdit}
          />
          <Button
            variant="primary"
            size="sm"
            icon={<Download aria-hidden="true" />}
            aria-expanded={exportOpen}
            onClick={() => {
              setExportOpen((open) => !open);
              setHelpOpen(false);
              setResizeOpen(false);
              setAiOpen(false);
            }}
          >
            {s.export}
          </Button>
        </div>
      </header>

      {photo.warning ? (
        <div className="px-3 pt-3">
          <Notice tone="warn" role="status" title={s.warningTitle}>
            {photo.warning}
          </Notice>
        </div>
      ) : null}
      {error || loadError ? (
        <div className="px-3 pt-3">
          <ErrorNotice error={shownError} />
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <nav
          aria-label={s.toolsLabel}
          className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-line p-1.5 md:flex-col md:overflow-visible md:border-r md:border-b-0 md:py-2"
        >
          {RAIL_TOOLS.map((item) => {
            const active = tool === item.id;
            return (
              <IconButton
                key={item.id}
                label={item.label}
                icon={item.icon}
                aria-pressed={active}
                onClick={() => chooseTool(item.id)}
                className={cx(
                  "border border-transparent",
                  active && "border-accent-line! bg-accent-soft! text-accent-text!",
                )}
              />
            );
          })}
        </nav>

        <div className="flex min-h-[18rem] min-w-0 flex-1 flex-col md:min-h-0">
          <Stage
            photo={photo}
            doc={doc}
            tool={tool}
            selected={selected}
            cropAspect={cropAspect}
            cropMode={cropMode}
            checkerboard={checkerboard}
            display={{ width: displayWidth, height: displayHeight }}
            scale={scale}
            zoom={zoom}
            textDraft={textDraft}
            markDraft={markDraft}
            brushDraft={brushDraft}
            onZoom={setZoom}
            onRoom={setRoom}
            onSelect={setSelected}
            onBeginEdit={beginEdit}
            onLiveDoc={liveDoc}
            onEndEdit={endEdit}
            onAnnounce={setSaid}
          />
          <footer className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line px-3 py-1.5 font-mono text-2xs text-ink-faint tabular">
            <span>{status}</span>
          </footer>
        </div>

        <aside className="flex max-h-[50vh] shrink-0 flex-col overflow-y-auto border-t border-line md:max-h-none md:overflow-hidden md:w-[21rem] md:border-t-0 md:border-l">
          <Inspector
            tool={tool}
            doc={doc}
            source={source}
            selected={selected}
            cropAspect={cropAspect}
            textDraft={textDraft}
            markDraft={markDraft}
            brushDraft={brushDraft}
            onCropAspect={chooseCropAspect}
            onEditDoc={commit}
            onSelect={setSelected}
            onDeleteLayer={deleteLayer}
            onClearPaint={clearPaintLayer}
            onNewPaint={newPaintLayer}
            onAddText={addTextLayer}
            onAutoEnhance={autoEnhanceAction}
            onTextDraft={setTextDraft}
            onMarkDraft={setMarkDraft}
            onBrushDraft={setBrushDraft}
            onResetAdjust={resetAdjustAction}
            onResetCrop={resetCropAction}
            onResetFilter={resetFilterAction}
            onClearLayers={clearLayers}
          />
          <LayersPanel
            layers={doc.layers}
            selected={selected}
            onSelect={setSelected}
            onToggleVisible={toggleLayerAction}
            onReorder={reorderLayerAction}
            onDelete={deleteLayer}
            onSetOpacity={setLayerOpacityAction}
            onSetBlend={setLayerBlendAction}
          />
          <HistoryPanel history={history} onJump={jumpHistory} />
        </aside>
      </div>

      {exportOpen ? (
        <div
          role="dialog"
          aria-label={s.exportTitle}
          className="absolute top-12 right-2 z-30 flex w-72 max-w-[calc(100%-1rem)] flex-col gap-4 rounded-lg border border-line bg-surface p-4 shadow-lift"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">{s.exportTitle}</h2>
            <IconButton
              label={s.close}
              icon={<X aria-hidden="true" />}
              onClick={() => setExportOpen(false)}
            />
          </div>
          <Segmented
            label={s.exportFormat}
            value={format}
            options={FORMAT_OPTIONS}
            onChange={chooseFormat}
          />
          {format === "png" ? (
            <p className="text-xs text-ink-faint">{s.pngLossless}</p>
          ) : (
            <Slider
              label={s.quality}
              value={quality}
              min={1}
              max={100}
              step={1}
              hint={s.qualityHelp}
              onChange={chooseQuality}
            />
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[13px] font-medium text-ink">{s.fileName}</span>
            <span className="truncate font-mono text-xs text-ink-soft">
              {exportName(photo.name, format)}
            </span>
          </div>
          <Button
            variant="primary"
            icon={<Download aria-hidden="true" />}
            disabled={exporting}
            onClick={() => void downloadFile()}
          >
            {exporting ? s.exporting : s.download}
          </Button>
        </div>
      ) : null}

      {resizeOpen ? (
        <div
          role="dialog"
          aria-label={s.resizeTitle}
          className="absolute top-12 right-2 z-30 flex w-72 max-w-[calc(100%-1rem)] flex-col gap-4 rounded-lg border border-line bg-surface p-4 shadow-lift"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">{s.resizeTitle}</h2>
            <IconButton
              label={s.close}
              icon={<X aria-hidden="true" />}
              onClick={() => setResizeOpen(false)}
            />
          </div>
          <p className="text-xs text-ink-faint">{s.resizeHelp}</p>
          <div className="grid grid-cols-2 gap-3">
            <NumberInput
              label={s.resizeWidth}
              value={resizeWidth}
              min={1}
              max={MAX_RESIZE_SIDE}
              step={1}
              unit={s.px}
              onChange={changeResizeWidth}
            />
            <NumberInput
              label={s.resizeHeight}
              value={resizeHeight}
              min={1}
              max={MAX_RESIZE_SIDE}
              step={1}
              unit={s.px}
              onChange={changeResizeHeight}
            />
          </div>
          <Toggle label={s.resizeAspectLock} checked={resizeLock} onChange={changeResizeLock} />
          <Button variant="primary" onClick={applyResizeAction}>
            {s.resizeApply}
          </Button>
        </div>
      ) : null}

      {aiOpen ? (
        <Suspense fallback={null}>
          <AiEditDialog
            photo={photo}
            doc={doc}
            selectedImageLayer={selectedLayer?.kind === "image" ? selectedLayer : null}
            onApply={applyAiEditResult}
            onClose={() => setAiOpen(false)}
          />
        </Suspense>
      ) : null}

      {helpOpen ? (
        <div
          role="dialog"
          aria-label={s.helpTitle}
          className="absolute top-12 right-2 z-30 flex max-h-[calc(100%-4rem)] w-80 max-w-[calc(100%-1rem)] flex-col gap-3 overflow-y-auto rounded-lg border border-line bg-surface p-4 shadow-lift"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">{s.helpTitle}</h2>
            <IconButton
              label={s.close}
              icon={<X aria-hidden="true" />}
              onClick={() => setHelpOpen(false)}
            />
          </div>
          <dl className="flex flex-col gap-2">
            {SHORTCUTS.map((item) => (
              <div key={item.keys} className="flex items-center justify-between gap-3">
                <dt className="text-[13px] text-ink-soft">{item.label}</dt>
                <dd className="shrink-0 rounded-sm border border-field bg-sunken px-1.5 py-0.5 font-mono text-2xs text-ink">
                  {item.keys}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}

      <p role="status" className="sr-only">
        {said}
      </p>
    </div>
  );
}
