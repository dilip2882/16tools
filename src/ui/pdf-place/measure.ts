import { context2d, createCanvas } from "@/lib/files";
import type { Size } from "./geometry";

export interface MeasuredLine {
  width: number;
  ascent: number;
  descent: number;
}

export type TextFace = "sans" | "serif" | "mono";

const FACES: Readonly<Record<TextFace, { css: string; ascent: number; descent: number; widths: number }>> = {
  sans: {
    css: "Arial, Helvetica, sans-serif",
    ascent: 0.718,
    descent: 0.207,
    widths: 0.52,
  },
  serif: {
    css: "\"Times New Roman\", Times, serif",
    ascent: 0.683,
    descent: 0.217,
    widths: 0.48,
  },
  mono: {
    css: "\"Courier New\", Courier, monospace",
    ascent: 0.629,
    descent: 0.157,
    widths: 0.6,
  },
};

export function faceCss(face: TextFace): string {
  return FACES[face].css;
}

type ProbeContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
let probe: ProbeContext | null = null;

function measuringContext(): ProbeContext | null {
  if (probe) return probe;
  const doc: Document | undefined = globalThis.document;
  if (doc === undefined) return null;
  try {
    probe = context2d(createCanvas(1, 1));
    return probe;
  } catch {
    return null;
  }
}

/** Measures one line the way the standard PDF fonts lay it out, close enough for a preview. */
export function measureLine(
  text: string,
  sizePt: number,
  face: TextFace,
  bold: boolean,
): MeasuredLine {
  const spec = FACES[face];
  const width = (() => {
    const context = measuringContext();
    if (!context) return text.length * sizePt * spec.widths;
    context.font = `${bold ? "700" : "400"} ${sizePt}px ${spec.css}`;
    try {
      return context.measureText(text).width;
    } catch {
      return text.length * sizePt * spec.widths;
    }
  })();
  return {
    width,
    ascent: sizePt * spec.ascent,
    descent: sizePt * spec.descent,
  };
}

/** The upright bounds of a line box turned by `angle` degrees. */
export function rotatedBounds(line: MeasuredLine, angle: number): Size {
  const radians = (angle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const height = line.ascent + line.descent;
  return {
    width: line.width * cos + height * sin,
    height: line.width * sin + height * cos,
  };
}

export interface FittedLine {
  /** The size after shrinking to fit the margins, in points. */
  size: number;
  line: MeasuredLine;
  bounds: Size;
}

/** Mirrors the engine's shrink-to-fit rule for a single line. */
export function fitLine(
  text: string,
  sizePt: number,
  face: TextFace,
  bold: boolean,
  angle: number,
  view: Size,
  margin: number,
): FittedLine {
  let size = sizePt;
  let line = measureLine(text, size, face, bold);
  let bounds = rotatedBounds(line, angle);
  const scale = Math.min(
    (view.width - 2 * margin) / Math.max(bounds.width, 1e-6),
    (view.height - 2 * margin) / Math.max(bounds.height, 1e-6),
  );
  if (scale < 1) {
    size = Math.max(1, Math.floor(sizePt * scale * 100) / 100);
    line = measureLine(text, size, face, bold);
    bounds = rotatedBounds(line, angle);
  }
  return { size, line, bounds };
}
