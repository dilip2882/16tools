"use client";

import { useRef, type CSSProperties } from "react";
import { cx } from "@/lib/cx";
import { useCanvasDraw } from "@/ui/hooks";

export interface BitmapViewProps {
  bitmap: ImageBitmap;
  /** Accessible description of the picture. */
  label: string;
  className?: string;
  style?: CSSProperties;
}

const MOST_PREVIEW_SIDE = 2048;

/** A decoded bitmap drawn to a canvas that fills its box. */
export function BitmapView(props: BitmapViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const factor = Math.min(1, MOST_PREVIEW_SIDE / Math.max(props.bitmap.width, props.bitmap.height));
  const width = Math.max(1, Math.round(props.bitmap.width * factor));
  const height = Math.max(1, Math.round(props.bitmap.height * factor));

  useCanvasDraw(
    canvasRef,
    (canvas) => {
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.clearRect(0, 0, width, height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(props.bitmap, 0, 0, width, height);
    },
    [props.bitmap, width, height],
  );

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      role="img"
      aria-label={props.label}
      className={cx("block", props.className)}
      style={props.style}
    />
  );
}
