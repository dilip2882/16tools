"use client";

import type { ReactNode } from "react";
import { Spinner } from "@/ui/primitives";
import { BitmapView } from "./BitmapView";
import type { Rect, Size } from "./geometry";
import { PlacementStage, type PlacementStageProps } from "./PlacementStage";
import { s } from "./strings";

export interface ImagePlacerProps
  extends Omit<
    PlacementStageProps,
    "shown" | "backdrop" | "drawn" | "fallback" | "problem" | "extra"
  > {
  /** The picture the stage shows; null while it is opening or after a failure. */
  bitmap: ImageBitmap | null;
  /** Content size in content units; defaults to the picture's own pixel size. */
  size?: Size | null;
  /** Accessible description of the picture shown. */
  label: string;
  /** Custom backdrop content; defaults to the picture alone. */
  backdrop?: ReactNode;
  problem?: Error | null;
  /** Row above the stage. Omit for the movement hint, pass null for none. */
  header?: ReactNode;
}

function placementText(rect: Rect, shown: Size): string {
  const left = Math.round((rect.x / shown.width) * 100);
  const top = Math.round((1 - (rect.y + rect.height) / shown.height) * 100);
  const width = Math.round((rect.width / shown.width) * 100);
  return s.imagePlacement(left, top, width);
}

/** A picture stage with the same drag, resize, snap and nudge behaviour as the PDF page stage. */
export function ImagePlacer(props: ImagePlacerProps) {
  const shown: Size | null = props.bitmap
    ? (props.size ?? { width: props.bitmap.width, height: props.bitmap.height })
    : null;
  const header =
    props.header === undefined ? (
      <p className="hidden text-xs text-ink-faint sm:block">{s.imageKeys}</p>
    ) : (
      props.header
    );

  return (
    <PlacementStage
      header={header}
      shown={shown}
      backdrop={
        props.backdrop ??
        (props.bitmap ? (
          <BitmapView
            bitmap={props.bitmap}
            label={props.label}
            className="absolute inset-0 block size-full"
          />
        ) : null)
      }
      drawn
      problem={props.problem}
      fallback={
        <div className="flex flex-col items-center gap-2 text-xs text-ink-faint">
          <Spinner />
          <span>{s.openingImage}</span>
        </div>
      }
      rect={props.rect}
      onChange={props.onChange}
      ratio={props.ratio}
      lockRatio={props.lockRatio}
      resizable={props.resizable}
      handles={props.handles}
      anchorOnly={props.anchorOnly}
      anchors={props.anchors}
      snapMargin={props.snapMargin}
      minSize={props.minSize}
      renderPreview={props.renderPreview}
      renderOverlay={props.renderOverlay}
      renderInteractive={props.renderInteractive}
      previewLabel={props.previewLabel}
      disabled={props.disabled}
      className={props.className}
      placementAria={
        props.placementAria ??
        ((rect) => (shown ? placementText(rect, shown) : s.placementLabel))
      }
    />
  );
}
