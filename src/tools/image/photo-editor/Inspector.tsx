import {
  FlipHorizontal2,
  FlipVertical2,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { cx } from "#/lib/cx";
import {
  Button,
  ColorInput,
  IconButton,
  NumberInput,
  Pane,
  Segmented,
  Slider,
  TextInput,
  Toggle,
  buttonClass,
} from "#/ui";
import {
  ADJUSTMENT_KEYS,
  ADJUSTMENT_LABELS,
  ADJUSTMENT_RANGES,
  CROP_ASPECTS,
  FILTER_IDS,
  FILTER_LABELS,
  aspectRatioOf,
  clampCrop,
  cropWithField,
  flipDocument,
  isNeutralAdjustments,
  layerBounds,
  layerKindText,
  orientedSize,
  replaceLayer,
  rotateDocument,
  type AdjustmentKey,
  type BoxLayer,
  type CropAspect,
  type CropField,
  type LineLayer,
  type PhotoDoc,
  type Size,
  type TextLayer,
  type TextWeight,
  type ToolId,
} from "./logic";
import type { BrushDraft, MarkDraft, TextDraft } from "./drafts";
import { s } from "./strings";

const TOOL_TITLES: Record<ToolId, string> = {
  select: s.titleSelect,
  crop: s.titleCrop,
  adjust: s.titleAdjust,
  filters: s.titleFilters,
  text: s.titleText,
  rect: s.titleRect,
  ellipse: s.titleEllipse,
  arrow: s.titleArrow,
  line: s.titleLine,
  brush: s.titleBrush,
  eraser: s.titleEraser,
  layers: s.titleLayers,
};

const TOOL_HINTS: Record<ToolId, string> = {
  select: s.hintSelect,
  crop: s.hintCrop,
  adjust: s.hintAdjust,
  filters: s.hintFilters,
  text: s.hintText,
  rect: s.hintRect,
  ellipse: s.hintEllipse,
  arrow: s.hintArrow,
  line: s.hintLine,
  brush: s.hintBrush,
  eraser: s.hintEraser,
  layers: s.hintLayers,
};

const ASPECT_LABELS: Record<CropAspect, string> = {
  free: s.aspectFree,
  "1:1": s.aspectSquare,
  "4:3": s.aspectFourThree,
  "16:9": s.aspectSixteenNine,
  "9:16": s.aspectNineSixteen,
};

const ASPECT_OPTIONS = CROP_ASPECTS.map((value) => ({ value, label: ASPECT_LABELS[value] }));
const FILTER_OPTIONS = FILTER_IDS.map((value) => ({ value, label: FILTER_LABELS[value] }));

type WeightChoice = "400" | "500" | "700";

const WEIGHT_OPTIONS: readonly { value: WeightChoice; label: string }[] = [
  { value: "400", label: s.weightRegular },
  { value: "500", label: s.weightMedium },
  { value: "700", label: s.weightBold },
];

function weightChoice(weight: TextWeight): WeightChoice {
  switch (weight) {
    case 400:
      return "400";
    case 500:
      return "500";
    case 700:
      return "700";
  }
}

function weightFromChoice(choice: WeightChoice): TextWeight {
  switch (choice) {
    case "400":
      return 400;
    case "500":
      return 500;
    case "700":
      return 700;
  }
}

export interface InspectorProps {
  tool: ToolId;
  doc: PhotoDoc;
  source: Size;
  selected: number | null;
  cropAspect: CropAspect;
  textDraft: TextDraft;
  markDraft: MarkDraft;
  brushDraft: BrushDraft;
  onCropAspect: (aspect: CropAspect) => void;
  onEditDoc: (next: PhotoDoc, announce?: string, label?: string) => void;
  onSelect: (id: number | null) => void;
  onDeleteLayer: (id: number) => void;
  onClearPaint: (id: number) => void;
  onNewPaint: () => void;
  onAddText: () => void;
  onAutoEnhance: () => void;
  onTextDraft: (next: TextDraft) => void;
  onMarkDraft: (next: MarkDraft) => void;
  onBrushDraft: (next: BrushDraft) => void;
  onResetAdjust: () => void;
  onResetCrop: () => void;
  onResetFilter: () => void;
  onClearLayers: () => void;
}

export function Inspector(props: InspectorProps) {
  const doc = props.doc;
  const tool = props.tool;
  const chosen = doc.layers.find((layer) => layer.id === props.selected) ?? null;

  function editAdjustment(key: AdjustmentKey, value: number): void {
    const adjust = { ...doc.adjust };
    adjust[key] = value;
    props.onEditDoc({ ...doc, adjust });
  }

  const activeText = chosen && chosen.kind === "text" ? chosen : null;
  const activeBox =
    chosen && (chosen.kind === "rect" || chosen.kind === "ellipse") && chosen.kind === tool
      ? chosen
      : null;
  const activeLine =
    chosen && (chosen.kind === "line" || chosen.kind === "arrow") && chosen.kind === tool
      ? chosen
      : null;
  const activePaint = chosen && chosen.kind === "paint" ? chosen : null;
  const textValue: TextDraft = activeText
    ? {
        text: activeText.text,
        size: activeText.size,
        color: activeText.color,
        weight: activeText.weight,
      }
    : props.textDraft;
  const markValue: MarkDraft = activeBox
    ? {
        stroke: activeBox.stroke,
        fill: activeBox.fill ?? props.markDraft.fill,
        fillEnabled: activeBox.fill !== null,
        strokeWidth: activeBox.strokeWidth,
      }
    : activeLine
      ? { ...props.markDraft, stroke: activeLine.stroke, strokeWidth: activeLine.strokeWidth }
      : props.markDraft;

  function editText(patch: Partial<TextDraft>): void {
    const next: TextDraft = { ...textValue, ...patch };
    props.onTextDraft(next);
    if (activeText) {
      const updated: TextLayer = {
        ...activeText,
        text: next.text,
        size: next.size,
        color: next.color,
        weight: next.weight,
      };
      props.onEditDoc({ ...doc, layers: replaceLayer(doc.layers, updated) });
    }
  }

  function editMark(patch: Partial<MarkDraft>): void {
    const next: MarkDraft = { ...markValue, ...patch };
    props.onMarkDraft(next);
    if (activeBox) {
      const updated: BoxLayer = {
        ...activeBox,
        stroke: next.stroke,
        fill: next.fillEnabled ? next.fill : null,
        strokeWidth: next.strokeWidth,
      };
      props.onEditDoc({ ...doc, layers: replaceLayer(doc.layers, updated) });
    } else if (activeLine) {
      const updated: LineLayer = {
        ...activeLine,
        stroke: next.stroke,
        strokeWidth: next.strokeWidth,
      };
      props.onEditDoc({ ...doc, layers: replaceLayer(doc.layers, updated) });
    }
  }

  return (
    <Pane
      title={TOOL_TITLES[tool]}
      className="min-h-0 shrink-0 max-h-64 rounded-none! border-x-0! border-t-0! shadow-none! md:max-h-[30%]"
      bodyClassName="overflow-y-auto"
    >
      <div className="flex min-w-0 flex-col gap-4">
        <p className="text-xs leading-relaxed text-ink-faint">{TOOL_HINTS[tool]}</p>

        {tool === "select" ? (
          <div className="flex flex-col gap-3">
            {chosen ? (
              <>
                <p className="text-sm font-medium text-ink">
                  {s.selectedLayer(layerKindText(chosen))}
                </p>
                <p className="font-mono text-xs text-ink-soft tabular">
                  {s.layerPosition(
                    String(Math.round(layerBounds(chosen).x)),
                    String(Math.round(layerBounds(chosen).y)),
                  )}
                </p>
                <p className="text-xs text-ink-faint">{s.nudgeHint}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    icon={<Trash2 aria-hidden="true" />}
                    onClick={() => props.onDeleteLayer(chosen.id)}
                  >
                    {s.deleteSelected}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => props.onSelect(null)}>
                    {s.deselect}
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-sm text-ink-soft">{s.hintSelectEmpty}</p>
            )}
          </div>
        ) : null}

        {tool === "crop" ? (
          <div className="flex flex-col gap-4">
            <Segmented
              label={s.aspectLabel}
              value={props.cropAspect}
              options={ASPECT_OPTIONS}
              onChange={props.onCropAspect}
            />
            <Slider
              label={s.straighten}
              value={doc.straighten}
              min={-45}
              max={45}
              step={0.5}
              unit={s.degrees}
              onChange={(value) => props.onEditDoc({ ...doc, straighten: value })}
            />
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ["x", s.cropX, doc.crop.x],
                  ["y", s.cropY, doc.crop.y],
                  ["width", s.cropWidth, doc.crop.width],
                  ["height", s.cropHeight, doc.crop.height],
                ] as const
              ).map(([field, label, value]) => {
                const bounds = orientedSize(props.source, doc.geometry);
                const cropField: CropField = field;
                return (
                  <NumberInput
                    key={field}
                    label={label}
                    value={Math.round(value)}
                    min={field === "width" || field === "height" ? 1 : 0}
                    max={field === "width" || field === "x" ? bounds.width : bounds.height}
                    step={1}
                    unit={s.px}
                    onChange={(next) =>
                      props.onEditDoc(
                        {
                          ...doc,
                          crop: cropWithField(
                            clampCrop(doc.crop, bounds),
                            cropField,
                            next,
                            bounds,
                            aspectRatioOf(props.cropAspect),
                          ),
                        },
                        s.cropChanged,
                      )
                    }
                  />
                );
              })}
            </div>
            <div role="group" aria-label={s.rotateGroup} className="flex flex-wrap items-center gap-1">
              <IconButton
                label={s.rotateLeft}
                icon={<RotateCcw aria-hidden="true" />}
                onClick={() =>
                  props.onEditDoc(
                    rotateDocument(doc, props.source, "ccw"),
                    s.rotated,
                    s.imageRotateLeft,
                  )
                }
              />
              <IconButton
                label={s.rotateRight}
                icon={<RotateCw aria-hidden="true" />}
                onClick={() =>
                  props.onEditDoc(
                    rotateDocument(doc, props.source, "cw"),
                    s.rotated,
                    s.imageRotateRight,
                  )
                }
              />
              <IconButton
                label={s.flipH}
                icon={<FlipHorizontal2 aria-hidden="true" />}
                onClick={() =>
                  props.onEditDoc(flipDocument(doc, props.source, "h"), s.flipped, s.imageFlipH)
                }
              />
              <IconButton
                label={s.flipV}
                icon={<FlipVertical2 aria-hidden="true" />}
                onClick={() =>
                  props.onEditDoc(flipDocument(doc, props.source, "v"), s.flipped, s.imageFlipV)
                }
              />
            </div>
            <Button
              size="sm"
              icon={<RotateCcw aria-hidden="true" />}
              onClick={props.onResetCrop}
            >
              {s.resetCrop}
            </Button>
          </div>
        ) : null}

        {tool === "adjust" ? (
          <div className="flex flex-col gap-3">
            {ADJUSTMENT_KEYS.map((key) => {
              const range = ADJUSTMENT_RANGES[key];
              return (
                <div key={key} data-adjustment={key}>
                  <Slider
                    label={ADJUSTMENT_LABELS[key]}
                    value={doc.adjust[key]}
                    min={range.min}
                    max={range.max}
                    step={range.step}
                    onChange={(value) => editAdjustment(key, value)}
                  />
                </div>
              );
            })}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={props.onAutoEnhance}>
                {s.adjustAuto}
              </Button>
              <Button
                size="sm"
                disabled={isNeutralAdjustments(doc.adjust)}
                onClick={props.onResetAdjust}
              >
                {s.resetAdjust}
              </Button>
            </div>
          </div>
        ) : null}

        {tool === "filters" ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              {FILTER_OPTIONS.map((option) => {
                const active = doc.filter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => props.onEditDoc({ ...doc, filter: option.value })}
                    className={buttonClass(
                      "secondary",
                      "sm",
                      cx(
                        "justify-center",
                        active && "border-accent-line! bg-accent-soft! text-accent-text!",
                      ),
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <Button
              size="sm"
              disabled={doc.filter === "none"}
              onClick={props.onResetFilter}
            >
              {s.filterNone}
            </Button>
          </div>
        ) : null}

        {tool === "text" ? (
          <div className="flex flex-col gap-4">
            <TextInput
              label={s.textContent}
              value={textValue.text}
              placeholder={s.textPlaceholder}
              onChange={(value) => editText({ text: value })}
            />
            <Slider
              label={s.textSize}
              value={textValue.size}
              min={12}
              max={Math.max(240, textValue.size)}
              step={1}
              unit={s.px}
              onChange={(value) => editText({ size: value })}
            />
            <Segmented
              label={s.textWeight}
              value={weightChoice(textValue.weight)}
              options={WEIGHT_OPTIONS}
              onChange={(value) => editText({ weight: weightFromChoice(value) })}
            />
            <ColorInput
              label={s.textColor}
              value={textValue.color}
              onChange={(value) => editText({ color: value })}
            />
            <Button size="sm" icon={<Plus aria-hidden="true" />} onClick={props.onAddText}>
              {s.addText}
            </Button>
          </div>
        ) : null}

        {tool === "rect" || tool === "ellipse" || tool === "line" || tool === "arrow" ? (
          <div className="flex flex-col gap-4">
            <ColorInput
              label={s.strokeColor}
              value={markValue.stroke}
              onChange={(value) => editMark({ stroke: value })}
            />
            {tool === "rect" || tool === "ellipse" ? (
              <>
                <Toggle
                  label={s.fillToggle}
                  checked={markValue.fillEnabled}
                  onChange={(checked) => editMark({ fillEnabled: checked })}
                />
                {markValue.fillEnabled ? (
                  <ColorInput
                    label={s.fillColor}
                    value={markValue.fill}
                    onChange={(value) => editMark({ fill: value })}
                  />
                ) : null}
              </>
            ) : null}
            <Slider
              label={s.strokeWidth}
              value={markValue.strokeWidth}
              min={1}
              max={40}
              step={1}
              unit={s.px}
              onChange={(value) => editMark({ strokeWidth: value })}
            />
          </div>
        ) : null}

        {tool === "brush" ? (
          <div className="flex flex-col gap-4">
            <ColorInput
              label={s.brushColor}
              value={props.brushDraft.color}
              onChange={(color) => props.onBrushDraft({ ...props.brushDraft, color })}
            />
            <Slider
              label={s.brushWidth}
              value={props.brushDraft.width}
              min={1}
              max={80}
              step={1}
              unit={s.px}
              onChange={(width) => props.onBrushDraft({ ...props.brushDraft, width })}
            />
            <Button size="sm" icon={<Plus aria-hidden="true" />} onClick={props.onNewPaint}>
              {s.newPaintLayer}
            </Button>
          </div>
        ) : null}

        {tool === "eraser" ? (
          <div className="flex flex-col gap-4">
            <Slider
              label={s.eraserWidth}
              value={props.brushDraft.eraserWidth}
              min={4}
              max={100}
              step={1}
              unit={s.px}
              onChange={(eraserWidth) => props.onBrushDraft({ ...props.brushDraft, eraserWidth })}
            />
            <Button
              size="sm"
              disabled={!activePaint}
              onClick={() => activePaint && props.onClearPaint(activePaint.id)}
            >
              {s.clearPaint}
            </Button>
          </div>
        ) : null}

        {tool === "layers" ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-ink-soft">{s.layersEmpty}</p>
            <Button size="sm" disabled={doc.layers.length === 0} onClick={props.onClearLayers}>
              {s.clearLayers}
            </Button>
          </div>
        ) : null}
      </div>
    </Pane>
  );
}
