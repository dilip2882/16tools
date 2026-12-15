'use client';

import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { cx } from '@/lib/cx';
import { code } from '@/lib/strings';
import { useElementEffect } from '@/ui';
import type { Handle, Layout, Mark, MarkKind, Marks, Metrics, Point, Size } from './logic';
import {
  arrowTo,
  clampPoint,
  handlePoint,
  handlesOf,
  hitTest,
  markBounds,
  markName,
  markPlace,
  moveMark,
  nextId,
  nudgeMark,
  putMark,
  rectAround,
  rectBetween,
  resizeMark,
  toSourcePoint,
  toStagePercent,
} from './marks';
import { s } from './strings';

/** How far a pointer travels before a press is a drag, in CSS pixels. */
const TAP_SLOP = 4;

/*
 * What is laid over the picture is not themed: white marks with a dark hairline read on any
 * screenshot, in either theme.
 */
const MARK = '#ffffff';
const MARK_EDGE = 'rgba(12, 14, 16, 0.6)';
const OUTLINE_STYLE: CSSProperties = {
  outline: code`1.5px dashed ${MARK}`,
  boxShadow: code`0 0 0 1px ${MARK_EDGE}, inset 0 0 0 1px ${MARK_EDGE}`,
};
const KNOB_STYLE: CSSProperties = {
  background: MARK,
  boxShadow: code`0 0 0 1.5px ${MARK_EDGE}, 0 1px 3px ${MARK_EDGE}`,
};

interface ArrowSteps extends Record<string, readonly [number, number]> {}

const ARROWS: ArrowSteps = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const HANDLE_CURSOR: Record<Handle, string> = {
  nw: 'cursor-nwse-resize',
  se: 'cursor-nwse-resize',
  ne: 'cursor-nesw-resize',
  sw: 'cursor-nesw-resize',
  from: 'cursor-move',
  to: 'cursor-move',
};

export type StageTool = 'select' | MarkKind;

type Drag = { pointer: number; base: Marks; recorded: boolean } & (
  | { kind: 'move'; from: Point; mark: Mark }
  | { kind: 'resize'; handle: Handle; grip: Point; mark: Mark }
  | { kind: 'draw'; tool: 'redact' | 'box' | 'arrow'; id: number; from: Point; fromClient: Point }
);

export interface AnnotatorProps {
  /** The screenshot's size in its own pixels: what marks are measured in. */
  bounds: Size;
  layout: Layout;
  marks: Marks;
  metrics: Metrics;
  selected: number | null;
  tool: StageTool;
  /** The color a new callout is drawn in. */
  color: string;
  /** A mark to move keyboard focus to, once it is on the stage. A new object asks again. */
  focusOn: { id: number } | null;
  /** `record` for a finished step, `amend` for one more frame of the same drag. */
  onMarks: (next: Marks, how: 'record' | 'amend') => void;
  onSelect: (id: number | null) => void;
  /** Delete or Backspace on a focused mark. */
  onRemove: (id: number) => void;
  /** A change made from the keyboard, in words for a screen reader. */
  onAnnounce: (text: string) => void;
}

function capture(event: ReactPointerEvent<HTMLElement>) {
  try {
    event.currentTarget.setPointerCapture(event.pointerId);
  } catch {
    // A pointer the browser does not track cannot be captured; the drag still works.
  }
}

const percent = (rect: { left: number; top: number; width: number; height: number }) =>
  ({
    left: `${rect.left}%`,
    top: `${rect.top}%`,
    width: `${rect.width}%`,
    height: `${rect.height}%`,
  }) satisfies CSSProperties;

/**
 * The layer over the picture that takes the pointer and the keyboard. It holds no marks of its
 * own: it lays a control over each one it is given and reports every drag and key as a new list.
 * The marks themselves are drawn on the canvas under it, by the code that draws the saved file.
 */
export function Annotator(props: AnnotatorProps) {
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  /** The mark a run of arrow keys is moving: one step of history for the whole run. */
  const nudging = useRef<number | null>(null);
  const [overMark, setOverMark] = useState(false);

  useElementEffect(surface, (element) => {
    if (!props.focusOn) return;
    element.querySelector<HTMLElement>(`[data-mark="${props.focusOn.id}"]`)?.focus();
  }, [props.focusOn]);

  function pointOf(event: { clientX: number; clientY: number }): Point {
    const box = surface.current?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return toSourcePoint({ x: event.clientX, y: event.clientY }, box, props.layout);
  }

  /** A length on screen as a length of the screenshot. */
  function reach(pixels: number): number {
    const shown = surface.current?.getBoundingClientRect().width ?? 0;
    return shown > 0 ? (pixels * props.layout.canvas.width) / shown : pixels;
  }


  function emit(active: Drag, mark: Mark) {
    props.onMarks(putMark(active.base, mark), active.recorded ? 'amend' : 'record');
    active.recorded = true;
  }

  function press(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    nudging.current = null;
    const at = pointOf(event);
    const pointer = event.pointerId;
    if (props.tool === 'select') {
      const hit = hitTest(props.marks, at, props.metrics, reach(event.pointerType === 'mouse' ? 5 : 14));
      const mark = props.marks.find((other) => other.id === hit);
      props.onSelect(mark ? mark.id : null);
      if (!mark) return;
      event.preventDefault();
      capture(event);
      drag.current = { kind: 'move', pointer, from: at, mark, base: props.marks, recorded: false };
      return;
    }
    // A drag with a drawing tool draws, so it must not also scroll or select text.
    event.preventDefault();
    capture(event);
    const id = nextId(props.marks);
    if (props.tool === 'badge') {
      const mark: Mark = { id, kind: 'badge', at: clampPoint(at, props.bounds), color: props.color };
      const base = putMark(props.marks, mark);
      props.onMarks(base, 'record');
      props.onSelect(id);
      // Still held, the new badge follows the pointer to where it belongs.
      drag.current = { kind: 'move', pointer, from: at, mark, base, recorded: true };
      return;
    }
    drag.current = {
      kind: 'draw',
      tool: props.tool,
      id,
      pointer,
      from: at,
      fromClient: { x: event.clientX, y: event.clientY },
      base: props.marks,
      recorded: false,
    };
  }

  function startResize(event: ReactPointerEvent<HTMLElement>, mark: Mark, handle: Handle) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    capture(event);
    nudging.current = null;
    const at = pointOf(event);
    const on = handlePoint(mark, handle);
    // Where on the handle it was taken hold of, so the mark does not jump to the pointer.
    const grip = { x: at.x - on.x, y: at.y - on.y };
    drag.current = {
      kind: 'resize',
      pointer: event.pointerId,
      handle,
      grip,
      mark,
      base: props.marks,
      recorded: false,
    };
  }

  function drawn(active: Drag & { kind: 'draw' }, to: Point): Mark {
    if (active.tool === 'arrow') {
      return {
        id: active.id,
        kind: 'arrow',
        from: clampPoint(active.from, props.bounds),
        to: clampPoint(to, props.bounds),
        color: props.color,
      };
    }
    const rect = rectBetween(active.from, to, props.bounds);
    return active.tool === 'box'
      ? { id: active.id, kind: 'box', rect, color: props.color }
      : { id: active.id, kind: 'redact', rect };
  }

  function move(event: ReactPointerEvent<HTMLElement>) {
    const active = drag.current;
    if (!active) {
      if (props.tool === 'select' && event.pointerType === 'mouse') {
        const over = hitTest(props.marks, pointOf(event), props.metrics, reach(5)) !== null;
        if (over !== overMark) setOverMark(over);
      }
      return;
    }
    if (active.pointer !== event.pointerId) return;
    const at = pointOf(event);
    if (active.kind === 'move') {
      const next = moveMark(active.mark, at.x - active.from.x, at.y - active.from.y, props.bounds);
      if (active.recorded || !sameMark(next, active.mark)) emit(active, next);
    } else if (active.kind === 'resize') {
      const to = { x: at.x - active.grip.x, y: at.y - active.grip.y };
      const next = resizeMark(active.mark, active.handle, to, props.bounds);
      if (active.recorded || !sameMark(next, active.mark)) emit(active, next);
    } else {
      const far =
        Math.hypot(event.clientX - active.fromClient.x, event.clientY - active.fromClient.y) >
        TAP_SLOP;
      if (!far && !active.recorded) return;
      const first = !active.recorded;
      emit(active, drawn(active, at));
      if (first) props.onSelect(active.id);
    }
  }

  function finish(event: ReactPointerEvent<HTMLElement>) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    drag.current = null;
    if (active.kind !== 'draw' || active.recorded || event.type !== 'pointerup') return;
    // A tap, not a drag: leave a mark of a sensible size where it landed.
    const mark: Mark =
      active.tool === 'arrow'
        ? { id: active.id, kind: 'arrow', ...arrowTo(active.from, props.bounds, props.metrics), color: props.color }
        : active.tool === 'box'
          ? { id: active.id, kind: 'box', rect: rectAround(active.from, props.bounds), color: props.color }
          : { id: active.id, kind: 'redact', rect: rectAround(active.from, props.bounds) };
    emit(active, mark);
    props.onSelect(active.id);
  }

  function keys(event: KeyboardEvent<HTMLButtonElement>, mark: Mark) {
    if (event.ctrlKey || event.metaKey) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      props.onRemove(mark.id);
      return;
    }
    if (event.key === 'Escape') {
      props.onSelect(null);
      return;
    }
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    const next = nudgeMark(mark, arrow[0] * step, arrow[1] * step, props.bounds, event.altKey);
    if (!sameMark(next, mark)) {
      props.onMarks(putMark(props.marks, next), nudging.current === mark.id ? 'amend' : 'record');
      nudging.current = mark.id;
    }
    props.onAnnounce(markPlace(next));
  }

  const chosen = props.marks.find((mark) => mark.id === props.selected) ?? null;

  return (
    <>
      {/* Moves and lifts from the handles bubble here: one place follows every drag. */}
      <div
        ref={surface}
        data-studio-surface=""
        className={cx(
          'absolute inset-0 touch-none',
          props.tool === 'select' ? (overMark ? 'cursor-move' : 'cursor-default') : 'cursor-crosshair',
        )}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      >
        {props.marks.map((mark) => {
          const box = toStagePercent(markBounds(mark, props.metrics), props.layout);
          const what = markName(mark, props.marks);
          const place = markPlace(mark);
          return (
            <button
              key={mark.id}
              type="button"
              data-mark={mark.id}
              data-mark-kind={mark.kind}
              aria-pressed={mark.id === props.selected}
              aria-label={
                mark.kind === 'badge' ? s.badgeLabel(what, place) : s.markLabel(what, place)
              }
              aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Delete"
              // The pointer is followed by the surface, which knows a mark's true shape; this
              // is the mark for the keyboard and for a screen reader. Never under 24 px.
              className="pointer-events-none absolute min-h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 rounded-sm p-0 outline-offset-2 outline-accent focus-visible:outline-2"
              style={{
                left: `${box.left + box.width / 2}%`,
                top: `${box.top + box.height / 2}%`,
                width: `${box.width}%`,
                height: `${box.height}%`,
              }}
              onFocus={() => props.onSelect(mark.id)}
              onBlur={() => {
                nudging.current = null;
              }}
              onClick={() => props.onSelect(mark.id)}
              onKeyDown={(event) => keys(event, mark)}
            />
          );
        })}
        {chosen && chosen.kind !== 'arrow' ? (
          <span
            aria-hidden="true"
            data-studio-selection=""
            className={cx(
              'pointer-events-none absolute block',
              chosen.kind === 'badge' && 'rounded-full',
            )}
            style={{
              ...percent(toStagePercent(markBounds(chosen, props.metrics), props.layout)),
              ...OUTLINE_STYLE,
            }}
          />
        ) : null}
        {chosen
          ? handlesOf(chosen).map((handle) => {
              const at = handlePoint(chosen, handle);
              const spot = toStagePercent({ ...at, width: 0, height: 0 }, props.layout);
              return (
                <span
                  key={handle}
                  aria-hidden="true"
                  data-studio-handle={handle}
                  title={s.handle}
                  className="absolute size-0"
                  style={{ left: `${spot.left}%`, top: `${spot.top}%` }}
                  onPointerDown={(event) => startResize(event, chosen, handle)}
                >
                  {/* What is taken hold of: 28 px under a mouse, 44 px under a finger. */}
                  <span
                    className={cx(
                      'absolute top-0 left-0 size-7 -translate-x-1/2 -translate-y-1/2 touch-none max-sm:size-11 pointer-coarse:size-11',
                      HANDLE_CURSOR[handle],
                    )}
                  />
                  <span
                    className="pointer-events-none absolute top-0 left-0 block size-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={KNOB_STYLE}
                  />
                </span>
              );
            })
          : null}
      </div>
    </>
  );
}

function sameMark(a: Mark, b: Mark): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
