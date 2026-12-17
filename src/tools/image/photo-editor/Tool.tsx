import {
  ArrowUpRight,
  Brush,
  Circle,
  CircleHelp,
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
import { useRef, useState, type ReactNode } from "react";
import { decodeBitmap } from "#/engines/image-canvas";
import { cx } from "#/lib/cx";
import { downloadBlob } from "#/lib/download";
import { formatBytes, clamp, formatNumber } from "#/lib/format";
import type { JsonValue } from "#/lib/json-value";
import {
  Button,
  Dropzone,
  ErrorNotice,
  IconButton,
  Notice,
  Segmented,
  Slider,
  Spinner,
  useCleanupValue,
  useInputLimits,
  useToolFileTarget,
  useToolRuntime,
  useUnmount,
  useWindowEvent,
} from "#/ui";
import {
  DEFAULT_ADJUSTMENTS,
  amendDoc,
  canRedo,
  canUndo,
  clearPaint,
  commitDoc,
  exportName,
  initialDoc,
  initialHistory,
  moveLayer,
  nextLayerId,
  orientedSize,
  outputSize,
  redoDoc,
  reorderLayer,
  replaceLayer,
  resetCrop,
  textHeight,
  textWidth,
  toggleLayerVisible,
  undoDoc,
  viewScale,
  type CropAspect,
  type ExportFormat,
  type History,
  type PaintLayer,
  type PhotoDoc,
  type Point,
  type Size,
  type ToolId,
} from "./logic";
import {
  applyCommand,
  applyOperations,
  getState,
  parseOperations,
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
import { exportPhoto } from "./draw";
import {
  registerPhotoEditorTools,
  type PhotoEditorController,
  type PhotoExportSummary,
} from "./webmcp";
import { Inspector } from "./Inspector";
import { Stage } from "./Stage";
import { s } from "./strings";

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
  { keys: "Ctrl+Z", label: s.shortcutUndo },
  { keys: "Ctrl+Shift+Z", label: s.shortcutRedo },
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
        loadError={error}
        onClearLoadError={() => setError(null)}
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
  loadError,
  onClearLoadError,
}: {
  photo: Photo;
  loadError: Error | null;
  onClearLoadError: () => void;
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

  function applyToolDoc(nextDoc: PhotoDoc): void {
    docRef.current = nextDoc;
    setHistory((current) => commitDoc(current, nextDoc));
    setSelected((current) =>
      current !== null && nextDoc.layers.some((layer) => layer.id === current) ? current : null,
    );
    setError(null);
    onClearLoadError();
    scheduleEstimate(nextDoc, formatRef.current, qualityRef.current);
  }

  function runToolOperations(operations: JsonValue): PhotoStateSummary {
    const current = docRef.current;
    if (!current) throw new Error("No photo is open.");
    const parsed = parseOperations(operations);
    const next = applyOperations(current, parsed);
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

  function commit(nextDoc: PhotoDoc, announce?: string): void {
    docRef.current = nextDoc;
    setHistory((current) => commitDoc(current, nextDoc));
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
    docRef.current = nextDoc;
    const drag = dragRef.current;
    if (drag) {
      if (!drag.committed) {
        drag.committed = true;
        setHistory((current) => commitDoc(current, nextDoc));
      } else {
        setHistory((current) => amendDoc(current, nextDoc));
      }
    } else {
      setHistory((current) => commitDoc(current, nextDoc));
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
    commit(applyCommand(doc, "delete_layer", { id }), s.layerDeleted);
    if (selected === id) setSelected(null);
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
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === "z") {
      if (textEntry) return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (event.key === "Escape") {
      if (exportOpen || helpOpen) {
        setExportOpen(false);
        setHelpOpen(false);
        return;
      }
      if (!inControl && selected !== null) {
        setSelected(null);
        setSaid(s.deselect);
      }
      return;
    }
    if (inControl) return;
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
  }

  function chooseCropAspect(aspect: CropAspect): void {
    setCropAspect(aspect);
    if (aspect === "free") return;
    commit(applyCommand(doc, "crop", { aspect }), s.cropChanged);
  }

  function resetCropAction(): void {
    setCropAspect("free");
    commit(resetCrop(doc, source), s.cropChanged);
  }

  function resetAdjustAction(): void {
    commit({ ...doc, adjust: { ...DEFAULT_ADJUSTMENTS } });
  }

  function resetFilterAction(): void {
    commit(applyCommand(doc, "apply_filter", { preset: "none" }));
  }

  function newPaintLayer(): void {
    const id = nextLayerId(doc.layers);
    const layer: PaintLayer = { id, kind: "paint", visible: true, strokes: [] };
    commit({ ...doc, layers: [...doc.layers, layer] }, s.paintLayerAdded);
    setSelected(id);
    setTool("brush");
  }

  function clearPaintLayer(id: number): void {
    commit({ ...doc, layers: clearPaint(doc.layers, id) }, s.paintCleared);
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
    );
    setSelected(id);
  }

  function clearLayers(): void {
    commit({ ...doc, layers: [] }, s.layersCleared);
    setSelected(null);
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

  async function downloadFile(): Promise<void> {
    if (exporting) return;
    setExporting(true);
    setError(null);
    try {
      const key = JSON.stringify([photo.id, doc, format, quality]);
      let blob: Blob;
      const cached = blobCache.current;
      if (cached && cached.key === key) {
        blob = cached.blob;
      } else {
        const result = await exportPhoto(photo.bitmap, doc, format, quality);
        blob = result.blob;
        blobCache.current = { key, blob };
      }
      const name = exportName(photo.name, format);
      downloadBlob(blob, name);
      setSaid(s.exported(name));
    } catch (error_) {
      setError(error_ instanceof Error ? error_ : new Error(s.exportFailed));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div
      ref={attachRoot}
      className="relative flex h-full min-h-[560px] flex-col overflow-hidden lg:h-[calc(100dvh-var(--topbar-h)-7.75rem)] lg:flex-none rounded-lg border border-line bg-surface shadow-lift"
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate text-sm font-medium text-ink">{photo.name}</span>
          <span className="hidden shrink-0 font-mono text-2xs text-ink-faint tabular sm:inline">
            {formatBytes(photo.fileSize)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <IconButton
            label={s.undo}
            icon={<Undo2 aria-hidden="true" />}
            aria-keyshortcuts="Control+Z Meta+Z"
            disabled={!canUndo(history)}
            onClick={undo}
          />
          <IconButton
            label={s.redo}
            icon={<Redo2 aria-hidden="true" />}
            aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z"
            disabled={!canRedo(history)}
            onClick={redo}
          />
          <IconButton
            label={s.help}
            icon={<CircleHelp aria-hidden="true" />}
            aria-expanded={helpOpen}
            onClick={() => {
              setHelpOpen((open) => !open);
              setExportOpen(false);
            }}
          />
          <Button
            variant="primary"
            size="sm"
            icon={<Download aria-hidden="true" />}
            aria-expanded={exportOpen}
            onClick={() => {
              setExportOpen((open) => !open);
              setHelpOpen(false);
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

        <aside className="flex max-h-[50vh] shrink-0 flex-col overflow-hidden border-t border-line md:max-h-none md:w-[20rem] md:border-t-0 md:border-l">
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
            onReorder={(id, direction) =>
              commit({ ...doc, layers: reorderLayer(doc.layers, id, direction) })
            }
            onToggleVisible={(id) =>
              commit({ ...doc, layers: toggleLayerVisible(doc.layers, id) })
            }
            onClearPaint={clearPaintLayer}
            onNewPaint={newPaintLayer}
            onAddText={addTextLayer}
            onTextDraft={setTextDraft}
            onMarkDraft={setMarkDraft}
            onBrushDraft={setBrushDraft}
            onResetAdjust={resetAdjustAction}
            onResetCrop={resetCropAction}
            onResetFilter={resetFilterAction}
            onClearLayers={clearLayers}
          />
        </aside>
      </div>

      {exportOpen ? (
        <div
          role="dialog"
          aria-label={s.exportTitle}
          className="absolute top-14 right-3 z-30 flex w-72 max-w-[calc(100%-1.5rem)] flex-col gap-4 rounded-lg border border-line bg-surface p-4 shadow-lift"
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

      {helpOpen ? (
        <div
          role="dialog"
          aria-label={s.helpTitle}
          className="absolute top-14 right-3 z-30 flex w-80 max-w-[calc(100%-1.5rem)] flex-col gap-3 rounded-lg border border-line bg-surface p-4 shadow-lift"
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
