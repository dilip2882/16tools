'use client';

import { useRef, useState } from 'react';
import {
  checkOutputSize,
  encodeCanvas,
  maxCanvasPixels,
  releaseCanvas,
  type EncodeType,
} from '@/engines/image-canvas';
import { canvasMeasure, drawTextLines, type Measure, type TextBlock, type TextAlign } from '@/engines/image-text-layer';
import { isAbortError } from '@/lib/errors';
import { context2d, createCanvas } from '@/lib/files';
import { limitStrings } from '@/strings/limits';
import {
  Button,
  Dropzone,
  ErrorNotice,
  FieldsForm,
  LazyResultBar,
  Notice,
  preloadResultBar,
  Spinner,
  ToolLayout,
  useCleanupValue,
  useFieldValues,
  useInputLimits,
  useToolFileTarget,
  useToolRuntime,
  useUnmount,
  type SaveAlternative,
} from '@/ui';
import { useEncodeTypes } from '@/ui/image-formats';
import {
  BitmapView,
  ImagePlacer,
  PlaceLayout,
  TextPreview,
  imageToStage,
  stageToImage,
  type PlacementChange,
  type Rect,
  type Size,
} from '@/ui/pdf-place';
import {
  fileName,
  LINE_HEIGHT,
  placementForText,
  planText,
  resizedTextOptions,
  textRect,
  textStyle,
  textSummary,
  type TextPlan,
} from './logic';
import { fields, type Options } from './options';
import { s } from './strings';

type OutputFormat = 'png' | 'jpeg' | 'webp';

interface Picture {
  id: number;
  bitmap: ImageBitmap;
  name: string;
  warning: string | null;
}

interface PreviewProps {
  block: TextBlock;
  options: Options;
  scale: number;
  align: TextAlign;
}

const MIME: Readonly<Record<OutputFormat, EncodeType>> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

function TextBlockPreview(props: PreviewProps) {
  return (
    <TextPreview
      lines={props.block.lines}
      width={props.block.width * props.scale}
      fontSize={props.block.fontSize * props.scale}
      lineHeight={LINE_HEIGHT}
      align={props.align}
      style={textStyle(props.options, props.block.fontSize * props.scale)}
    />
  );
}

function layoutKey(plan: TextPlan): string {
  const bar = plan.bar ? `${plan.bar.y}:${plan.bar.height}` : 'none';
  return `${plan.width}x${plan.height}:${plan.imageY}:${bar}:${plan.box.x}:${plan.box.y}:${plan.block.width}:${plan.block.height}`;
}

export default function AddTextToImage() {
  const runtime = useToolRuntime();
  const { checkFile, warnFile } = useInputLimits();
  const { values, set, patch } = useFieldValues(fields);
  const writable = useEncodeTypes();
  const [picture, setPicture] = useState<Picture | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const loadAbort = useRef<AbortController | null>(null);
  const opened = useRef(0);

  useCleanupValue(picture, (current) => current?.bitmap.close());
  useUnmount(() => {
    loadAbort.current?.abort();
    loadAbort.current = null;
  });

  async function openFile(file: File | undefined) {
    if (!file) return;
    const refusal = checkFile(file);
    if (refusal) {
      setError(refusal);
      return;
    }
    loadAbort.current?.abort();
    const controller = new AbortController();
    loadAbort.current = controller;
    setLoading(true);
    setError(null);
    try {
      const { decodeBitmap } = await import('@/engines/image-canvas');
      controller.signal.throwIfAborted();
      const bitmap = await decodeBitmap(file, { signal: controller.signal });
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      opened.current += 1;
      setPicture({
        id: opened.current,
        bitmap,
        name: file.name,
        warning: warnFile(file),
      });
      preloadResultBar();
    } catch (error_) {
      if (!controller.signal.aborted && !isAbortError(error_)) setError(error_);
    } finally {
      if (loadAbort.current === controller) {
        loadAbort.current = null;
        setLoading(false);
      }
    }
  }

  useToolFileTarget({
    accept: runtime?.files?.accept,
    multiple: false,
    disabled: !picture,
    receive: ([file]) => {
      if (file) void openFile(file);
    },
  });

  if (!picture) {
    return (
      <ToolLayout>
        <Dropzone
          accept={runtime?.files?.accept ?? ['image/*']}
          multiple={false}
          title={s.chooseAnImage}
          disabled={loading}
          onFiles={([file]) => void openFile(file)}
        />
        {loading ? (
          <p role="status" className="flex items-center gap-2 text-sm text-ink-soft">
            <Spinner />
            {s.opening}
          </p>
        ) : null}
        {error ? <ErrorNotice error={error} /> : null}
      </ToolLayout>
    );
  }

  const bitmap = picture.bitmap;
  const source: Size = { width: bitmap.width, height: bitmap.height };
  const measure: Measure = canvasMeasure({
    family: values.font,
    bold: values.bold,
    italic: values.italic,
  });
  const plan = planText(source, values, measure);
  const block = plan.block;
  const hasText = block.lines.length > 0;
  const marginPx = (Math.min(source.width, source.height) * Math.max(0, values.margin)) / 100;
  const outputSize: Size = { width: plan.width, height: plan.height };
  const summary = textSummary(values.text);
  const alt = summary ? s.alt(summary) : s.altEmpty;

  let stageRect: Rect | null = null;
  if (values.layout === 'overlay' && hasText) {
    stageRect = imageToStage(textRect(plan), source);
  }

  function clearPicture() {
    loadAbort.current?.abort();
    loadAbort.current = null;
    setLoading(false);
    setPicture(null);
    setError(null);
  }

  function changePlacement(next: Rect, change: PlacementChange) {
    if (values.layout !== 'overlay' || !hasText || !stageRect) return;
    if (change.source === 'resize') {
      patch(
        resizedTextOptions(
          source,
          values,
          measure,
          stageToImage(stageRect, source),
          stageToImage(next, source),
        ),
      );
      return;
    }
    const topLeft = stageToImage(next, source);
    patch(placementForText(source, values, plan, { x: topLeft.x, y: topLeft.y }));
  }

  async function makeFile(format: OutputFormat): Promise<Blob> {
    const currentPlan = planText(source, values, measure);
    checkOutputSize(currentPlan, maxCanvasPixels());
    const canvas = createCanvas(currentPlan.width, currentPlan.height);
    try {
      const context = context2d(canvas);
      if (currentPlan.bar) {
        context.fillStyle = values.barColor;
        context.fillRect(0, currentPlan.bar.y, currentPlan.width, currentPlan.bar.height);
      }
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, currentPlan.imageY);
      const lines = currentPlan.block;
      drawTextLines(
        context,
        lines.lines,
        currentPlan.box,
        lines.fontSize,
        LINE_HEIGHT,
        values.align,
        textStyle(values, lines.fontSize),
      );
      return await encodeCanvas(canvas, {
        type: MIME[format],
        quality: format === 'png' ? undefined : 0.92,
      });
    } finally {
      releaseCanvas(canvas);
    }
  }

  const baseName = fileName(values);
  const alternatives: SaveAlternative[] = [
    {
      label: s.saveAsJpg,
      filename: `${baseName}.jpg`,
      content: () => makeFile('jpeg'),
      failed: s.saveFailed,
    },
  ];
  if (writable?.includes('image/webp')) {
    alternatives.push({
      label: s.saveAsWebp,
      filename: `${baseName}.webp`,
      content: () => makeFile('webp'),
      failed: s.saveFailed,
    });
  }
  const version = `${picture.id}:${layoutKey(plan)}:${JSON.stringify(values)}`;

  const overlayBackdrop = (
    <BitmapView
      bitmap={bitmap}
      label={alt}
      className="absolute inset-0 block size-full"
    />
  );
  const barBackdrop = (
    <div className="absolute inset-0">
      {plan.bar ? (
        <span
          aria-hidden="true"
          className="absolute right-0 left-0 block"
          style={{
            top: `${(plan.bar.y / plan.height) * 100}%`,
            height: `${(plan.bar.height / plan.height) * 100}%`,
            background: values.barColor,
          }}
        />
      ) : null}
      <BitmapView
        bitmap={bitmap}
        label={alt}
        className="absolute left-0 block w-full"
        style={{
          top: `${(plan.imageY / plan.height) * 100}%`,
          height: `${(source.height / plan.height) * 100}%`,
        }}
      />
    </div>
  );

  const header = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm font-medium text-ink">{picture.name}</span>
      </div>
      <Button variant="ghost" size="sm" onClick={clearPicture}>
        {s.changeImage}
      </Button>
    </>
  );

  const stage = (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ImagePlacer
        bitmap={bitmap}
        size={values.layout === 'overlay' ? null : outputSize}
        label={alt}
        backdrop={values.layout === 'overlay' ? overlayBackdrop : barBackdrop}
        header={values.layout === 'overlay' ? undefined : null}
        rect={stageRect}
        onChange={changePlacement}
        ratio={stageRect ? stageRect.width / stageRect.height : undefined}
        resizable={values.layout === 'overlay'}
        disabled={values.layout !== 'overlay'}
        snapMargin={values.layout === 'overlay' ? marginPx : 0}
        minSize={{ width: 1, height: 1 }}
        renderPreview={
          values.layout === 'overlay'
            ? ({ scale }) =>
                hasText ? (
                  <TextBlockPreview block={block} options={values} scale={scale} align={values.align} />
                ) : null
            : undefined
        }
        renderOverlay={
          values.layout === 'overlay'
            ? undefined
            : ({ scale }) =>
                hasText ? (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${(plan.box.x / plan.width) * 100}%`,
                      top: `${(plan.box.y / plan.height) * 100}%`,
                      width: `${(plan.box.width / plan.width) * 100}%`,
                    }}
                  >
                    <TextBlockPreview
                      block={block}
                      options={values}
                      scale={scale}
                      align={values.align}
                    />
                  </div>
                ) : null
        }
      />
    </div>
  );

  const inspector = (
    <section className="flex flex-col gap-3">
      <h3 className="label-caps">{s.settingsTitle}</h3>
      <FieldsForm fields={fields} values={values} onChange={(key, value) => set(key, value)} />
      {values.layout === 'overlay' ? (
        <p className="text-xs text-ink-faint">{s.placementHint}</p>
      ) : null}
    </section>
  );

  return (
    <PlaceLayout
      header={header}
      stage={stage}
      inspector={inspector}
      notices={
        error || picture.warning ? (
          <>
            {picture.warning ? (
              <Notice tone="warn" role="status" title={limitStrings.warningTitle}>
                {picture.warning}
              </Notice>
            ) : null}
            {error ? <ErrorNotice error={error} /> : null}
          </>
        ) : null
      }
      bar={
        <LazyResultBar
          region
          status="done"
          headline={s.ready}
          image={{
            filename: `${baseName}.png`,
            blob: () => makeFile('png'),
            version,
          }}
          alternatives={alternatives}
          next={runtime?.next}
        />
      }
    />
  );
}
