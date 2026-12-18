'use client';

import { Bold, Check, PaintBucket, Pencil, SquarePlus, Trash2 } from 'lucide-react';
import { useId } from 'react';
import { cx } from '@/lib/cx';
import { Button, IconButton, Segmented, Select } from '@/ui';
import { COVERS, HIGHLIGHTS, INKS, type HighlightColor, type Kind } from './logic';
import type { Options } from './tool-options';
import { s } from './strings';

/*
 * The bar under the tools: the style of the edit that is selected, or of the
 * next one the tool in hand will make. Every control is one from the kit, or
 * a row of native radio buttons drawn as colour swatches.
 */

const INK_NAMES = new Map<string, string>([
  ['#111111', s.black],
  ['#d92d20', s.red],
  ['#1d4ed8', s.navy],
  ['#15803d', s.forest],
  ['#f59e0b', s.amber],
  ['#ffffff', s.white],
  ['#fffbeb', s.cream],
  ['#fde68a', s.yellow],
]);
const HIGHLIGHT_NAMES: Record<HighlightColor, string> = {
  yellow: s.yellow,
  green: s.green,
  pink: s.pink,
  blue: s.blue,
};

const TEXT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64, 72];
const LINE_WIDTHS = [1, 2, 3, 4, 6, 8, 12];

/** Black or white, whichever shows on the colour: a tick on a swatch must be seen on any of them. */
function inkOn(hex: string): string {
  const channel = (at: number) => parseInt(hex.slice(at, at + 2), 16);
  const light = 0.299 * channel(1) + 0.587 * channel(3) + 0.114 * channel(5);
  return light > 150 ? '#111111' : '#ffffff';
}

interface Swatch { value: string; name: string; color: string }

/** A row of colours to pick one from, and optionally any other colour. */
function Swatches({
  label,
  value,
  choices,
  onChange,
  custom,
}: {
  label: string;
  value: string;
  choices: readonly Swatch[];
  onChange: (value: string) => void;
  /** Offers the browser's own colour picker as a last swatch. The value is then `#rrggbb`. */
  custom?: boolean;
}) {
  const name = useId();
  const listed = choices.some((choice) => choice.value === value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex min-w-0 flex-wrap items-center gap-1.5"
    >
      {choices.map((choice) => (
        <label
          key={choice.value}
          title={choice.name}
          className="relative flex size-7 cursor-pointer items-center justify-center rounded-full border border-field shadow-lift has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent pointer-coarse:size-9"
          style={{ background: choice.color }}
        >
          <input
            type="radio"
            name={name}
            value={choice.value}
            aria-label={choice.name}
            checked={choice.value === value}
            onChange={() => onChange(choice.value)}
            className="peer sr-only"
          />
          {/* The choice is a tick as well as a colour. */}
          <Check
            aria-hidden="true"
            className="hidden size-4 peer-checked:block"
            style={{ color: inkOn(choice.color) }}
          />
        </label>
      ))}
      {custom ? (
        <input
          type="color"
          value={value}
          aria-label={s.customColor(label)}
          title={s.customColor(label)}
          onChange={(event) => onChange(event.target.value.toLowerCase())}
          className={cx(
            'size-7 shrink-0 cursor-pointer rounded-md border bg-surface p-0.5 pointer-coarse:size-9',
            listed ? 'border-field' : 'border-accent outline-2 outline-accent',
          )}
        />
      ) : null}
    </div>
  );
}

const inkChoices = (colors: readonly string[]): Swatch[] =>
  colors.map((color) => ({ value: color, name: INK_NAMES.get(color) ?? color, color }));

function isHighlightColor(value: string): value is HighlightColor {
  return Object.hasOwn(HIGHLIGHTS, value);
}

const INK_CHOICES = inkChoices(INKS);
const COVER_CHOICES = inkChoices(COVERS);
const HIGHLIGHT_CHOICES: Swatch[] = Object.keys(HIGHLIGHTS)
  .filter(isHighlightColor)
  .map((key) => ({
    value: key,
    name: HIGHLIGHT_NAMES[key],
    color: HIGHLIGHTS[key],
  }));

const FONT_OPTIONS = [
  { value: 'sans', label: s.fontSans },
  { value: 'serif', label: s.fontSerif },
  { value: 'mono', label: s.fontMono },
] as const;
const SHAPE_OPTIONS = [
  { value: 'rect', label: s.shapeRect },
  { value: 'ellipse', label: s.shapeEllipse },
  { value: 'line', label: s.shapeLine },
  { value: 'arrow', label: s.shapeArrow },
] as const;

/** The listed sizes, with the one in use added when a preset or a link chose another. */
function sizeOptions(sizes: readonly number[], current: number) {
  const all = sizes.includes(current) ? sizes : [...sizes, current].toSorted((a, b) => a - b);
  return all.map((size) => ({ value: String(size), label: s.points(size) }));
}

export interface OptionsBarProps {
  /** The kind of edit the controls are for: the selected one's, or the tool's. Null for neither. */
  kind: Kind | null;
  /** The values to show: the selected edit's own, over the tool's. */
  values: Options;
  onStyle: <K extends keyof Options>(key: K, value: Options[K]) => void;
  /** The selected edit's name, when there is one. */
  selected: string | null;
  disabled: boolean;
  onAdd: () => void;
  onEditText: () => void;
  onRemove: () => void;
  className?: string;
}

export function OptionsBar(props: OptionsBarProps) {
  const outline = props.kind === 'rect' || props.kind === 'ellipse';
  const segment = props.kind === 'line' || props.kind === 'arrow';
  // A shape that exists can become its sibling, not something of another build.
  const shapes = props.selected
    ? SHAPE_OPTIONS.filter((option) =>
        outline
          ? option.value === 'rect' || option.value === 'ellipse'
          : option.value === 'line' || option.value === 'arrow',
      )
    : SHAPE_OPTIONS;
  return (
    <div
      role="group"
      aria-label={s.optionsLabel}
      data-options={props.kind ?? 'none'}
      // Under the page until there is room for it in one row: what it offers changes with every
      // selection, and above the page that would move the page under the pointer.
      className={cx(
        'order-3 flex min-h-[53px] flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-3 py-2 lg:order-2 lg:border-t-0 lg:border-b',
        props.className,
      )}
    >
      {props.selected ? (
        <p className="label-caps shrink-0" data-selected-label="">
          {props.selected}
        </p>
      ) : null}

      {props.kind === null ? (
        <>
          <p className="text-[13px] text-ink-soft touch:hidden">{s.hintSelect}</p>
          <p className="hidden text-[13px] text-ink-soft touch:block">{s.hintSelectTouch}</p>
        </>
      ) : null}

      {props.kind === 'text' ? (
        <>
          <Select
            hideLabel
            label={s.font}
            value={props.values.font}
            onChange={(next) => props.onStyle('font', next)}
            options={FONT_OPTIONS}
            className="w-32"
          />
          <Select
            hideLabel
            label={s.fontSize}
            value={String(props.values.fontSize)}
            onChange={(next) => props.onStyle('fontSize', Number(next))}
            options={sizeOptions(TEXT_SIZES, props.values.fontSize)}
            className="w-24"
          />
          <IconButton
            label={s.bold}
            icon={<Bold aria-hidden="true" />}
            variant={props.values.bold ? 'secondary' : 'ghost'}
            aria-pressed={props.values.bold}
            onClick={() => props.onStyle('bold', !props.values.bold)}
          />
          <Swatches
            custom
            label={s.textColor}
            value={props.values.textColor}
            choices={INK_CHOICES}
            onChange={(next) => props.onStyle('textColor', next)}
          />
        </>
      ) : null}

      {props.kind === 'highlight' ? (
        <Swatches
          label={s.highlightColor}
          value={props.values.highlightColor}
          choices={HIGHLIGHT_CHOICES}
          onChange={(next) => {
            if (isHighlightColor(next)) props.onStyle('highlightColor', next);
          }}
        />
      ) : null}

      {props.kind === 'ink' ? (
        <>
          <Swatches
            custom
            label={s.penColor}
            value={props.values.penColor}
            choices={INK_CHOICES}
            onChange={(next) => props.onStyle('penColor', next)}
          />
          <Select
            hideLabel
            label={s.penWidth}
            value={String(props.values.penWidth)}
            onChange={(next) => props.onStyle('penWidth', Number(next))}
            options={sizeOptions(LINE_WIDTHS, props.values.penWidth)}
            className="w-24"
          />
        </>
      ) : null}

      {outline || segment ? (
        <>
          <Segmented
            hideLabel
            label={s.shape}
            value={props.values.shape}
            onChange={(next) => props.onStyle('shape', next)}
            options={shapes}
          />
          <Swatches
            custom
            label={s.strokeColor}
            value={props.values.strokeColor}
            choices={INK_CHOICES}
            onChange={(next) => props.onStyle('strokeColor', next)}
          />
          <Select
            hideLabel
            label={s.strokeWidth}
            value={String(props.values.strokeWidth)}
            onChange={(next) => props.onStyle('strokeWidth', Number(next))}
            options={sizeOptions(LINE_WIDTHS, props.values.strokeWidth)}
            className="w-24"
          />
          {outline ? (
            <>
              <IconButton
                label={s.fill}
                icon={<PaintBucket aria-hidden="true" />}
                variant={props.values.fill ? 'secondary' : 'ghost'}
                aria-pressed={props.values.fill}
                onClick={() => props.onStyle('fill', !props.values.fill)}
              />
              {props.values.fill ? (
                <Swatches
                  custom
                  label={s.fillColor}
                  value={props.values.fillColor}
                  choices={COVER_CHOICES}
                  onChange={(next) => props.onStyle('fillColor', next)}
                />
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      {props.kind === 'whiteout' ? (
        <Swatches
          custom
          label={s.whiteoutColor}
          value={props.values.whiteoutColor}
          choices={COVER_CHOICES}
          onChange={(next) => props.onStyle('whiteoutColor', next)}
        />
      ) : null}

      {props.kind === 'redact' ? (
        <p className="text-[13px] text-ink-soft">{s.hintRedact}</p>
      ) : null}

      {props.kind === 'image' || props.kind === 'signature' ? (
        <p className="text-[13px] text-ink-soft">{s.hintPicture}</p>
      ) : null}

      <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2">
        {props.selected ? (
          <>
            {props.kind === 'text' ? (
              <Button
                size="sm"
                icon={<Pencil aria-hidden="true" />}
                disabled={props.disabled}
                onClick={props.onEditText}
              >
                {s.editText}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="danger"
              icon={<Trash2 aria-hidden="true" />}
              aria-label={s.removeItem(props.selected)}
              disabled={props.disabled}
              onClick={props.onRemove}
            >
              {s.remove}
            </Button>
          </>
        ) : props.kind === 'ink' ? (
          <p className="text-[13px] text-ink-soft">{s.hintDraw}</p>
        ) : props.kind !== null ? (
          // The same edit without a pointer: it lands mid-page, then the keyboard moves it.
          <Button
            size="sm"
            icon={<SquarePlus aria-hidden="true" />}
            disabled={props.disabled}
            onClick={props.onAdd}
          >
            {s.addToPage}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
