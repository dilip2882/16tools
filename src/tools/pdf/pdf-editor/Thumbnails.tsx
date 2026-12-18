import { FilePlus2, FilePlus, RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Mark, Size } from '#/engines/page-marks';
import { cx } from '#/lib/cx';
import type { PDFDocumentProxy } from '#/lib/vendor/pdfjs';
import { IconButton, useElementEffect } from '#/ui';
import { drawPage, releaseCanvas } from '#/ui/pdf-stage';
import { drawingOf, type Annotation, type Measure, type Primitive } from './logic';
import { paintPrimitives } from './paint';
import { s } from './strings';

const THUMB_WIDTH = 240;

function annotationsOnPage(
  annotations: readonly Annotation[],
  page: number,
): Annotation[] {
  const found: Annotation[] = [];
  for (const annotation of annotations) {
    if (annotation.page === page) found.push(annotation);
  }
  return found;
}

interface ThumbProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  rotation: number;
  revision: number;
  annotations: readonly Annotation[];
  measure: Measure | null;
  shown: Size | null;
}

function Thumb(props: ThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [seen, setSeen] = useState(false);
  const [failed, setFailed] = useState(false);

  useElementEffect(
    canvasRef,
    (canvas) => {
      if (seen) return;
      if (!('IntersectionObserver' in globalThis)) {
        setSeen(true);
        return;
      }
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setSeen(true);
            observer.disconnect();
          }
        },
        { rootMargin: '240px' },
      );
      observer.observe(canvas);
      return () => observer.disconnect();
    },
    [seen],
  );

  useElementEffect(
    canvasRef,
    (canvas) => {
      if (!seen) return undefined;
      const controller = new AbortController();
      let live = true;
      void (async () => {
        try {
          const drawn = await drawPage(
            props.pdf,
            props.pageNumber,
            (size) => ({
              width: THUMB_WIDTH,
              height: Math.max(1, Math.round((THUMB_WIDTH * size.height) / size.width)),
            }),
            controller.signal,
          );
          try {
            if (controller.signal.aborted || !live) return;
            const context = canvas.getContext('2d');
            if (!context) return;
            canvas.width = drawn.canvas.width;
            canvas.height = drawn.canvas.height;
            context.drawImage(drawn.canvas, 0, 0);
            if (props.measure && props.annotations.length > 0) {
              const items: Primitive[] = [];
              for (const annotation of props.annotations) {
                try {
                  items.push(...drawingOf(annotation, drawn.shown, props.measure));
                } catch {
                  // A malformed edit is left out of the thumbnail; saving reports it.
                }
              }
              if (items.length > 0) {
                const view: Mark = {
                  x: 0,
                  y: 0,
                  width: drawn.shown.width,
                  height: drawn.shown.height,
                };
                await paintPrimitives(context, items, view, controller.signal);
              }
            }
            if (live && !controller.signal.aborted) setFailed(false);
          } finally {
            releaseCanvas(drawn.canvas);
          }
        } catch {
          if (!controller.signal.aborted && live) setFailed(true);
        }
      })();
      return () => {
        live = false;
        controller.abort();
      };
    },
    [seen, props.pdf, props.pageNumber, props.rotation, props.revision],
  );

  const ratio = props.shown && props.shown.height > 0
    ? props.shown.width / props.shown.height
    : 3 / 4;
  return (
    <span
      aria-hidden="true"
      className="relative block w-full overflow-hidden rounded-xs border border-line bg-white shadow-lift"
      style={{ aspectRatio: String(ratio) }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={cx('block size-full', failed && 'invisible')}
      />
      {failed ? (
        <span className="absolute inset-0 flex items-center justify-center bg-surface text-2xs text-ink-faint">
          {props.pageNumber}
        </span>
      ) : null}
    </span>
  );
}

export interface ThumbnailsProps {
  pdf: PDFDocumentProxy;
  pageCount: number;
  current: number;
  disabled?: boolean;
  annotations: readonly Annotation[];
  measure: Measure | null;
  revisions: readonly number[];
  rotations: readonly number[];
  pageSizes: Readonly<Record<number, Size>>;
  onChangePage: (page: number) => void;
  onRotate: (page: number, direction: -1 | 1) => void;
  onDelete: (page: number) => void;
  onInsertBlank: () => void;
  onAddPages: (file: File) => void;
}

export function Thumbnails(props: ThumbnailsProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <aside
      aria-label={s.thumbnailsLabel}
      className="flex shrink-0 flex-row gap-2 overflow-x-auto border-b border-line bg-sunken/40 p-2 lg:w-[180px] lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:border-r lg:border-b-0"
    >
      <div className="flex shrink-0 gap-1 lg:flex-col">
        <IconButton
          label={s.insertBlankShort}
          caption={s.insertBlankShort}
          icon={<FilePlus2 aria-hidden="true" />}
          size="sm"
          variant="secondary"
          disabled={props.disabled}
          onClick={props.onInsertBlank}
        />
        <IconButton
          label={s.addPagesShort}
          caption={s.addPagesShort}
          icon={<FilePlus aria-hidden="true" />}
          size="sm"
          variant="secondary"
          disabled={props.disabled}
          onClick={() => input.current?.click()}
        />
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          aria-label={s.addPagesShort}
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) props.onAddPages(file);
          }}
        />
      </div>
      {Array.from({ length: props.pageCount }, (_, index) => index + 1).map((page) => {
        const active = page === props.current;
        const rotation = props.rotations[page - 1] ?? 0;
        const revision = props.revisions[page - 1] ?? 0;
        return (
          <div
            key={page}
            className={cx(
              'flex w-32 shrink-0 flex-col rounded-md border p-1.5 lg:w-full',
              active ? 'border-accent bg-accent-soft/50' : 'border-line bg-surface',
            )}
          >
            <button
              type="button"
              aria-label={s.pageThumbLabel(page, props.pageCount)}
              aria-current={active ? 'page' : undefined}
              onClick={() => props.onChangePage(page)}
              className="flex min-w-0 cursor-pointer flex-col rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Thumb
                key={`${page}:${rotation}:${revision}`}
                pdf={props.pdf}
                pageNumber={page}
                rotation={rotation}
                revision={revision}
                annotations={annotationsOnPage(props.annotations, page)}
                measure={props.measure}
                shown={props.pageSizes[page] ?? null}
              />
              <span className="mt-1 block text-center font-mono text-2xs text-ink-soft tabular" aria-hidden="true">
                {page}
              </span>
            </button>
            <div className="mt-1 flex items-center justify-center gap-0.5">
              <IconButton
                label={s.rotatePageLeftLabel(page)}
                icon={<RotateCcw aria-hidden="true" />}
                disabled={props.disabled}
                onClick={() => props.onRotate(page, -1)}
                className="size-7 [&>svg]:size-3.5"
              />
              <IconButton
                label={s.rotatePageRightLabel(page)}
                icon={<RotateCw aria-hidden="true" />}
                disabled={props.disabled}
                onClick={() => props.onRotate(page, 1)}
                className="size-7 [&>svg]:size-3.5"
              />
              <IconButton
                label={s.deletePageLabel(page)}
                icon={<Trash2 aria-hidden="true" />}
                disabled={props.pageCount <= 1 ? true : props.disabled}
                onClick={() => props.onDelete(page)}
                className="size-7 [&>svg]:size-3.5"
              />
            </div>
          </div>
        );
      })}
    </aside>
  );
}
