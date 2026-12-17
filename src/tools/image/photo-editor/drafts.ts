import { DEFAULT_FILL, DEFAULT_STROKE, DEFAULT_TEXT_COLOR, type TextWeight } from "./logic";
import { s } from "./strings";

export interface TextDraft {
  text: string;
  size: number;
  color: string;
  weight: TextWeight;
}

export interface MarkDraft {
  stroke: string;
  fill: string;
  fillEnabled: boolean;
  strokeWidth: number;
}

export interface BrushDraft {
  color: string;
  width: number;
  eraserWidth: number;
}

export const DEFAULT_TEXT_DRAFT: TextDraft = {
  text: s.textPlaceholder,
  size: 64,
  color: DEFAULT_TEXT_COLOR,
  weight: 700,
};

export const DEFAULT_MARK_DRAFT: MarkDraft = {
  stroke: DEFAULT_STROKE,
  fill: DEFAULT_FILL,
  fillEnabled: false,
  strokeWidth: 8,
};

export const DEFAULT_BRUSH_DRAFT: BrushDraft = {
  color: DEFAULT_STROKE,
  width: 12,
  eraserWidth: 24,
};
