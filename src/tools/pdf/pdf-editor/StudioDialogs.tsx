import { X } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { defaultValues } from "#/lib/fields";
import {
  Button,
  ColorInput,
  ErrorNotice,
  IconButton,
  NumberInput,
  Segmented,
  Select,
  Slider,
  Spinner,
  TextInput,
  Toggle,
  useElementEffect,
} from "#/ui";
import { fields as hfFields } from "#/tools/pdf/pdf-header-footer/options";
import type { Options as HeaderOptions } from "#/tools/pdf/pdf-header-footer/options";
import { fields as watermarkFields } from "#/tools/pdf/watermark-pdf/options";
import type { Options as WatermarkOptions } from "#/tools/pdf/watermark-pdf/options";
import { fields as metaFields } from "#/tools/pdf/pdf-metadata-editor/options";
import type { Options as MetadataOptions } from "#/tools/pdf/pdf-metadata-editor/options";
import type { InfoValues, LoadedInfo } from "#/tools/pdf/pdf-metadata-editor/logic";
import { s } from "./strings";

export function DialogShell(props: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useElementEffect(
    dialog,
    (element) => {
      if (!element.open) element.showModal();
    },
    [],
  );
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!props.busy) props.onClose();
      }}
      className="m-auto max-h-[min(90dvh,46rem)] w-[min(30rem,calc(100vw-1.5rem))] overflow-hidden rounded-lg border border-line bg-surface p-0 text-ink shadow-lift backdrop:bg-black/35"
    >
      <div className="flex max-h-[min(90dvh,46rem)] flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <h2 id={titleId} className="min-w-0 truncate text-sm font-semibold text-ink">
            {props.title}
          </h2>
          <IconButton
            label={s.dialogClose}
            icon={<X aria-hidden="true" />}
            disabled={props.busy}
            onClick={props.onClose}
          />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{props.children}</div>
      </div>
    </dialog>
  );
}


export function HelpDialog(props: { onClose: () => void }) {
  const rows = [s.helpTools, s.helpUndo, s.helpDelete, s.helpPages, s.helpZoom, s.helpDeselect];
  return (
    <DialogShell title={s.helpTitle} onClose={props.onClose}>
      <ul className="flex flex-col gap-2">
        {rows.map((row) => (
          <li key={row} className="rounded-md border border-line bg-sunken/40 px-2.5 py-2 font-mono text-xs text-ink-soft">
            {row}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex justify-end">
        <Button type="button" onClick={props.onClose}>
          {s.dialogClose}
        </Button>
      </div>
    </DialogShell>
  );
}

export function HeaderFooterDialog(props: {
  onClose: () => void;
  onApply: (options: HeaderOptions) => Promise<void>;
}) {
  const [values, setValues] = useState<HeaderOptions>(() => defaultValues(hfFields));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  function patch<K extends keyof HeaderOptions>(key: K, value: HeaderOptions[K]): void {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function apply(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await props.onApply(values);
      props.onClose();
    } catch (error_) {
      setError(error_);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogShell title={s.hfTitle} onClose={props.onClose} busy={busy}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void apply();
        }}
      >
        <p className="text-xs text-ink-faint">{s.hfIntro}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <TextInput label={s.hfHeaderLeft} value={values.headerLeft} onChange={(next) => patch("headerLeft", next)} />
          <TextInput label={s.hfHeaderCenter} value={values.headerCenter} onChange={(next) => patch("headerCenter", next)} />
          <TextInput label={s.hfHeaderRight} value={values.headerRight} onChange={(next) => patch("headerRight", next)} />
          <TextInput label={s.hfFooterLeft} value={values.footerLeft} onChange={(next) => patch("footerLeft", next)} />
          <TextInput label={s.hfFooterCenter} value={values.footerCenter} onChange={(next) => patch("footerCenter", next)} />
          <TextInput label={s.hfFooterRight} value={values.footerRight} onChange={(next) => patch("footerRight", next)} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            disabled={busy}
            onClick={() => patch("footerCenter", s.hfPageTemplate)}
          >
            {s.hfPageNumbersPreset}
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <NumberInput
            label={s.hfFontSize}
            value={values.fontSize}
            min={5}
            max={48}
            step={0.5}
            unit={s.hfPointUnit}
            onChange={(next) => patch("fontSize", next)}
          />
          <NumberInput
            label={s.hfMargin}
            value={values.margin}
            min={2}
            max={60}
            step={1}
            unit={s.hfMmUnit}
            onChange={(next) => patch("margin", next)}
          />
          <NumberInput
            label={s.hfFirstNumber}
            value={values.firstNumber}
            min={0}
            max={999999}
            step={1}
            onChange={(next) => patch("firstNumber", next)}
          />
        </div>
        <Toggle label={s.hfBold} checked={values.bold} onChange={(next) => patch("bold", next)} />
        <ColorInput label={s.textColor} value={values.color} onChange={(next) => patch("color", next)} />
        {error ? <ErrorNotice error={error} /> : null}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          <p role="status" className="mr-auto flex items-center gap-2 text-xs text-ink-faint">
            {busy ? (
              <>
                <Spinner />
                {s.hfWorking}
              </>
            ) : null}
          </p>
          <Button type="button" disabled={busy} onClick={props.onClose}>
            {s.dialogCancel}
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {s.hfApply}
          </Button>
        </div>
      </form>
    </DialogShell>
  );
}

const WATERMARK_POSITIONS = [
  { value: "center", label: s.wmCenter },
  { value: "top-left", label: s.wmTopLeft },
  { value: "top-center", label: s.wmTopCenter },
  { value: "top-right", label: s.wmTopRight },
  { value: "middle-left", label: s.wmMiddleLeft },
  { value: "middle-right", label: s.wmMiddleRight },
  { value: "bottom-left", label: s.wmBottomLeft },
  { value: "bottom-center", label: s.wmBottomCenter },
  { value: "bottom-right", label: s.wmBottomRight },
] as const;

const WATERMARK_LAYOUTS = [
  { value: "single", label: s.wmSingle },
  { value: "tiled", label: s.wmTiled },
] as const;

export function WatermarkDialog(props: {
  onClose: () => void;
  onApply: (options: WatermarkOptions) => Promise<void>;
}) {
  const [values, setValues] = useState<WatermarkOptions>(() => defaultValues(watermarkFields));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  function patch<K extends keyof WatermarkOptions>(key: K, value: WatermarkOptions[K]): void {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function apply(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await props.onApply(values);
      props.onClose();
    } catch (error_) {
      setError(error_);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogShell title={s.wmTitle} onClose={props.onClose} busy={busy}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void apply();
        }}
      >
        <TextInput
          label={s.wmText}
          value={values.text}
          placeholder={s.wmPlaceholder}
          onChange={(next) => patch("text", next)}
        />
        <Segmented
          label={s.wmLayout}
          value={values.layout}
          options={WATERMARK_LAYOUTS}
          onChange={(next) => patch("layout", next)}
        />
        {values.layout === "single" ? (
          <Select
            label={s.wmPosition}
            value={values.position}
            options={WATERMARK_POSITIONS}
            onChange={(next) => patch("position", next)}
          />
        ) : null}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Slider
            label={s.wmAngle}
            value={values.angle}
            min={-90}
            max={90}
            step={5}
            unit={s.wmDegreeUnit}
            onChange={(next) => patch("angle", next)}
          />
          <Slider
            label={s.wmSize}
            value={values.fontSize}
            min={8}
            max={240}
            step={2}
            unit={s.hfPointUnit}
            onChange={(next) => patch("fontSize", next)}
          />
          <Slider
            label={s.wmOpacity}
            value={values.opacity}
            min={5}
            max={100}
            step={5}
            unit={s.wmPercentUnit}
            onChange={(next) => patch("opacity", next)}
          />
          {values.layout === "single" ? (
            <NumberInput
              label={s.wmMargin}
              value={values.margin}
              min={0}
              max={80}
              step={1}
              unit={s.hfMmUnit}
              onChange={(next) => patch("margin", next)}
            />
          ) : null}
        </div>
        <ColorInput label={s.wmColor} value={values.color} onChange={(next) => patch("color", next)} />
        <Toggle label={s.wmBold} checked={values.bold} onChange={(next) => patch("bold", next)} />
        {error ? <ErrorNotice error={error} /> : null}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          <p role="status" className="mr-auto flex items-center gap-2 text-xs text-ink-faint">
            {busy ? (
              <>
                <Spinner />
                {s.wmWorking}
              </>
            ) : null}
          </p>
          <Button type="button" disabled={busy} onClick={props.onClose}>
            {s.dialogCancel}
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {s.wmApply}
          </Button>
        </div>
      </form>
    </DialogShell>
  );
}

const INFO_FIELDS: readonly { key: keyof InfoValues; label: string; hint?: string }[] = [
  { key: "title", label: s.metaTitleField },
  { key: "author", label: s.metaAuthor },
  { key: "subject", label: s.metaSubject },
  { key: "keywords", label: s.metaKeywords },
  { key: "creator", label: s.metaCreator },
  { key: "producer", label: s.metaProducer },
  { key: "created", label: s.metaCreated, hint: s.metaDateHint },
  { key: "modified", label: s.metaModified, hint: s.metaDateHint },
];

export function MetadataDialog(props: {
  load: () => Promise<LoadedInfo>;
  onClose: () => void;
  onSave: (info: LoadedInfo, values: InfoValues, options: MetadataOptions) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [info, setInfo] = useState<LoadedInfo | null>(null);
  const [values, setValues] = useState<InfoValues | null>(null);
  const [options, setOptions] = useState<MetadataOptions>(() => defaultValues(metaFields));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useElementEffect(
    dialog,
    (element) => {
      if (!element.open) element.showModal();
      let live = true;
      void (async () => {
        try {
          const loaded = await props.load();
          if (live) {
            setInfo(loaded);
            setValues(loaded.values);
          }
        } catch (error_) {
          if (live) setError(error_);
        }
      })();
      return () => {
        live = false;
      };
    },
    [],
  );

  function patch(key: keyof InfoValues, value: string): void {
    setValues((current) => (current ? { ...current, [key]: value } : current));
  }

  async function save(): Promise<void> {
    if (busy || !info || !values) return;
    setBusy(true);
    setError(null);
    try {
      await props.onSave(info, values, options);
      props.onClose();
    } catch (error_) {
      setError(error_);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) props.onClose();
      }}
      className="m-auto max-h-[min(90dvh,46rem)] w-[min(30rem,calc(100vw-1.5rem))] overflow-hidden rounded-lg border border-line bg-surface p-0 text-ink shadow-lift backdrop:bg-black/35"
    >
      <div className="flex max-h-[min(90dvh,46rem)] flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <h2 id={titleId} className="min-w-0 truncate text-sm font-semibold text-ink">
            {s.metaTitle}
          </h2>
          <IconButton
            label={s.dialogClose}
            icon={<X aria-hidden="true" />}
            disabled={busy}
            onClick={props.onClose}
          />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {values === null ? (
            <p role="status" className="flex items-center gap-2 text-sm text-ink-soft">
              <Spinner />
              {s.metaReading}
            </p>
          ) : (
            <form
              className="flex flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              {info?.hasXmp ? <p className="text-xs text-ink-faint">{s.metaXmpNote}</p> : null}
              {INFO_FIELDS.map((field) => (
                <TextInput
                  key={field.key}
                  label={field.label}
                  value={values[field.key]}
                  hint={field.hint}
                  onChange={(next) => patch(field.key, next)}
                />
              ))}
              <Toggle
                label={s.metaRemoveXmp}
                checked={options.removeXmp}
                onChange={(next) => setOptions({ ...options, removeXmp: next })}
              />
              {error ? <ErrorNotice error={error} /> : null}
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                <p role="status" className="mr-auto flex items-center gap-2 text-xs text-ink-faint">
                  {busy ? (
                    <>
                      <Spinner />
                      {s.metaWorking}
                    </>
                  ) : null}
                </p>
                <Button type="button" disabled={busy} onClick={props.onClose}>
                  {s.dialogCancel}
                </Button>
                <Button type="submit" variant="primary" disabled={busy}>
                  {s.metaSave}
                </Button>
              </div>
            </form>
          )}
          {values === null && error ? <ErrorNotice error={error} /> : null}
        </div>
      </div>
    </dialog>
  );
}
