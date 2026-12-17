"use client";

import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cx } from "@/lib/cx";
import { isAbortError } from "@/lib/errors";
import type { PDFDocumentProxy } from "@/lib/vendor/pdfjs";
import { ErrorNotice } from "@/ui/feedback";
import { Spinner } from "@/ui/primitives";
import { PageNav, drawPage, releaseCanvas } from "@/ui/pdf-stage";
import {
  ALL_HANDLES,
  ANCHORS,
  CORNER_HANDLES,
  anchorToRect,
  describeRect,
  moveRect,
  neighborAnchor,
  normalizeRotation,
  resizeRect,
  screenToViewPoint,
  snapRect,
  snapToAnchor,
  type Anchor,
  type AnchorSpec,
  type Handle,
  type NudgeDirection,
  type PageBox,
  type Point,
  type Rect,
  type Size,
} from "./geometry";
import { s } from "./strings";

export interface PageInfo {
  page: number;
  /** Displayed page size (crop box, after rotation), in PDF points. */
  shown: Size;
  /** The crop box in the page's own coordinates, plus its clockwise rotation. */
  box: PageBox;
}

export interface PreviewContext {
  rect: Rect;
  shown: Size;
  /** CSS pixels per PDF point. */
  scale: number;
}

export interface PlacementChange {
  source: "drag" | "resize" | "nudge";
  spec: AnchorSpec;
  snapped: Anchor | null;
  guideX: number | null;
  guideY: number | null;
}

export interface PagePlacerProps {
  pdf: PDFDocumentProxy;
  /** One-based. */
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
  /** The placement box in displayed-page points (origin bottom-left). Null hides it. */
  rect: Rect | null;
  onChange: (rect: Rect, change: PlacementChange) => void;
  onPageInfo?: (info: PageInfo) => void;
  /** Width over height to hold while resizing with Shift (or always with `lockRatio`). */
  ratio?: number;
  lockRatio?: boolean;
  resizable?: boolean;
  /** Which handles resize the box: its corners only, or its edges too. Default: the corners. */
  handles?: "corners" | "all";
  /** Snap dragging to the nearest anchor slot instead of free movement. */
  anchorOnly?: boolean;
  anchors?: readonly Anchor[];
  /** Margin in points kept for anchor-only snapping (and as the margin option of the tool). */
  snapMargin?: number;
  minSize?: Partial<Size>;
  renderPreview?: (context: PreviewContext) => ReactNode;
  renderOverlay?: (context: { shown: Size; scale: number }) => ReactNode;
  previewLabel?: string;
  disabled?: boolean;
  className?: string;
  placementAria?: (rect: Rect) => string;
}

interface Drag {
  kind: "move" | "resize";
  pointer: number;
  start: Rect;
  from: Point;
  handle: Handle;
  area: Size;
}

const MOST_DEVICE_PIXELS = 3;
const MOST_PREVIEW_PIXELS = 6_000_000;
const POINTS_TO_MM = 25.4 / 72;
const ARROWS = new Map<string, [number, number]>([
  ["ArrowLeft", [-1, 0]],
  ["ArrowRight", [1, 0]],
  ["ArrowUp", [0, 1]],
  ["ArrowDown", [0, -1]],
]);
const NUDGE_DIRECTION = new Map<string, NudgeDirection>([
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["ArrowUp", "up"],
  ["ArrowDown", "down"],
]);
const HANDLE_PLACE: Readonly<Record<Handle, string>> = {
  nw: "top-0 left-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize",
  n: "top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize",
  ne: "top-0 right-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize",
  e: "top-1/2 right-0 translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
  se: "right-0 bottom-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize",
  s: "bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 cursor-ns-resize",
  sw: "bottom-0 left-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize",
  w: "top-1/2 left-0 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
};
const GRID_STYLE: CSSProperties = {
  backgroundImage:
    "linear-gradient(to right, color-mix(in oklab, var(--line) 75%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklab, var(--line) 75%, transparent) 1px, transparent 1px)",
  backgroundSize: "24px 24px",
};

function percent(value: number): string {
  return `${value * 100}%`;
}

function wholeMm(pointValue: number): number {
  return Math.round(pointValue * POINTS_TO_MM);
}

function capture(event: ReactPointerEvent<HTMLElement>): void {
  try {
    event.currentTarget.setPointerCapture(event.pointerId);
  } catch {
    // A pointer the browser does not track cannot be captured; the drag still works.
  }
}

async function loadPageInfo(pdf: PDFDocumentProxy, pageNumber: number): Promise<PageInfo> {
  const page = await pdf.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale: 1 });
    const view = page.view;
    const x0 = view[0] ?? 0;
    const y0 = view[1] ?? 0;
    const x1 = view[2] ?? viewport.width;
    const y1 = view[3] ?? viewport.height;
    const box: PageBox = {
      x: x0,
      y: y0,
      width: x1 - x0,
      height: y1 - y0,
      rotation: normalizeRotation(page.rotate),
    };
    return {
      page: pageNumber,
      shown: { width: viewport.width, height: viewport.height },
      box,
    };
  } finally {
    page.cleanup();
  }
}

function PageMeta({
  pdf,
  page,
  onInfo,
  onError,
}: {
  pdf: PDFDocumentProxy;
  page: number;
  onInfo: (info: PageInfo) => void;
  onError: (cause: Error) => void;
}) {
  const [attach] = useState(() => {
    let live = false;
    return (node: HTMLElement | null) => {
      if (!node) {
        live = false;
        return;
      }
      live = true;
      void (async () => {
        try {
          const info = await loadPageInfo(pdf, page);
          if (live) onInfo(info);
        } catch (error) {
          if (live) onError(error instanceof Error ? error : new Error(s.pageFailed));
        }
      })();
      return () => {
        live = false;
      };
    };
  });
  return <span ref={attach} hidden aria-hidden="true" />;
}

interface PageCanvasProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  shown: Size;
  label: string;
  onDrawn: (page: number) => void;
  onError: (cause: Error) => void;
}

function PageCanvas(props: PageCanvasProps) {
  const [attach] = useState(() => {
    return (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return;
      const controller = new AbortController();
      const ratio = Math.min(MOST_DEVICE_PIXELS, window.devicePixelRatio || 1);
      const aspect = props.shown.height / props.shown.width;
      const across = Math.min(props.width * ratio, Math.sqrt(MOST_PREVIEW_PIXELS / aspect));
      void (async () => {
        let drawing: Awaited<ReturnType<typeof drawPage>>;
        try {
          drawing = await drawPage(
            props.pdf,
            props.pageNumber,
            () => ({ width: across, height: across * aspect }),
            controller.signal,
          );
        } catch (error) {
          if (!controller.signal.aborted && !isAbortError(error)) {
            props.onError(error instanceof Error ? error : new Error(s.pageFailed));
          }
          return;
        }
        if (controller.signal.aborted) {
          releaseCanvas(drawing.canvas);
          return;
        }
        const context = canvas.getContext("2d");
        if (context) {
          canvas.width = drawing.canvas.width;
          canvas.height = drawing.canvas.height;
          context.drawImage(drawing.canvas, 0, 0);
          props.onDrawn(props.pageNumber);
        }
        releaseCanvas(drawing.canvas);
      })();
      return () => {
        controller.abort();
        releaseCanvas(canvas);
      };
    };
  });
  return (
    <canvas
      ref={attach}
      role="img"
      aria-label={props.label}
      className="absolute inset-0 block size-full"
    />
  );
}

interface GuideLines {
  x: number;
  y: number;
}

function anchorGuides(anchor: Anchor, rect: Rect): GuideLines {
  const x = anchor.includes("left")
    ? rect.x
    : anchor.includes("right")
      ? rect.x + rect.width
      : rect.x + rect.width / 2;
  const y = anchor.includes("bottom")
    ? rect.y
    : anchor.includes("top")
      ? rect.y + rect.height
      : rect.y + rect.height / 2;
  return { x, y };
}

/**
 * One PDF page that fills its container, with one placement box on it that can
 * be dragged, resized from its corners and nudged with the arrow keys.
 */
export function PagePlacer(props: PagePlacerProps) {
  const [stage, setStage] = useState<Size | null>(null);
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [drawnPage, setDrawnPage] = useState<number | null>(null);
  const [problem, setProblem] = useState<Error | null>(null);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null } | null>(null);
  const drag = useRef<Drag | null>(null);
  const paper = useRef<HTMLDivElement | null>(null);

  const [attachStage] = useState(() => {
    let observer: ResizeObserver | null = null;
    return (node: HTMLDivElement | null) => {
      observer?.disconnect();
      observer = null;
      if (!node) return;
      const measure = () => {
        const next = {
          width: Math.round(node.clientWidth),
          height: Math.round(node.clientHeight),
        };
        setStage((before) =>
          before && before.width === next.width && before.height === next.height ? before : next,
        );
      };
      measure();
      observer = new ResizeObserver(measure);
      observer.observe(node);
      return () => {
        observer?.disconnect();
        observer = null;
      };
    };
  });

  const ready = info && info.page === props.page ? info : null;
  const shown = ready?.shown ?? null;
  const stageWidth = stage?.width ?? 0;
  const stageHeight = stage?.height ?? 0;
  const padding = stageWidth > 0 && stageWidth < 480 ? 12 : 24;
  let pageWidth = 0;
  let pageHeight = 0;
  let scale = 0;
  if (ready && stageWidth > 0 && stageHeight > 0) {
    const across = Math.max(1, stageWidth - padding * 2);
    const upright = Math.max(1, stageHeight - padding * 2);
    scale = Math.min(across / ready.shown.width, upright / ready.shown.height);
    pageWidth = ready.shown.width * scale;
    pageHeight = ready.shown.height * scale;
  }
  const anchors = props.anchors ?? ANCHORS;
  const drawn = drawnPage === props.page;
  const rect = props.rect;
  const labelForPage = s.pageLabel(props.page, props.pageCount);
  const placementLabel =
    props.placementAria && rect
      ? props.placementAria(rect)
      : rect
        ? s.placement(
            wholeMm(rect.x),
            wholeMm(rect.y),
            wholeMm(rect.width),
          )
        : "";

  function pointAt(event: { clientX: number; clientY: number }, area: Size): Point {
    const element = paper.current;
    if (!element) return { x: 0, y: 0 };
    const bounds = element.getBoundingClientRect();
    return screenToViewPoint(
      { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
      { width: bounds.width, height: bounds.height },
      area,
    );
  }

  function scaleAt(area: Size): number {
    const element = paper.current;
    if (!element) return 1;
    const bounds = element.getBoundingClientRect();
    return bounds.width > 0 ? bounds.width / area.width : 1;
  }

  function emit(candidate: Rect, source: "drag" | "resize" | "nudge", area: Size, screenScale: number): void {
    if (props.anchorOnly) {
      const snapped = snapToAnchor(candidate, area, anchors, props.snapMargin ?? 0);
      const lines = anchorGuides(snapped.anchor, snapped.rect);
      setGuides({ x: lines.x, y: lines.y });
      props.onChange(snapped.rect, {
        source,
        spec: { anchor: snapped.anchor, margin: snapped.margin, offsetX: 0, offsetY: 0 },
        snapped: snapped.anchor,
        guideX: lines.x,
        guideY: lines.y,
      });
      return;
    }
    const snapped = snapRect(candidate, area, {
      scale: screenScale,
      thresholdPx: 8,
      margin: 0,
      anchors,
    });
    setGuides(
      snapped.guideX === null && snapped.guideY === null
        ? null
        : { x: snapped.guideX, y: snapped.guideY },
    );
    props.onChange(snapped.rect, {
      source,
      spec: describeRect(snapped.rect, area),
      snapped: snapped.anchor,
      guideX: snapped.guideX,
      guideY: snapped.guideY,
    });
  }

  function startMove(event: ReactPointerEvent<HTMLDivElement>): void {
    if (props.disabled || !rect || !shown) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    capture(event);
    drag.current = {
      kind: "move",
      pointer: event.pointerId,
      start: rect,
      from: pointAt(event, shown),
      handle: "se",
      area: shown,
    };
    setGuides(null);
  }

  function startResize(
    event: ReactPointerEvent<HTMLSpanElement>,
    handle: Handle,
  ): void {
    if (props.disabled || !rect || !shown) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.parentElement?.focus({ preventScroll: true });
    capture(event);
    drag.current = {
      kind: "resize",
      pointer: event.pointerId,
      start: rect,
      from: pointAt(event, shown),
      handle,
      area: shown,
    };
    setGuides(null);
  }

  function pointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId || !shown) return;
    const at = pointAt(event, active.area);
    const dx = at.x - active.from.x;
    const dy = at.y - active.from.y;
    const candidate =
      active.kind === "move"
        ? moveRect(active.start, dx, dy, active.area)
        : resizeRect(active.start, active.handle, dx, dy, active.area, {
            keepRatio: event.shiftKey || props.lockRatio === true,
            ratio: props.ratio,
            min: props.minSize,
          });
    emit(
      candidate,
      active.kind === "move" ? "drag" : "resize",
      active.area,
      scaleAt(active.area),
    );
  }

  function pointerEnd(event: ReactPointerEvent<HTMLDivElement>): void {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    drag.current = null;
    setGuides(null);
  }

  function onKeys(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (props.disabled || !rect || !shown) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const direction = NUDGE_DIRECTION.get(event.key);
    if (!direction) return;
    event.preventDefault();
    if (props.anchorOnly) {
      const current = snapToAnchor(rect, shown, anchors, props.snapMargin ?? 0);
      const next = neighborAnchor(current.anchor, direction, anchors);
      if (!next) return;
      const margin = props.snapMargin ?? current.margin;
      const nextRect = anchorToRect(shown, { width: rect.width, height: rect.height }, next, margin);
      setGuides(null);
      props.onChange(nextRect, {
        source: "nudge",
        spec: { anchor: next, margin, offsetX: 0, offsetY: 0 },
        snapped: next,
        guideX: null,
        guideY: null,
      });
      return;
    }
    const delta = ARROWS.get(event.key);
    if (!delta) return;
    const step = event.shiftKey ? 10 : 1;
    const candidate = moveRect(rect, delta[0] * step, delta[1] * step, shown);
    setGuides(null);
    props.onChange(candidate, {
      source: "nudge",
      spec: describeRect(candidate, shown),
      snapped: null,
      guideX: null,
      guideY: null,
    });
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-3 py-1.5">
        <PageNav
          page={props.page}
          pageCount={props.pageCount}
          onPage={props.onPage}
          disabled={props.disabled ? true : props.pageCount <= 1}
        />
        <p className="hidden text-xs text-ink-faint sm:block">{s.keys}</p>
      </div>
      <PageMeta
        key={`meta-${props.page}`}
        pdf={props.pdf}
        page={props.page}
        onInfo={(next) => {
          setInfo(next);
          setProblem(null);
          props.onPageInfo?.(next);
        }}
        onError={(cause) => setProblem(cause)}
      />
      <div
        ref={attachStage}
        data-page-placer=""
        className={cx(
          "relative flex min-h-[22rem] w-full flex-1 items-center justify-center overflow-hidden bg-sunken/50",
          props.className,
        )}
        style={GRID_STYLE}
      >
        {ready && pageWidth > 0 && pageHeight > 0 ? (
          <div
            ref={paper}
            data-page-paper=""
            className="relative touch-none rounded-sm border border-line-strong bg-white shadow-lift select-none"
            style={{ width: pageWidth, height: pageHeight }}
          >
            <div className="absolute inset-0 overflow-hidden rounded-sm">
              <PageCanvas
                key={`canvas-${props.page}-${Math.round(pageWidth)}`}
                pdf={props.pdf}
                pageNumber={props.page}
                width={pageWidth}
                shown={ready.shown}
                label={labelForPage}
                onDrawn={setDrawnPage}
                onError={(cause) => setProblem(cause)}
              />
              {!drawn ? (
                <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-xs text-ink-soft">
                  <Spinner />
                  <span className="sr-only">{s.drawingPage(props.page)}</span>
                </div>
              ) : null}
              {drawn && props.renderOverlay ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                >
                  {props.renderOverlay({ shown: ready.shown, scale })}
                </div>
              ) : null}
            </div>
            {drawn && rect && props.page === ready.page ? (
              <>
                {guides?.x !== null && guides?.x !== undefined ? (
                  <span
                    aria-hidden="true"
                    data-placement-guide="x"
                    className="pointer-events-none absolute top-0 bottom-0 w-px bg-accent"
                    style={{ left: percent(guides.x / ready.shown.width) }}
                  />
                ) : null}
                {guides?.y !== null && guides?.y !== undefined ? (
                  <span
                    aria-hidden="true"
                    data-placement-guide="y"
                    className="pointer-events-none absolute right-0 left-0 h-px bg-accent"
                    style={{ bottom: percent(guides.y / ready.shown.height) }}
                  />
                ) : null}
                <div
                  role="button"
                  tabIndex={props.disabled ? -1 : 0}
                  aria-label={placementLabel}
                  aria-disabled={props.disabled ? true : undefined}
                  aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
                  data-placement-box=""
                  className="absolute cursor-move touch-none bg-transparent ring-2 ring-accent outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent disabled:cursor-default"
                  style={{
                    left: percent(rect.x / ready.shown.width),
                    bottom: percent(rect.y / ready.shown.height),
                    width: percent(rect.width / ready.shown.width),
                    height: percent(rect.height / ready.shown.height),
                  }}
                  onPointerDown={startMove}
                  onPointerMove={pointerMove}
                  onPointerUp={pointerEnd}
                  onPointerCancel={pointerEnd}
                  onLostPointerCapture={pointerEnd}
                  onKeyDown={onKeys}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 block overflow-hidden"
                  >
                    {props.renderPreview ? (
                      props.renderPreview({ rect, shown: ready.shown, scale })
                    ) : (
                      <span className="flex size-full items-center justify-center truncate bg-accent-soft/70 px-1 text-xs text-accent-text">
                        {props.previewLabel ?? s.placementLabel}
                      </span>
                    )}
                  </span>
                  {props.resizable !== false && !props.anchorOnly && !props.disabled
                    ? (props.handles === "all" ? ALL_HANDLES : CORNER_HANDLES).map((handle) => (
                        <span
                          key={handle}
                          aria-hidden="true"
                          data-placement-handle={handle}
                          title={s.resize}
                          className={cx(
                            "absolute size-3 touch-none rounded-full border-2 border-accent bg-surface shadow-lift before:absolute before:-inset-2 before:content-['']",
                            HANDLE_PLACE[handle],
                          )}
                          onPointerDown={(event) => startResize(event, handle)}
                        />
                      ))
                    : null}
                </div>
              </>
            ) : null}
          </div>
        ) : problem ? (
          <div className="w-full max-w-sm p-4">
            <ErrorNotice error={problem} />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 text-xs text-ink-faint">
            <Spinner />
            <span>{s.drawingPage(props.page)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
