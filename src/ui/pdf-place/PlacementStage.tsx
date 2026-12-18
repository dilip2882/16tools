"use client";

import {
  Fragment,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cx } from "@/lib/cx";
import { isFunction } from "@/lib/guards";
import { ErrorNotice } from "@/ui/feedback";
import { Spinner } from "@/ui/primitives";
import {
  ALL_HANDLES,
  ANCHORS,
  CORNER_HANDLES,
  anchorToRect,
  describeRect,
  moveRect,
  neighborAnchor,
  resizeRect,
  screenToViewPoint,
  snapRect,
  snapToAnchor,
  type Anchor,
  type AnchorSpec,
  type Handle,
  type NudgeDirection,
  type Point,
  type Rect,
  type Size,
} from "./geometry";
import { s } from "./strings";

export interface StagePreviewContext {
  rect: Rect;
  shown: Size;
  /** CSS pixels per content unit. */
  scale: number;
}

export interface StageLayerContext {
  shown: Size;
  /** CSS pixels per content unit. */
  scale: number;
}

export interface PlacementChange {
  source: "drag" | "resize" | "nudge";
  spec: AnchorSpec;
  snapped: Anchor | null;
  guideX: number | null;
  guideY: number | null;
}

export interface StageItem {
  id: string;
  /** The item's box in content units (origin bottom-left). */
  rect: Rect;
  /** Accessible description of the item and what moving it does. */
  ariaLabel: string;
  resizable?: boolean;
  handles?: "corners" | "all";
  ratio?: number;
  lockRatio?: boolean;
  minSize?: Partial<Size>;
  previewLabel?: string;
  renderPreview?: (context: StagePreviewContext) => ReactNode;
}

export interface PlacementStageProps {
  /** Row above the stage, such as page navigation or a hint. Omit it or pass null for none. */
  header?: ReactNode;
  /** Hidden or additional nodes rendered between the header and the stage. */
  extra?: ReactNode;
  /** Content size in content units (points, pixels), origin bottom-left for `rect`. */
  shown: Size | null;
  /** Rendered filling the paper behind the placement box (a page canvas or a picture). */
  backdrop?: ReactNode | ((context: { shown: Size; scale: number }) => ReactNode);
  /** Whether the backdrop is ready for the overlay and placement box. Default true. */
  drawn?: boolean;
  /** Shown while the content is not ready. */
  fallback?: ReactNode;
  problem?: Error | null;
  /** The placement box in content units (origin bottom-left). Null hides it. */
  rect?: Rect | null;
  onChange?: (rect: Rect, change: PlacementChange) => void;
  /** Several boxes on the stage; when set, `rect` is not rendered. */
  items?: readonly StageItem[];
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onItemChange?: (id: string, rect: Rect, change: PlacementChange) => void;
  onItemRemove?: (id: string) => void;
  onItemActivate?: (id: string) => void;
  /** Called when a drag or resize gesture starts or ends; useful for undo grouping. */
  onInteractionStart?: () => void;
  onInteractionEnd?: () => void;
  /** Width over height to hold while resizing with Shift (or always with `lockRatio`). */
  ratio?: number;
  lockRatio?: boolean;
  resizable?: boolean;
  /** Which handles resize the box: its corners only, or its edges too. Default: the corners. */
  handles?: "corners" | "all";
  /** Snap dragging to the nearest anchor slot instead of free movement. */
  anchorOnly?: boolean;
  anchors?: readonly Anchor[];
  /** Margin in content units kept for anchor-only snapping (and as the margin option of the tool). */
  snapMargin?: number;
  minSize?: Partial<Size>;
  renderPreview?: (context: StagePreviewContext) => ReactNode;
  renderOverlay?: (context: { shown: Size; scale: number }) => ReactNode;
  /** Interactive content over the paper, under the placement box; children opt into pointer events. */
  renderInteractive?: (context: StageLayerContext) => ReactNode;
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
  itemId: string | null;
  ratio?: number;
  lockRatio?: boolean;
  minSize?: Partial<Size>;
}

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
 * The visual placement stage: a paper sized to its content, one or more boxes
 * on it that can be dragged, resized and nudged, snapping guides, and a
 * preview layer drawn inside a box. The content itself is whatever `backdrop`
 * renders.
 */
export function PlacementStage(props: PlacementStageProps) {
  const [stage, setStage] = useState<Size | null>(null);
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

  const shown = props.shown;
  const drawn = props.drawn ?? true;
  const multi = props.items !== undefined;
  const items = props.items ?? [];
  const stageWidth = stage?.width ?? 0;
  const stageHeight = stage?.height ?? 0;
  const padding = stageWidth > 0 && stageWidth < 480 ? 12 : 24;
  let pageWidth = 0;
  let pageHeight = 0;
  let scale = 0;
  if (shown && stageWidth > 0 && stageHeight > 0) {
    const across = Math.max(1, stageWidth - padding * 2);
    const upright = Math.max(1, stageHeight - padding * 2);
    scale = Math.min(across / shown.width, upright / shown.height);
    pageWidth = shown.width * scale;
    pageHeight = shown.height * scale;
  }
  const anchors = props.anchors ?? ANCHORS;
  const rect = props.rect ?? null;
  const placementLabel =
    props.placementAria && rect
      ? props.placementAria(rect)
      : rect
        ? s.placement(wholeMm(rect.x), wholeMm(rect.y), wholeMm(rect.width))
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

  function send(next: Rect, change: PlacementChange, itemId: string | null): void {
    if (itemId === null) props.onChange?.(next, change);
    else props.onItemChange?.(itemId, next, change);
  }

  function emit(
    candidate: Rect,
    source: "drag" | "resize" | "nudge",
    area: Size,
    screenScale: number,
    itemId: string | null,
  ): void {
    if (props.anchorOnly && itemId === null) {
      const snapped = snapToAnchor(candidate, area, anchors, props.snapMargin ?? 0);
      const lines = anchorGuides(snapped.anchor, snapped.rect);
      setGuides({ x: lines.x, y: lines.y });
      send(
        snapped.rect,
        {
          source,
          spec: { anchor: snapped.anchor, margin: snapped.margin, offsetX: 0, offsetY: 0 },
          snapped: snapped.anchor,
          guideX: lines.x,
          guideY: lines.y,
        },
        itemId,
      );
      return;
    }
    const snapped = snapRect(candidate, area, {
      scale: screenScale,
      thresholdPx: 8,
      margin: props.snapMargin ?? 0,
      anchors,
    });
    setGuides(
      snapped.guideX === null && snapped.guideY === null
        ? null
        : { x: snapped.guideX, y: snapped.guideY },
    );
    send(
      snapped.rect,
      {
        source,
        spec: describeRect(snapped.rect, area),
        snapped: snapped.anchor,
        guideX: snapped.guideX,
        guideY: snapped.guideY,
      },
      itemId,
    );
  }

  function startMove(event: ReactPointerEvent<HTMLDivElement>, item: StageItem | null): void {
    const current = item ? item.rect : rect;
    if (props.disabled || !current || !shown) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    if (item) props.onSelect?.(item.id);
    event.currentTarget.focus({ preventScroll: true });
    capture(event);
    drag.current = {
      kind: "move",
      pointer: event.pointerId,
      start: current,
      from: pointAt(event, shown),
      handle: "se",
      area: shown,
      itemId: item ? item.id : null,
      ratio: item ? item.ratio : props.ratio,
      lockRatio: item ? item.lockRatio : props.lockRatio,
      minSize: item ? item.minSize : props.minSize,
    };
    props.onInteractionStart?.();
    setGuides(null);
  }

  function startResize(
    event: ReactPointerEvent<HTMLSpanElement>,
    handle: Handle,
    item: StageItem | null,
  ): void {
    const current = item ? item.rect : rect;
    if (props.disabled || !current || !shown) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    if (item) props.onSelect?.(item.id);
    event.currentTarget.parentElement?.focus({ preventScroll: true });
    capture(event);
    drag.current = {
      kind: "resize",
      pointer: event.pointerId,
      start: current,
      from: pointAt(event, shown),
      handle,
      area: shown,
      itemId: item ? item.id : null,
      ratio: item ? item.ratio : props.ratio,
      lockRatio: item ? item.lockRatio : props.lockRatio,
      minSize: item ? item.minSize : props.minSize,
    };
    props.onInteractionStart?.();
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
            keepRatio: event.shiftKey || active.lockRatio === true,
            ratio: active.ratio,
            min: active.minSize,
          });
    emit(
      candidate,
      active.kind === "move" ? "drag" : "resize",
      active.area,
      scaleAt(active.area),
      active.itemId,
    );
  }

  function pointerEnd(event: ReactPointerEvent<HTMLDivElement>): void {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    drag.current = null;
    setGuides(null);
    props.onInteractionEnd?.();
  }

  function onKeys(event: ReactKeyboardEvent<HTMLDivElement>, item: StageItem | null): void {
    const boxRect = item ? item.rect : rect;
    if (props.disabled || !boxRect || !shown) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (item && (event.key === "Delete" || event.key === "Backspace")) {
      if (!props.onItemRemove) return;
      event.preventDefault();
      props.onItemRemove(item.id);
      return;
    }
    const direction = NUDGE_DIRECTION.get(event.key);
    if (!direction) return;
    event.preventDefault();
    const itemId = item ? item.id : null;
    if (props.anchorOnly && itemId === null) {
      const current = snapToAnchor(boxRect, shown, anchors, props.snapMargin ?? 0);
      const next = neighborAnchor(current.anchor, direction, anchors);
      if (!next) return;
      const margin = props.snapMargin ?? current.margin;
      const nextRect = anchorToRect(
        shown,
        { width: boxRect.width, height: boxRect.height },
        next,
        margin,
      );
      setGuides(null);
      props.onChange?.(nextRect, {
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
    const candidate = moveRect(boxRect, delta[0] * step, delta[1] * step, shown);
    setGuides(null);
    send(
      candidate,
      {
        source: "nudge",
        spec: describeRect(candidate, shown),
        snapped: null,
        guideX: null,
        guideY: null,
      },
      itemId,
    );
  }

  function activateItem(event: ReactMouseEvent<HTMLDivElement>, item: StageItem | null): void {
    if (props.disabled || !item) return;
    event.preventDefault();
    props.onSelect?.(item.id);
    props.onItemActivate?.(item.id);
  }

  function itemById(id: string | undefined): StageItem | null {
    if (!id) return null;
    return items.find((item) => item.id === id) ?? null;
  }

  function handleMoveStart(event: ReactPointerEvent<HTMLDivElement>): void {
    startMove(event, itemById(event.currentTarget.dataset.stageItem));
  }

  function handleResizeStart(event: ReactPointerEvent<HTMLSpanElement>): void {
    const raw = event.currentTarget.dataset.placementHandle;
    const handle = ALL_HANDLES.find((candidate) => candidate === raw);
    if (!handle) return;
    const box = event.currentTarget.parentElement;
    startResize(event, handle, itemById(box ? box.dataset.stageItem : undefined));
  }

  function handleItemKey(event: ReactKeyboardEvent<HTMLDivElement>): void {
    onKeys(event, itemById(event.currentTarget.dataset.stageItem));
  }

  function handleItemDoubleClick(event: ReactMouseEvent<HTMLDivElement>): void {
    activateItem(event, itemById(event.currentTarget.dataset.stageItem));
  }

  function boxView(item: StageItem | null): ReactNode {
    const boxRect = item ? item.rect : rect;
    if (!drawn || !shown || !boxRect) return null;
    const selected = item ? item.id === props.selectedId : true;
    const resizable = item ? item.resizable !== false : props.resizable !== false;
    const handles = item ? (item.handles ?? "corners") : (props.handles ?? "corners");
    const preview = item ? item.renderPreview : props.renderPreview;
    const previewLabel = item ? item.previewLabel : props.previewLabel;
    const label = item ? item.ariaLabel : placementLabel;
    const showHandles =
      selected && resizable && !props.disabled && (item ? true : !props.anchorOnly);
    return (
      <div
        role="button"
        tabIndex={props.disabled ? -1 : 0}
        aria-label={label}
        aria-disabled={props.disabled ? true : undefined}
        aria-keyshortcuts={
          item && props.onItemRemove
            ? "ArrowLeft ArrowRight ArrowUp ArrowDown Delete Backspace"
            : "ArrowLeft ArrowRight ArrowUp ArrowDown"
        }
        data-placement-box=""
        data-stage-item={item ? item.id : undefined}
        className={cx(
          "absolute cursor-move touch-none bg-transparent outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent",
          selected
            ? "z-10 ring-2 ring-accent"
            : "z-0 ring-1 ring-accent-line hover:ring-2 hover:ring-accent-line",
          props.disabled && "cursor-default",
        )}
        style={{
          left: percent(boxRect.x / shown.width),
          bottom: percent(boxRect.y / shown.height),
          width: percent(boxRect.width / shown.width),
          height: percent(boxRect.height / shown.height),
        }}
        onPointerDown={handleMoveStart}
        onPointerMove={pointerMove}
        onPointerUp={pointerEnd}
        onPointerCancel={pointerEnd}
        onLostPointerCapture={pointerEnd}
        onDoubleClick={handleItemDoubleClick}
        onKeyDown={handleItemKey}
      >
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 block overflow-hidden">
          {preview ? (
            preview({ rect: boxRect, shown, scale })
          ) : item ? null : (
            <span className="flex size-full items-center justify-center truncate bg-accent-soft/70 px-1 text-xs text-accent-text">
              {previewLabel ?? s.placementLabel}
            </span>
          )}
        </span>
        {showHandles
          ? (handles === "all" ? ALL_HANDLES : CORNER_HANDLES).map((handle) => (
              <span
                key={handle}
                aria-hidden="true"
                data-placement-handle={handle}
                title={s.resize}
                className={cx(
                  "absolute size-4 touch-none rounded-full border-2 border-accent bg-surface shadow-lift before:absolute before:-inset-3.5 before:content-[''] sm:size-3 sm:before:-inset-2",
                  HANDLE_PLACE[handle],
                )}
                onPointerDown={handleResizeStart}
              />
            ))
          : null}
      </div>
    );
  }

  const header = props.header;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface">
      {header !== undefined && header !== null ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-3 py-1.5">
          {header}
        </div>
      ) : null}
      {props.extra}
      <div
        ref={attachStage}
        data-page-placer=""
        className={cx(
          "relative flex min-h-[22rem] w-full flex-1 items-center justify-center overflow-hidden bg-sunken/50",
          props.className,
        )}
        style={GRID_STYLE}
      >
        {shown && pageWidth > 0 && pageHeight > 0 ? (
          <div
            ref={paper}
            data-page-paper=""
            className="relative touch-none rounded-sm border border-line-strong bg-white shadow-lift select-none"
            style={{ width: pageWidth, height: pageHeight }}
            onPointerDown={(event) => {
              if (!multi || !props.onSelect) return;
              const target = event.target;
              if (target instanceof Element && target.closest("[data-placement-box]")) return;
              props.onSelect(null);
            }}
          >
            <div className="absolute inset-0 overflow-hidden rounded-sm">
              {shown && isFunction(props.backdrop)
                ? props.backdrop({ shown, scale })
                : isFunction(props.backdrop)
                  ? null
                  : props.backdrop}
              {drawn && props.renderOverlay ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                >
                  {props.renderOverlay({ shown, scale })}
                </div>
              ) : null}
            </div>
            {props.renderInteractive ? (
              <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-sm">
                {props.renderInteractive({ shown, scale })}
              </div>
            ) : null}
            {drawn && (multi ? items.length > 0 : rect) ? (
              <>
                {guides?.x !== null && guides?.x !== undefined ? (
                  <span
                    aria-hidden="true"
                    data-placement-guide="x"
                    className="pointer-events-none absolute top-0 bottom-0 w-px bg-accent"
                    style={{ left: percent(guides.x / shown.width) }}
                  />
                ) : null}
                {guides?.y !== null && guides?.y !== undefined ? (
                  <span
                    aria-hidden="true"
                    data-placement-guide="y"
                    className="pointer-events-none absolute right-0 left-0 h-px bg-accent"
                    style={{ bottom: percent(guides.y / shown.height) }}
                  />
                ) : null}
                {multi ? (
                  items.map((item) => (
                    <Fragment key={item.id}>{boxView(item)}</Fragment>
                  ))
                ) : (
                  boxView(null)
                )}
              </>
            ) : null}
          </div>
        ) : props.problem ? (
          <div className="w-full max-w-sm p-4">
            <ErrorNotice error={props.problem} />
          </div>
        ) : (
          props.fallback ?? (
            <div className="flex flex-col items-center gap-2 text-xs text-ink-faint">
              <Spinner />
            </div>
          )
        )}
      </div>
    </div>
  );
}
