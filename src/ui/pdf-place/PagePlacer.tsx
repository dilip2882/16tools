"use client";

import { useState, type ReactNode } from "react";
import { isAbortError } from "@/lib/errors";
import type { PDFDocumentProxy } from "@/lib/vendor/pdfjs";
import { Spinner } from "@/ui/primitives";
import { PageNav, drawPage, releaseCanvas } from "@/ui/pdf-stage";
import {
  ANCHORS,
  normalizeRotation,
  type Anchor,
  type PageBox,
  type Rect,
  type Size,
} from "./geometry";
import {
  PlacementStage,
  type PlacementChange,
  type StageLayerContext,
  type StagePreviewContext,
} from "./PlacementStage";
import { s } from "./strings";

export interface PageInfo {
  page: number;
  /** Displayed page size (crop box, after rotation), in PDF points. */
  shown: Size;
  /** The crop box in the page's own coordinates, plus its clockwise rotation. */
  box: PageBox;
}

export type PreviewContext = StagePreviewContext;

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
  renderInteractive?: (context: StageLayerContext) => ReactNode;
  previewLabel?: string;
  disabled?: boolean;
  className?: string;
  placementAria?: (rect: Rect) => string;
}

const MOST_DEVICE_PIXELS = 3;
const MOST_PREVIEW_PIXELS = 6_000_000;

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

/**
 * One PDF page that fills its container, with one placement box on it that can
 * be dragged, resized from its corners and nudged with the arrow keys.
 */
export function PagePlacer(props: PagePlacerProps) {
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [drawnPage, setDrawnPage] = useState<number | null>(null);
  const [problem, setProblem] = useState<Error | null>(null);
  const ready = info && info.page === props.page ? info : null;
  const drawn = ready !== null && drawnPage === props.page;
  const labelForPage = s.pageLabel(props.page, props.pageCount);

  const header = (
    <>
      <PageNav
        page={props.page}
        pageCount={props.pageCount}
        onPage={props.onPage}
        disabled={props.disabled ? true : props.pageCount <= 1}
      />
      <p className="hidden text-xs text-ink-faint sm:block">{s.keys}</p>
    </>
  );

  const fallback = (
    <div className="flex flex-col items-center gap-2 text-xs text-ink-faint">
      <Spinner />
      <span>{s.drawingPage(props.page)}</span>
    </div>
  );

  return (
    <PlacementStage
      header={header}
      extra={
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
      }
      shown={ready?.shown ?? null}
      drawn={drawn}
      problem={problem}
      fallback={fallback}
      backdrop={
        ready
          ? ({ shown, scale }) => (
              <>
                <PageCanvas
                  key={`canvas-${props.page}-${Math.round(shown.width * scale)}`}
                  pdf={props.pdf}
                  pageNumber={props.page}
                  width={shown.width * scale}
                  shown={shown}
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
              </>
            )
          : null
      }
      rect={props.rect}
      onChange={props.onChange}
      ratio={props.ratio}
      lockRatio={props.lockRatio}
      resizable={props.resizable}
      handles={props.handles}
      anchorOnly={props.anchorOnly}
      anchors={props.anchors ?? ANCHORS}
      snapMargin={props.snapMargin}
      minSize={props.minSize}
      renderPreview={props.renderPreview}
      renderOverlay={props.renderOverlay}
      renderInteractive={props.renderInteractive}
      previewLabel={props.previewLabel}
      disabled={props.disabled}
      className={props.className}
      placementAria={props.placementAria}
    />
  );
}

export type { PlacementChange };
