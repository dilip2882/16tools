"use client";

import type { CSSProperties } from "react";
import { fontFor, type TextAlign, type TextStyle } from "@/engines/image-text-layer";

export interface TextPreviewProps {
  lines: readonly string[];
  /** Width of the block in CSS pixels. */
  width: number;
  /** Font size in CSS pixels. */
  fontSize: number;
  /** Leading as a multiple of the font size. */
  lineHeight: number;
  align?: TextAlign;
  style: TextStyle;
}

/** Text laid out like the image text layer draws it, for a live stage preview. */
export function TextPreview(props: TextPreviewProps) {
  const lineHeight = props.fontSize * props.lineHeight;
  const style = props.style;
  const outline = style.outline && style.outline.width > 0 ? style.outline : null;
  const shadow = style.shadow;
  const textStyle: CSSProperties = {
    font: fontFor(props.fontSize, style),
    color: style.color,
  };
  if (outline) {
    textStyle.WebkitTextStroke = `${outline.width * 2}px ${outline.color}`;
    textStyle.paintOrder = "stroke fill";
  }
  if (shadow) {
    textStyle.textShadow = `${shadow.offsetX}px ${shadow.offsetY}px ${shadow.blur}px ${shadow.color}`;
  }
  return (
    <div
      style={{
        width: props.width,
        height: props.lines.length * lineHeight,
        opacity: style.opacity ?? 1,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {props.lines.map((line, index) => (
        <span
          key={`${index}-${line}`}
          style={{
            ...textStyle,
            display: "block",
            height: lineHeight,
            lineHeight: `${lineHeight}px`,
            textAlign: props.align ?? "left",
            whiteSpace: "pre",
            overflow: "visible",
          }}
        >
          {line}
        </span>
      ))}
    </div>
  );
}
