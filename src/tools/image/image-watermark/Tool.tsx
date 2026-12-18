'use client';

import { useRef, useState } from 'react';
import {
  canvasMeasure,
  rotatedBounds,
  type Measure,
  type Size,
  type TextBlock,
} from '@/engines/image-text-layer';
import { isAbortError, ToolError } from '@/lib/errors';
import { formatBytes, clamp } from '@/lib/format';
import type { OutputFile } from '@/lib/files';
import type { DecodedImage } from '@/engines/image-canvas';
import { code } from '@/lib/strings';
import { limitStrings } from '@/strings/limits';
import {
  Button,
  Dropzone,
  ErrorNotice,
  FieldsForm,
  LazyResultBar,
  Notice,
  preloadResultBar,
  ToolLayout,
  useCleanupValue,
  useFieldValues,
  useInputLimits,
  useRunShortcut,
  useToolRuntime,
  useUnmount,
} from '@/ui';
import { useWritableFormat, WritableFormatNotice } from '@/ui/image-formats';
import {
  BitmapView,
  ImagePlacer,
  PlaceLayout,
  TextPreview,
  fractionsForTopLeft,
  resizeFactor,
  stageToImage,
  type PlacementChange,
  type Rect,
} from '@/ui/pdf-place';
import {
  LINE_HEIGHT,
  logoStamp,
  stampCenters,
  stampRect,
  textStamp,
  textStampStyle,
} from './logic';
import { fields as allFields, type Options } from './options';
import { s } from './strings';

const TYPE_OF = { same: null, png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' } as const;
const PREFERRED: readonly string[] = [];
const ZIP_NAME = code`watermarked-images.zip`;
const MAX_LOGO_BYTES = 20 * 1024 * 1024;
const MAX_LOGO_PIXELS = 4096 * 4096;
const MOST_TILES_PREVIEW = 200;
const MIN_SIZE = 1;
const MAX_SIZE = 60;

interface Entry {
  id: number;
  file: File;
}

interface Intake {
  refused: string[];
  warnings: string[];
}

interface Progress {
  fraction: number | null;
  label: string;
}

interface Saved {
  outputs: OutputFile[];
  count: number;
}

interface Logo {
  name: string;
  image: DecodedImage;
}

interface Preview {
  id: number;
  bitmap: ImageBitmap;
  width: number;
  height: number;
}

interface StampGeometry {
  block: TextBlock | null;
  size: Size;
  bounds: Size;
}

interface StampFaceProps {
  geometry: StampGeometry;
  logo: ImageBitmap | null;
  options: Options;
  scale: number;
}

interface IntakeNoticesProps {
  intake: Intake | null;
}

interface EditorProps {
  fields: typeof allFields;
}

function stampGeometry(
  values: Options,
  image: Size,
  logoSize: Size | null,
  measure: Measure | null,
): StampGeometry | null {
  try {
    if (values.stamp === 'logo') {
      if (!logoSize) return null;
      const size = logoStamp(image, logoSize, values);
      return { block: null, size, bounds: rotatedBounds(size, values.rotation) };
    }
    if (!measure) return null;
    const block = textStamp(image, values, measure);
    const size = { width: block.width, height: block.height };
    return { block, size, bounds: rotatedBounds(size, values.rotation) };
  } catch {
    return null;
  }
}

function StampFace(props: StampFaceProps) {
  if (props.options.stamp === 'logo') {
    return props.logo ? (
      <BitmapView bitmap={props.logo} label={s.logoTitle} className="block size-full" />
    ) : null;
  }
  if (!props.geometry.block) return null;
  const block = props.geometry.block;
  return (
    <TextPreview
      lines={block.lines}
      width={block.width * props.scale}
      fontSize={block.fontSize * props.scale}
      lineHeight={LINE_HEIGHT}
      align="center"
      style={textStampStyle(props.options, block.fontSize * props.scale)}
    />
  );
}

function IntakeNotices(props: IntakeNoticesProps) {
  if (!props.intake) return null;
  return (
    <>
      {props.intake.refused.length > 0 ? (
        <Notice
          tone="danger"
          role="alert"
          title={limitStrings.refusedTitle(props.intake.refused.length)}
        >
          <ul className="flex flex-col gap-0.5">
            {props.intake.refused.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {props.intake.warnings.length > 0 ? (
        <Notice tone="warn" role="status" title={limitStrings.warningTitle}>
          <ul className="flex flex-col gap-0.5">
            {props.intake.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
    </>
  );
}

export default function ImageWatermark() {
  const format = useWritableFormat(allFields, 'format', TYPE_OF, PREFERRED);
  if (!format.fields) return null;
  return (
    <div className="space-y-4">
      <WritableFormatNotice format={format} />
      <WatermarkEditor fields={format.fields} />
    </div>
  );
}

function WatermarkEditor(props: EditorProps) {
  const fields = props.fields;
  const runtime = useToolRuntime();
  const { admit } = useInputLimits();
  const accept = runtime?.files?.accept ?? [];
  const { values, set, patch } = useFieldValues(fields);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [intake, setIntake] = useState<Intake | null>(null);
  const [logo, setLogo] = useState<Logo | null>(null);
  const [logoError, setLogoError] = useState<unknown>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [problem, setProblem] = useState<Error | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [startedWithFocus, setStartedWithFocus] = useState(false);
  const sequence = useRef(0);
  const previewAbort = useRef<AbortController | null>(null);
  const logoAbort = useRef<AbortController | null>(null);
  const job = useRef<AbortController | null>(null);

  useCleanupValue(logo, (current) => current?.image.close());
  useCleanupValue(preview, (current) => current?.bitmap.close());
  useUnmount(() => {
    previewAbort.current?.abort();
    previewAbort.current = null;
    logoAbort.current?.abort();
    logoAbort.current = null;
    job.current?.abort();
  });

  async function loadPreview(file: File, id: number) {
    previewAbort.current?.abort();
    const controller = new AbortController();
    previewAbort.current = controller;
    setPreviewError(null);
    try {
      const { decodeBitmap } = await import('@/engines/image-canvas');
      controller.signal.throwIfAborted();
      const bitmap = await decodeBitmap(file, { signal: controller.signal });
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      setPreview({ id, bitmap, width: bitmap.width, height: bitmap.height });
      preloadResultBar();
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) setPreviewError(error);
    } finally {
      if (previewAbort.current === controller) previewAbort.current = null;
    }
  }

  function addFiles(files: File[]) {
    if (files.length === 0) return;
    const admitted = admit(files, {
      count: entries.length,
      bytes: entries.reduce((sum, entry) => sum + entry.file.size, 0),
    });
    setIntake(
      admitted.refused.length > 0 || admitted.warnings.length > 0
        ? { refused: admitted.refused, warnings: admitted.warnings }
        : null,
    );
    if (admitted.accepted.length === 0) return;
    const incoming: Entry[] = admitted.accepted.map((file) => {
      sequence.current += 1;
      return { id: sequence.current, file };
    });
    const first = incoming[0];
    const wasEmpty = entries.length === 0;
    setEntries((current) => [...current, ...incoming]);
    if (wasEmpty && first) void loadPreview(first.file, first.id);
    preloadResultBar();
  }

  function removeEntry(id: number) {
    const remaining = entries.filter((entry) => entry.id !== id);
    setEntries(remaining);
    if (preview?.id === id) {
      previewAbort.current?.abort();
      previewAbort.current = null;
      setPreview(null);
      setPreviewError(null);
      const first = remaining[0];
      if (first) void loadPreview(first.file, first.id);
    }
  }

  async function chooseLogo(files: File[]) {
    const file = files[0];
    if (!file) return;
    logoAbort.current?.abort();
    const controller = new AbortController();
    logoAbort.current = controller;
    try {
      if (file.size > MAX_LOGO_BYTES) {
        throw new ToolError(s.logoTooLarge(formatBytes(MAX_LOGO_BYTES)));
      }
      const { decodeImage } = await import('@/engines/image-canvas');
      controller.signal.throwIfAborted();
      const image = await decodeImage(file, {
        maxPixels: MAX_LOGO_PIXELS,
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        image.close();
        return;
      }
      setLogo({ name: file.name, image });
      setLogoError(null);
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) setLogoError(error);
    } finally {
      if (logoAbort.current === controller) logoAbort.current = null;
    }
  }

  function removeLogo() {
    logoAbort.current?.abort();
    logoAbort.current = null;
    setLogo(null);
  }

  function edited() {
    setSaved(null);
    setProblem(null);
  }

  function cancel() {
    job.current?.abort();
    job.current = null;
    setProgress(null);
  }

  async function run() {
    const total = entries.length;
    if (total === 0 || progress !== null) return;
    const controller = new AbortController();
    job.current = controller;
    setSaved(null);
    setProblem(null);
    const outputs: OutputFile[] = [];
    let count = 0;
    try {
      const { watermarkFile } = await import('./stamp');
      for (const [index, entry] of entries.entries()) {
        controller.signal.throwIfAborted();
        setProgress({ fraction: index / total, label: s.decoding });
        const output = await watermarkFile(
          entry.file,
          values,
          logo ? logo.image.bitmap : null,
          controller.signal,
          (fraction, label) => {
            if (controller.signal.aborted) return;
            setProgress({
              fraction: fraction === null ? null : (index + fraction) / total,
              label: label ?? s.drawing,
            });
          },
        );
        if (controller.signal.aborted) return;
        outputs.push(output);
        count += 1;
      }
      setSaved({ outputs, count });
      preloadResultBar();
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) {
        if (outputs.length > 0) setSaved({ outputs, count });
        setProblem(error instanceof Error ? error : new Error(s.failed));
      }
    } finally {
      if (job.current === controller) {
        job.current = null;
        setProgress(null);
      }
    }
  }

  const running = progress !== null;
  const canRun = entries.length > 0 && !running;
  const runKeys = useRunShortcut(
    canRun
      ? () => {
          setStartedWithFocus(false);
          void run();
        }
      : undefined,
  );

  if (entries.length === 0) {
    return (
      <ToolLayout>
        <Dropzone accept={accept} multiple onFiles={addFiles} title={s.dropTitle} />
        <IntakeNotices intake={intake} />
        {previewError ? <ErrorNotice error={previewError} /> : null}
      </ToolLayout>
    );
  }

  const previewEntry = entries[0];
  const imageSize: Size | null = preview
    ? { width: preview.width, height: preview.height }
    : null;
  const logoSize: Size | null = logo
    ? { width: logo.image.width, height: logo.image.height }
    : null;
  const measure: Measure | null =
    preview && values.stamp === 'text'
      ? canvasMeasure({ family: values.font, bold: values.bold })
      : null;
  const geometry = preview && imageSize ? stampGeometry(values, imageSize, logoSize, measure) : null;
  const tile = values.placement === 'tile';
  const stageRect: Rect | null =
    imageSize && geometry && !tile ? stampRect(imageSize, geometry.size, values) : null;
  const centers =
    imageSize && geometry && tile ? stampCenters(imageSize, geometry.size, values) : null;
  const logoBitmap = logo ? logo.image.bitmap : null;

  function changePlacement(next: Rect, change: PlacementChange) {
    if (!imageSize || !geometry || !stageRect || tile) return;
    const nextTopLeft = stageToImage(next, imageSize);
    const changes: Partial<Options> = {};
    let nextGeometry = geometry;
    if (change.source === 'resize') {
      const size = clamp(values.size * resizeFactor(next, stageRect), MIN_SIZE, MAX_SIZE);
      const candidate = stampGeometry({ ...values, size }, imageSize, logoSize, measure);
      changes.size = size;
      if (candidate) nextGeometry = candidate;
    }
    const shares = fractionsForTopLeft(imageSize, nextGeometry.bounds, {
      x: nextTopLeft.x,
      y: nextTopLeft.y,
    });
    patch({ ...changes, placement: 'custom', x: shares.x, y: shares.y });
    edited();
  }

  const showBar = running || saved !== null;
  const outputs = saved?.outputs ?? [];
  const headerHint = tile ? <p className="text-xs text-ink-faint">{s.tileHint}</p> : undefined;

  const header = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm font-medium text-ink">
          {previewEntry?.file.name ?? ''}
        </span>
        {entries.length > 1 ? (
          <span className="shrink-0 font-mono text-2xs text-ink-faint tabular">
            {s.fileCount(entries.length)}
          </span>
        ) : null}
      </div>
    </>
  );

  const stage = (
    <ImagePlacer
      bitmap={preview?.bitmap ?? null}
      label={s.previewAlt}
      header={headerHint}
      rect={tile ? null : stageRect}
      onChange={changePlacement}
      ratio={stageRect ? stageRect.width / stageRect.height : undefined}
      resizable={!tile}
      disabled={tile || running}
      snapMargin={0}
      minSize={{ width: 1, height: 1 }}
      renderPreview={
        tile
          ? undefined
          : ({ scale }) =>
              geometry ? (
                <span
                  className="absolute top-1/2 left-1/2 block"
                  style={{
                    width: `${(geometry.size.width / geometry.bounds.width) * 100}%`,
                    height: `${(geometry.size.height / geometry.bounds.height) * 100}%`,
                    opacity: Math.min(1, Math.max(0, values.opacity / 100)),
                    transform: `translate(-50%, -50%) rotate(${values.rotation}deg)`,
                  }}
                >
                  <StampFace geometry={geometry} logo={logoBitmap} options={values} scale={scale} />
                </span>
              ) : null
      }
      renderOverlay={
        tile
          ? ({ scale }) => {
              if (!centers || !geometry || !imageSize || !preview) return null;
              return (
                <>
                  {centers.slice(0, MOST_TILES_PREVIEW).map((center, index) => (
                    <span
                      key={`${index}-${center.x}`}
                      className="absolute block"
                      style={{
                        left: `${(center.x / imageSize.width) * 100}%`,
                        top: `${(center.y / imageSize.height) * 100}%`,
                        width: geometry.size.width * scale,
                        height: geometry.size.height * scale,
                        opacity: Math.min(1, Math.max(0, values.opacity / 100)),
                        transform: `translate(-50%, -50%) rotate(${values.rotation}deg)`,
                      }}
                    >
                      <StampFace
                        geometry={geometry}
                        logo={logoBitmap}
                        options={values}
                        scale={scale}
                      />
                    </span>
                  ))}
                </>
              );
            }
          : undefined
      }
    />
  );

  const inspector = (
    <>
      {values.stamp === 'logo' ? (
        <section className="flex flex-col gap-2">
          <h3 className="label-caps">{s.logoTitle}</h3>
          <p className="text-xs text-ink-faint">{s.logoHint}</p>
          {logo ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 truncate text-xs text-ink">
                {s.logoReady(logo.name, logo.image.width, logo.image.height)}
              </p>
              <Button variant="secondary" size="sm" onClick={removeLogo} disabled={running}>
                {s.removeLogo}
              </Button>
            </div>
          ) : null}
          <Dropzone
            compact
            paste={false}
            multiple={false}
            accept={['image/*']}
            title={s.chooseLogo}
            disabled={running}
            onFiles={(files) => void chooseLogo(files)}
          />
          {logoError ? <ErrorNotice error={logoError} /> : null}
        </section>
      ) : null}
      <section className="flex flex-col gap-3">
        <h3 className="label-caps">{s.settingsTitle}</h3>
        <FieldsForm
          fields={fields}
          values={values}
          onChange={(key, value) => {
            set(key, value);
            edited();
          }}
        />
        <p className="text-xs text-ink-faint">{s.batchNote}</p>
      </section>
      <section className="flex flex-col gap-2 border-t border-line pt-3">
        <Dropzone
          accept={accept}
          multiple
          compact
          title={s.addMore}
          disabled={running}
          onFiles={addFiles}
        />
        {entries.length > 1 ? (
          <ul className="flex flex-col gap-1">
            {entries.map((entry) => (
              <li key={entry.id} className="flex min-w-0 items-center gap-1">
                <span className="min-w-0 flex-1 truncate text-xs text-ink-soft">
                  {entry.file.name}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={s.removeFile(entry.file.name)}
                  disabled={running}
                  onClick={() => removeEntry(entry.id)}
                >
                  {s.remove}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </>
  );

  return (
    <PlaceLayout
      header={header}
      stage={stage}
      inspector={inspector}
      notices={
        <>
          <IntakeNotices intake={intake} />
          {previewError ? <ErrorNotice error={previewError} /> : null}
          {problem ? <ErrorNotice error={problem} /> : null}
        </>
      }
      bar={
        showBar ? (
          <LazyResultBar
            region
            status={running ? 'working' : 'done'}
            headline={saved ? s.done(saved.count) : s.action}
            detail={saved ? s.doneDetail : undefined}
            outputs={outputs}
            zipName={ZIP_NAME}
            progress={progress?.fraction ?? null}
            progressLabel={progress?.label}
            onCancel={cancel}
            onRunAgain={
              canRun
                ? () => {
                    setStartedWithFocus(false);
                    void run();
                  }
                : undefined
            }
            runAgainLabel={s.action}
            runShortcut={runKeys}
            takeFocus={startedWithFocus}
            next={runtime?.next}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="lg"
              disabled={!canRun}
              aria-keyshortcuts="Control+Enter Meta+Enter"
              onClick={(event) => {
                setStartedWithFocus(document.activeElement === event.currentTarget);
                void run();
              }}
            >
              {s.action}
            </Button>
          </div>
        )
      }
    />
  );
}
