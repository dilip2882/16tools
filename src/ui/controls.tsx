'use client';

import { ChevronDown, Diff } from 'lucide-react';
import {
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cx } from '@/lib/cx';
import { numberText, parseNumberText } from '@/lib/number-text';
import { useFieldIds } from './hooks';
import { useSlidingThumb } from './sliding-thumb';
import { s } from '@/strings/ui/controls';

/* ------------------------------------------------------------------------ */
/* Label + control wrapper                                                   */
/* ------------------------------------------------------------------------ */

export interface FieldShellProps {
  label: string;
  /** Id of the control the label points at. */
  htmlFor: string;
  hint?: string;
  hintId?: string;
  error?: string;
  errorId?: string;
  /** Extra content on the label row, right-aligned (a unit, a counter). */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Lays out a label, its control, and an optional hint or error. */
function omit<T extends NonNullable<unknown>, K extends keyof T>(object: T, ...keys: K[]): Omit<T, K> {
  const copy = { ...object };
  for (const key of keys) Reflect.deleteProperty(copy, key);
  return copy;
}

export function FieldShell(props: FieldShellProps) {
  return (
    <div className={cx('flex min-w-0 flex-col gap-1.5', props.className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={props.htmlFor} className="text-[13px] font-medium text-ink">
          {props.label}
        </label>
        {props.aside ? <span className="text-xs text-ink-faint tabular">{props.aside}</span> : null}
      </div>
      {props.children}
      <FieldNote hint={props.hint} hintId={props.hintId} error={props.error} errorId={props.errorId} />
    </div>
  );
}

/** The error, or else the hint, under a control: what its aria-describedby points at. */
function FieldNote({
  hint,
  hintId,
  error,
  errorId,
  className,
}: Pick<FieldShellProps, 'hint' | 'hintId' | 'error' | 'errorId'> & { className?: string }) {
  if (error) {
    return (
      <p id={errorId} className={cx('text-xs text-danger', className)}>
        {error}
      </p>
    );
  }
  if (hint) {
    return (
      <p id={hintId} className={cx('text-xs text-ink-faint', className)}>
        {hint}
      </p>
    );
  }
  return null;
}

const CONTROL =
  'w-full rounded-md border border-field bg-surface text-ink inset-shadow-well placeholder:text-ink-faint shade hover:border-ink-soft disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger';
// 16px on phones stops iOS zooming the page when a field takes focus.
const CONTROL_TEXT = 'text-base sm:text-sm';
// A field is 44 px tall under a finger, on a touch screen and on a narrow one.
const CONTROL_HEIGHT = 'h-9 max-sm:h-11 pointer-coarse:h-11';

/* ------------------------------------------------------------------------ */
/* Text input                                                                */
/* ------------------------------------------------------------------------ */

export type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  /** Monospace with spellcheck and autocorrect off: code, keys, patterns. */
  mono?: boolean;
  /** Text shown inside the field on the right, e.g. a unit. */
  suffix?: string;
  /** Hide the visible label (it stays available to assistive technology). */
  hideLabel?: boolean;
  ref?: Ref<HTMLInputElement>;
};

export function TextInput(props: TextInputProps) {
  const rest = omit(
    props,
    'label',
    'value',
    'onChange',
    'hint',
    'error',
    'mono',
    'suffix',
    'hideLabel',
    'className',
    'id',
  );
  const { id, hintId, errorId } = useFieldIds(props.id);
  const input = (
    <div className="relative">
      <input
        id={id}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        aria-label={props.hideLabel ? props.label : undefined}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? errorId : props.hint ? hintId : undefined}
        spellCheck={props.mono ? false : undefined}
        autoCapitalize={props.mono ? 'off' : undefined}
        autoCorrect={props.mono ? 'off' : undefined}
        autoComplete="off"
        className={cx(
          CONTROL,
          CONTROL_TEXT,
          CONTROL_HEIGHT,
          'px-3',
          props.mono && 'font-mono',
          props.suffix && 'pr-12',
        )}
        {...rest}
      />
      {props.suffix ? (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-ink-faint">
          {props.suffix}
        </span>
      ) : null}
    </div>
  );
  // Only the label is hidden: an error or hint is still shown and described.
  if (props.hideLabel) {
    return (
      <div className={props.className}>
        {input}
        <FieldNote
          hint={props.hint}
          hintId={hintId}
          error={props.error}
          errorId={errorId}
          className="mt-1.5"
        />
      </div>
    );
  }
  return (
    <FieldShell
      label={props.label}
      htmlFor={id}
      hint={props.hint}
      hintId={hintId}
      error={props.error}
      errorId={errorId}
      className={props.className}
    >
      {input}
    </FieldShell>
  );
}

/* ------------------------------------------------------------------------ */
/* Number input                                                              */
/* ------------------------------------------------------------------------ */

export interface NumberInputProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

/**
 * A numeric field that tolerates half-typed values ("1.", "-", "") without
 * fighting the cursor. `onChange` fires only with finite numbers. What is
 * typed is read by `parseNumberText` (src/lib/number-text.ts), so "250,000"
 * and "1.234,5" mean what the visitor means. Text that is not a number stays
 * in the field with a message while it is being edited, rather than being
 * thrown away; leaving the field shows the value in use, with the visitor's
 * decimal sign (`numberText`), so that editing it reads back the same.
 *
 * Every number field brings up the decimal keypad. A field that takes
 * negative values gets a sign button on touch screens, whose keypads have no
 * minus key on some phones.
 */
export function NumberInput(props: NumberInputProps) {
  const { id, hintId, errorId } = useFieldIds(props.id);
  const [draft, setDraft] = useState<{ text: string; from: number; invalid: boolean } | null>(null);
  // Show what was typed until the value changes from somewhere else.
  const shown = draft && draft.from === props.value ? draft : null;
  const text = shown ? shown.text : numberText(props.value);
  const signed = props.min === undefined || props.min < 0;

  const outOfRange =
    (props.min !== undefined && props.value < props.min) || (props.max !== undefined && props.value > props.max)
      ? props.min !== undefined && props.max !== undefined
        ? s.rangeBetween(props.min, props.max)
        : props.min !== undefined
          ? s.rangeAtLeast(props.min)
          : s.rangeAtMost(props.max ?? 0)
      : undefined;
  const message = props.error ?? (shown?.invalid ? s.notANumber : outOfRange);

  function take(next: string) {
    const parsed = parseNumberText(next);
    if (parsed.kind === 'number') {
      setDraft({ text: next, from: parsed.value, invalid: false });
      props.onChange(parsed.value);
    } else {
      setDraft({ text: next, from: props.value, invalid: parsed.kind === 'invalid' });
    }
  }

  return (
    <FieldShell
      label={props.label}
      htmlFor={id}
      hint={props.hint}
      hintId={hintId}
      error={message}
      errorId={errorId}
      className={props.className}
    >
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={text}
          disabled={props.disabled}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? errorId : props.hint ? hintId : undefined}
          onChange={(event) => take(event.target.value)}
          // Leaving the field shows the value in use, as the tool reads it.
          onBlur={() => setDraft(null)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            const delta =
              (props.step ?? 1) * (event.shiftKey ? 10 : 1) * (event.key === 'ArrowUp' ? 1 : -1);
            let next = Number((props.value + delta).toFixed(10));
            if (props.min !== undefined) next = Math.max(props.min, next);
            if (props.max !== undefined) next = Math.min(props.max, next);
            setDraft(null);
            props.onChange(next);
          }}
          className={cx(
            CONTROL,
            CONTROL_TEXT,
            CONTROL_HEIGHT,
            'px-3 font-mono tabular',
            props.unit && 'pr-14',
            signed && 'pointer-coarse:pl-11',
          )}
        />
        {signed ? (
          <button
            type="button"
            aria-label={s.toggleSign}
            aria-controls={id}
            disabled={props.disabled}
            // Keeps the focus, and the keyboard, in the field.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const current = text.trim();
              take(
                /^[-\u2212]/.test(current) ? current.slice(1) : `-${current.replace(/^\+/, '')}`,
              );
            }}
            // Shown only on a touch screen, where the field is 44 px tall: it fills that height.
            className="absolute inset-y-0 left-0 hidden w-11 items-center justify-center rounded-md text-ink-faint hover:text-ink disabled:opacity-50 pointer-coarse:flex"
          >
            <Diff aria-hidden="true" className="size-4" />
          </button>
        ) : null}
        {props.unit ? (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-ink-faint">
            {props.unit}
          </span>
        ) : null}
      </div>
    </FieldShell>
  );
}

/* ------------------------------------------------------------------------ */
/* Text area                                                                 */
/* ------------------------------------------------------------------------ */

export type TextAreaProps = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'onChange' | 'value'
> & {
  /** Accessible name. Rendered visibly unless `hideLabel` is set. */
  label: string;
  value: string;
  onChange?: (value: string) => void;
  hideLabel?: boolean;
  mono?: boolean;
  hint?: string;
  /** Remove the border and radius so the area can fill a <Pane>. */
  bare?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
};

export function TextArea(props: TextAreaProps) {
  const mono = props.mono ?? true;
  const rows = props.rows ?? 10;
  const onChange = props.onChange;
  const rest = omit(
    props,
    'label',
    'value',
    'onChange',
    'hideLabel',
    'mono',
    'hint',
    'bare',
    'className',
    'id',
    'rows',
  );
  const { id, hintId } = useFieldIds(props.id);
  const area = (
    <textarea
      id={id}
      value={props.value}
      rows={rows}
      onChange={onChange ? (event) => onChange(event.target.value) : undefined}
      aria-label={props.hideLabel ? props.label : undefined}
      aria-describedby={props.hint ? hintId : undefined}
      spellCheck={mono ? false : undefined}
      autoCapitalize={mono ? 'off' : undefined}
      autoCorrect={mono ? 'off' : undefined}
      autoComplete="off"
      className={cx(
        'block w-full scrollbar-slim text-ink placeholder:text-ink-faint',
        CONTROL_TEXT,
        mono ? 'font-mono leading-relaxed sm:text-[13px]' : 'leading-relaxed',
        props.bare
          ? 'resize-none bg-transparent p-3 focus-visible:-outline-offset-2'
          : cx(CONTROL, 'resize-y px-3 py-2.5'),
        props.hideLabel && !props.hint && props.className,
      )}
      {...rest}
    />
  );
  // Only the label is hidden. With a hint to show, the area and the hint share
  // a wrapper that takes the layout classes; without one, the markup is the
  // bare area it has always been.
  if (props.hideLabel) {
    return props.hint ? (
      <div className={cx('flex min-w-0 flex-col', props.className)}>
        {area}
        <FieldNote hint={props.hint} hintId={hintId} className="mt-1.5" />
      </div>
    ) : (
      area
    );
  }
  return (
    <FieldShell
      label={props.label}
      htmlFor={id}
      hint={props.hint}
      hintId={hintId}
      className={props.className}
    >
      {area}
    </FieldShell>
  );
}

/* ------------------------------------------------------------------------ */
/* Select                                                                    */
/* ------------------------------------------------------------------------ */

export type SelectProps<V extends string> = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'onChange' | 'value'
> & {
  label: string;
  value: V;
  onChange: (value: V) => void;
  options: readonly { value: V; label: string; disabled?: boolean }[];
  hint?: string;
  hideLabel?: boolean;
};

export function Select<V extends string>(props: SelectProps<V>) {
  const rest = omit(
    props,
    'label',
    'value',
    'onChange',
    'options',
    'hint',
    'hideLabel',
    'className',
    'id',
  );
  const { id, hintId } = useFieldIds(props.id);
  const select = (
    <div className="relative">
      <select
        id={id}
        value={props.value}
        onChange={(event) => {
          const choice = props.options.find((option) => option.value === event.target.value);
          if (choice) props.onChange(choice.value);
        }}
        aria-label={props.hideLabel ? props.label : undefined}
        aria-describedby={props.hint ? hintId : undefined}
        className={cx(CONTROL, CONTROL_TEXT, CONTROL_HEIGHT, 'appearance-none truncate pr-9 pl-3')}
        {...rest}
      >
        {props.options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-ink-faint"
      />
    </div>
  );
  if (props.hideLabel) {
    return (
      <div className={props.className}>
        {select}
        <FieldNote hint={props.hint} hintId={hintId} className="mt-1.5" />
      </div>
    );
  }
  return (
    <FieldShell
      label={props.label}
      htmlFor={id}
      hint={props.hint}
      hintId={hintId}
      className={props.className}
    >
      {select}
    </FieldShell>
  );
}

/* ------------------------------------------------------------------------ */
/* Segmented control (single choice)                                         */
/* ------------------------------------------------------------------------ */

export interface SegmentedProps<V extends string> {
  label: string;
  value: V;
  onChange: (value: V) => void;
  options: readonly { value: V; label: string; disabled?: boolean }[];
  hint?: string;
  hideLabel?: boolean;
  className?: string;
}

/** A row of mutually exclusive choices, built on native radio buttons. */
export function Segmented<V extends string>(props: SegmentedProps<V>) {
  const { id, hintId } = useFieldIds();
  const choices = useSlidingThumb<HTMLDivElement>(props.value);
  return (
    <fieldset
      className={cx('flex min-w-0 flex-col gap-1.5 max-sm:w-full', props.className)}
      aria-describedby={props.hint ? hintId : undefined}
    >
      <legend className={cx('mb-1.5 text-[13px] font-medium text-ink', props.hideLabel && 'sr-only')}>
        {props.label}
      </legend>
      <div
        ref={choices}
        className="relative isolate inline-flex w-full max-w-full flex-wrap rounded-md border border-field bg-sunken p-0.5 inset-shadow-well sm:w-auto sm:self-start"
      >
        {props.options.map((option) => (
          <label
            key={option.value}
            data-choice={option.value}
            className="relative flex flex-auto items-center justify-center rounded-[5px] px-2.5 py-1.5 text-center text-[13px] font-medium text-ink-soft shade hover:text-ink has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent has-disabled:cursor-not-allowed has-disabled:opacity-60 max-sm:min-h-11 sm:flex-initial pointer-coarse:min-h-11"
          >
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={option.value === props.value}
              disabled={option.disabled}
              onChange={() => props.onChange(option.value)}
              className="peer sr-only"
            />
            {/* The highlight. It belongs to the chosen label and, when the choice
                changes, travels there from the label that had it (useSlidingThumb). */}
            <span
              aria-hidden="true"
              data-thumb
              className="absolute inset-0 hidden rounded-[5px] bg-surface shadow-lift inset-shadow-lit peer-checked:block"
            />
            <span className="relative z-10 text-balance">{option.label}</span>
          </label>
        ))}
      </div>
      {props.hint ? (
        <p id={hintId} className="text-xs text-ink-faint">
          {props.hint}
        </p>
      ) : null}
    </fieldset>
  );
}

/* ------------------------------------------------------------------------ */
/* Toggle (switch)                                                           */
/* ------------------------------------------------------------------------ */

export interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
  disabled?: boolean;
  className?: string;
}

export function Toggle(props: ToggleProps) {
  const { id, hintId } = useFieldIds();
  return (
    <div className={cx('flex min-w-0 flex-col gap-1', props.className)}>
      <label
        htmlFor={id}
        className={cx(
          'flex min-h-9 items-center gap-2.5 text-[13px] font-medium text-ink max-sm:min-h-11 pointer-coarse:min-h-11',
          props.disabled && 'cursor-not-allowed opacity-50',
        )}
      >
        <span className="relative inline-flex h-5 w-9 shrink-0">
          <input
            id={id}
            type="checkbox"
            role="switch"
            checked={props.checked}
            aria-checked={props.checked}
            disabled={props.disabled}
            aria-describedby={props.hint ? hintId : undefined}
            onChange={(event) => props.onChange(event.target.checked)}
            className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-full bg-field inset-shadow-well shade checked:bg-accent focus-visible:outline-offset-2 disabled:cursor-not-allowed"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-lift glide peer-checked:translate-x-4"
          />
        </span>
        <span className="min-w-0">{props.label}</span>
      </label>
      {props.hint ? (
        <p id={hintId} className="pl-[2.875rem] text-xs text-ink-faint">
          {props.hint}
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Slider                                                                    */
/* ------------------------------------------------------------------------ */

export interface SliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  hint?: string;
  className?: string;
}

export function Slider(props: SliderProps) {
  const step = props.step ?? 1;
  const { id, hintId } = useFieldIds();
  return (
    <FieldShell
      label={props.label}
      htmlFor={id}
      hint={props.hint}
      hintId={hintId}
      className={props.className}
      aside={
        <output htmlFor={id} className="font-mono text-ink-soft">
          {props.value}
          {props.unit ? ` ${props.unit}` : ''}
        </output>
      }
    >
      <input
        id={id}
        type="range"
        min={props.min}
        max={props.max}
        step={step}
        value={props.value}
        aria-describedby={props.hint ? hintId : undefined}
        aria-valuetext={props.unit ? `${props.value} ${props.unit}` : undefined}
        onChange={(event) => props.onChange(Number(event.target.value))}
        className="h-9 w-full cursor-pointer max-sm:h-11 pointer-coarse:h-11"
      />
    </FieldShell>
  );
}

/* ------------------------------------------------------------------------ */
/* Color input                                                               */
/* ------------------------------------------------------------------------ */

export interface ColorInputProps {
  label: string;
  /** `#rrggbb` */
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  className?: string;
}

export function ColorInput({ label, value, onChange, hint, className }: ColorInputProps) {
  const { id, hintId } = useFieldIds();
  const [draft, setDraft] = useState<{ text: string; from: string } | null>(null);
  const text = draft && draft.from === value ? draft.text : value;
  return (
    <FieldShell label={label} htmlFor={id} hint={hint} hintId={hintId} className={className}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          aria-label={s.colorPicker(label)}
          onChange={(event) => {
            setDraft(null);
            onChange(event.target.value.toLowerCase());
          }}
          className="size-9 shrink-0 cursor-pointer rounded-md border border-field bg-surface p-0.5 max-sm:size-11 pointer-coarse:size-11"
        />
        <input
          id={id}
          value={text}
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
          aria-describedby={hint ? hintId : undefined}
          onChange={(event) => {
            const next = event.target.value.trim();
            if (/^#[0-9a-f]{6}$/i.test(next)) {
              setDraft(null);
              onChange(next.toLowerCase());
            } else {
              setDraft({ text: next, from: value });
            }
          }}
          onBlur={() => setDraft(null)}
          className={cx(CONTROL, CONTROL_TEXT, CONTROL_HEIGHT, 'min-w-0 px-3 font-mono')}
        />
      </div>
    </FieldShell>
  );
}
