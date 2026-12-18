import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Brush,
  Circle,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Minus,
  Square,
  Trash2,
  Type,
} from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "#/lib/cx";
import { IconButton, Pane, Select } from "#/ui";
import {
  BLEND_LABELS,
  BLEND_MODES,
  layerKindText,
  layerSummary,
  type BlendMode,
  type Layer,
  type LayerKind,
} from "./logic";
import { s } from "./strings";

const BLEND_OPTIONS: readonly { value: BlendMode; label: string }[] = BLEND_MODES.map((value) => ({
  value,
  label: BLEND_LABELS[value],
}));

function kindIcon(kind: LayerKind): ReactNode {
  switch (kind) {
    case "text":
      return <Type aria-hidden="true" className="size-3.5 shrink-0 text-ink-faint" />;
    case "rect":
      return <Square aria-hidden="true" className="size-3.5 shrink-0 text-ink-faint" />;
    case "ellipse":
      return <Circle aria-hidden="true" className="size-3.5 shrink-0 text-ink-faint" />;
    case "line":
      return <Minus aria-hidden="true" className="size-3.5 shrink-0 text-ink-faint" />;
    case "arrow":
      return <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0 text-ink-faint" />;
    case "paint":
      return <Brush aria-hidden="true" className="size-3.5 shrink-0 text-ink-faint" />;
    case "image":
      return <ImageIcon aria-hidden="true" className="size-3.5 shrink-0 text-ink-faint" />;
  }
}

export interface LayersPanelProps {
  layers: readonly Layer[];
  selected: number | null;
  onSelect: (id: number | null) => void;
  onToggleVisible: (id: number) => void;
  onReorder: (id: number, direction: -1 | 1) => void;
  onDelete: (id: number) => void;
  onSetOpacity: (id: number, opacity: number) => void;
  onSetBlend: (id: number, mode: BlendMode) => void;
}

export function LayersPanel(props: LayersPanelProps) {
  const chosen = props.layers.find((layer) => layer.id === props.selected) ?? null;
  return (
    <Pane
      title={s.layersPanelTitle}
      className="min-h-0 rounded-none! border-x-0! border-t-0! shadow-none! md:flex-1"
      flush
      bodyClassName="flex min-h-0 flex-col gap-2 overflow-y-auto p-3 md:flex-1 md:overflow-hidden"
    >
      <div className="flex min-w-0 flex-col gap-2 md:min-h-0 md:flex-1">
        {chosen ? (
          <div className="flex shrink-0 items-center gap-2">
            <Select
              label={s.blendMode}
              hideLabel
              value={chosen.blendMode}
              options={BLEND_OPTIONS}
              onChange={(mode) => props.onSetBlend(chosen.id, mode)}
              className="min-w-0 flex-1"
            />
            <div className="flex shrink-0 items-center gap-1.5">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(chosen.opacity)}
                aria-label={s.layerOpacity}
                aria-valuetext={s.layerOpacityValue(Math.round(chosen.opacity))}
                onChange={(event) => props.onSetOpacity(chosen.id, Number(event.target.value))}
                className="h-8 w-20 cursor-pointer max-sm:h-11 pointer-coarse:h-11"
              />
              <span
                aria-hidden="true"
                className="w-9 text-right font-mono text-2xs text-ink-soft tabular"
              >
                {s.layerOpacityValue(Math.round(chosen.opacity))}
              </span>
            </div>
          </div>
        ) : null}
        {props.layers.length === 0 ? (
          <p className="text-sm text-ink-soft">{s.layersEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-1 md:min-h-0 md:flex-1 md:overflow-y-auto md:pr-1">
            {props.layers.toReversed().map((layer, displayIndex) => {
              const index = props.layers.length - 1 - displayIndex;
              const kindText = layerKindText(layer);
              const summary = layerSummary(layer);
              const active = layer.id === props.selected;
              return (
                <li
                  key={layer.id}
                  className={cx(
                    "flex flex-wrap items-center gap-0.5 rounded-md border border-line bg-surface p-0.5",
                    active && "border-accent-line! bg-accent-soft!",
                  )}
                >
                  <IconButton
                    label={layer.visible ? s.layerVisible(kindText) : s.layerHidden(kindText)}
                    icon={layer.visible ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
                    aria-pressed={layer.visible}
                    onClick={() => props.onToggleVisible(layer.id)}
                  />
                  <button
                    type="button"
                    aria-pressed={active}
                    aria-label={s.selectLayer(kindText)}
                    onClick={() => props.onSelect(layer.id)}
                    className={cx(
                      "flex min-w-0 flex-1 basis-24 items-center gap-1.5 rounded px-1.5 py-1 text-left hover:bg-sunken",
                      active && "text-accent-text",
                    )}
                  >
                    {kindIcon(layer.kind)}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="w-full truncate text-[13px] font-medium">{kindText}</span>
                      {summary ? (
                        <span className="w-full truncate text-xs text-ink-faint">{summary}</span>
                      ) : null}
                    </span>
                  </button>
                  <IconButton
                    label={s.layerUp(kindText)}
                    icon={<ArrowUp aria-hidden="true" />}
                    disabled={index === props.layers.length - 1}
                    onClick={() => props.onReorder(layer.id, 1)}
                  />
                  <IconButton
                    label={s.layerDown(kindText)}
                    icon={<ArrowDown aria-hidden="true" />}
                    disabled={index === 0}
                    onClick={() => props.onReorder(layer.id, -1)}
                  />
                  <IconButton
                    label={s.deleteLayer(kindText)}
                    icon={<Trash2 aria-hidden="true" />}
                    onClick={() => props.onDelete(layer.id)}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Pane>
  );
}
