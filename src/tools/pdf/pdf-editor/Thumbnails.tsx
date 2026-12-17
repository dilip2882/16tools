import { FilePlus2, FilePlus, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { cx } from "#/lib/cx";
import type { PDFDocumentProxy } from "#/lib/vendor/pdfjs";
import { IconButton, useElementEffect } from "#/ui";
import { drawPage, releaseCanvas } from "#/ui/pdf-stage";
import { s } from "./strings";

function Thumb({ pdf, pageNumber }: { pdf: PDFDocumentProxy; pageNumber: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useElementEffect(
    canvasRef,
    (canvas) => {
      const controller = new AbortController();
      void (async () => {
        try {
          const drawn = await drawPage(
            pdf,
            pageNumber,
            (shown) => {
              const width = 240;
              return {
                width,
                height: Math.max(1, Math.round((width * shown.height) / shown.width)),
              };
            },
            controller.signal,
          );
          const context = canvas.getContext("2d");
          if (context && !controller.signal.aborted) {
            canvas.width = drawn.canvas.width;
            canvas.height = drawn.canvas.height;
            context.drawImage(drawn.canvas, 0, 0);
          }
          releaseCanvas(drawn.canvas);
        } catch {
          if (!controller.signal.aborted) setFailed(true);
        }
      })();
      return () => controller.abort();
    },
    [pdf, pageNumber],
  );

  if (failed) {
    return (
      <span className="flex aspect-[3/4] items-center justify-center bg-surface text-2xs text-ink-faint">
        {pageNumber}
      </span>
    );
  }
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="block h-auto w-full rounded-xs border border-line bg-white shadow-lift"
    />
  );
}

export interface ThumbnailsProps {
  pdf: PDFDocumentProxy;
  pageCount: number;
  current: number;
  disabled?: boolean;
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
            event.target.value = "";
            if (file) props.onAddPages(file);
          }}
        />
      </div>
      {Array.from({ length: props.pageCount }, (_, index) => index + 1).map((page) => {
        const active = page === props.current;
        return (
          <div
            key={page}
            className={cx(
              "flex w-32 shrink-0 flex-col rounded-md border p-1.5 lg:w-full",
              active ? "border-accent bg-accent-soft/50" : "border-line bg-surface",
            )}
          >
            <button
              type="button"
              aria-label={s.pageThumbLabel(page, props.pageCount)}
              aria-current={active ? "page" : undefined}
              onClick={() => props.onChangePage(page)}
              className="flex min-w-0 cursor-pointer flex-col rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Thumb pdf={props.pdf} pageNumber={page} />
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
