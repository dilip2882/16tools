'use client';

import { useRef, useState } from 'react';
import {
  decodeBitmap,
  decodeImage,
  encodeCanvas,
  LARGE_CANVAS_PIXELS,
  maxCanvasPixels,
  releaseCanvas,
  type DecodedImage,
  type EncodeType,
} from '@/engines/image-canvas';
import { withRotation } from '@/engines/image-text-layer';
import { isAbortError } from '@/lib/errors';
import { context2d, createCanvas } from '@/lib/files';
import { formatNumber } from '@/lib/format';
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
  useToolRuntime,
  useUnmount,
  type SaveAlternative,
} from '@/ui';
import { useEncodeTypes } from '@/ui/image-formats';
import {
  BitmapView,
  ImagePlacer,
  PlaceLayout,
  type PlacementChange,
  type Rect,
  type Size,
} from '@/ui/pdf-place';
import {
  compositeOperation,
  FILE_NAME,
  overlayBox,
  overlayPlacement,
  overlayStageRect,
  planOverlay,
  resizedOverlay,
  type Blend,
} from './logic';
import { BLEND_LABELS, fields } from './options';
import { s } from './strings';

type OutputFormat = 'png' | 'jpeg' | 'webp';

interface BasePicture {
  id: number;
  bitmap: ImageBitmap;
  name: string;
  warning: string | null;
}

interface TopPicture {
  id: number;
  name: string;
  image: DecodedImage;
}

const MIME: Readonly<Record<OutputFormat, EncodeType>> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

const EXPLAIN: Record<Blend, string> = {
  normal: s.explainNormal,
  multiply: s.explainMultiply,
  screen: s.explainScreen,
  overlay: s.explainOverlay,
  darken: s.explainDarken,
  lighten: s.explainLighten,
  'color-dodge': s.explainColorDodge,
  'color-burn': s.explainColorBurn,
  'hard-light': s.explainHardLight,
  'soft-light': s.explainSoftLight,
  difference: s.explainDifference,
  exclusion: s.explainExclusion,
  hue: s.explainHue,
  saturation: s.explainSaturation,
  color: s.explainColor,
  luminosity: s.explainLuminosity,
};

export default function ImageOverlay() {
  const runtime = useToolRuntime();
  const { checkFile, warnFile } = useInputLimits();
  const { values, set, patch } = useFieldValues(fields, { persist: 'hash' });
  const writable = useEncodeTypes();
  const [base, setBase] = useState<BasePicture | null>(null);
  const [topImage, setTopImage] = useState<TopPicture | null>(null);
  const [baseLoading, setBaseLoading] = useState(false);
  const [topLoading, setTopLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [topError, setTopError] = useState<unknown>(null);
  const baseAbort = useRef<AbortController | null>(null);
  const topAbort = useRef<AbortController | null>(null);
  const openedBase = useRef(0);
  const openedTop = useRef(0);

  useCleanupValue(base, (current) => current?.bitmap.close());
  useCleanupValue(topImage, (current) => current?.image.close());
  useUnmount(() => {
    baseAbort.current?.abort();
    baseAbort.current = null;
    topAbort.current?.abort();
    topAbort.current = null;
  });

  async function openBase(file: File | undefined) {
    if (!file) return;
    const refusal = checkFile(file);
    if (refusal) {
      setError(refusal);
      return;
    }
    baseAbort.current?.abort();
    const controller = new AbortController();
    baseAbort.current = controller;
    setBaseLoading(true);
    setError(null);
    try {
      controller.signal.throwIfAborted();
      const bitmap = await decodeBitmap(file, { signal: controller.signal });
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      openedBase.current += 1;
      setBase({
        id: openedBase.current,
        bitmap,
        name: file.name,
        warning: warnFile(file),
      });
      preloadResultBar();
    } catch (error_) {
      if (!controller.signal.aborted && !isAbortError(error_)) setError(error_);
    } finally {
      if (baseAbort.current === controller) {
        baseAbort.current = null;
        setBaseLoading(false);
      }
    }
  }

  async function chooseTop(files: File[]) {
    const file = files[0];
    if (!file) return;
    const refusal = checkFile(file);
    if (refusal) {
      setTopError(refusal);
      return;
    }
    topAbort.current?.abort();
    const controller = new AbortController();
    topAbort.current = controller;
    setTopLoading(true);
    try {
      controller.signal.throwIfAborted();
      const image = await decodeImage(file, {
        maxPixels: LARGE_CANVAS_PIXELS,
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        image.close();
        return;
      }
      openedTop.current += 1;
      setTopImage({ id: openedTop.current, name: file.name, image });
      setTopError(null);
    } catch (error_) {
      if (!controller.signal.aborted && !isAbortError(error_)) setTopError(error_);
    } finally {
      if (topAbort.current === controller) {
        topAbort.current = null;
        setTopLoading(false);
      }
    }
  }

  function clearBase() {
    baseAbort.current?.abort();
    baseAbort.current = null;
    setBaseLoading(false);
    setBase(null);
    setError(null);
  }

  function removeTop() {
    topAbort.current?.abort();
    topAbort.current = null;
    setTopLoading(false);
    setTopImage(null);
    setTopError(null);
  }

  if (!base) {
    return (
      <ToolLayout>
        <Dropzone
          accept={runtime?.files?.accept ?? ['image/*']}
          multiple={false}
          title={s.chooseBase}
          hint={s.baseHint}
          disabled={baseLoading}
          onFiles={([file]) => void openBase(file)}
        />
        {baseLoading ? (
          <p role="status" className="flex items-center gap-2 text-sm text-ink-soft">
            <Spinner />
            {s.opening}
          </p>
        ) : null}
        {error ? <ErrorNotice error={error} /> : null}
      </ToolLayout>
    );
  }

  const baseSize: Size = { width: base.bitmap.width, height: base.bitmap.height };
  const baseBitmap = base.bitmap;
  const topSize: Size | null = topImage
    ? { width: topImage.image.width, height: topImage.image.height }
    : null;
  const box = topSize ? overlayBox(baseSize, topSize, values) : null;
  const rect: Rect | null = topSize ? overlayStageRect(baseSize, topSize, values) : null;
  const plan = planOverlay(baseSize, topSize, values, maxCanvasPixels());
  const alt = s.alt(BLEND_LABELS[values.blend], formatNumber(values.opacity, 0));
  const loaded = !topLoading;

  function changePlacement(next: Rect, change: PlacementChange) {
    if (!topSize || !rect) return;
    if (change.source === 'resize') {
      patch(resizedOverlay(baseSize, topSize, values, rect, next));
      return;
    }
    patch(overlayPlacement(baseSize, topSize, values, next));
  }

  async function makeFile(format: OutputFormat): Promise<Blob> {
    const currentPlan = planOverlay(baseSize, topSize, values, maxCanvasPixels());
    const canvas = createCanvas(currentPlan.width, currentPlan.height);
    try {
      const context = context2d(canvas);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(baseBitmap, 0, 0, currentPlan.width, currentPlan.height);
      const place = currentPlan.top;
      if (topImage && place && values.opacity > 0) {
        context.save();
        context.globalAlpha = Math.min(1, Math.max(0, values.opacity / 100));
        context.globalCompositeOperation = compositeOperation(values.blend);
        withRotation(context, { x: place.centerX, y: place.centerY }, place.rotation, () => {
          context.drawImage(
            topImage.image.bitmap,
            -place.width / 2,
            -place.height / 2,
            place.width,
            place.height,
          );
        });
        context.restore();
      }
      return await encodeCanvas(canvas, {
        type: MIME[format],
        quality: format === 'png' ? undefined : 0.92,
      });
    } finally {
      releaseCanvas(canvas);
    }
  }

  const alternatives: SaveAlternative[] = [
    {
      label: s.saveAsJpg,
      filename: `${FILE_NAME}.jpg`,
      content: () => makeFile('jpeg'),
      failed: s.saveFailed,
    },
  ];
  if (writable?.includes('image/webp')) {
    alternatives.push({
      label: s.saveAsWebp,
      filename: `${FILE_NAME}.webp`,
      content: () => makeFile('webp'),
      failed: s.saveFailed,
    });
  }
  const version = `${base.id}:${topImage?.id ?? 0}:${plan.width}x${plan.height}:${JSON.stringify(values)}`;

  const header = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm font-medium text-ink">{base.name}</span>
      </div>
      <Button variant="ghost" size="sm" onClick={clearBase} disabled={baseLoading}>
        {s.changeBase}
      </Button>
    </>
  );

  const stage = (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ImagePlacer
        bitmap={base.bitmap}
        label={alt}
        rect={rect}
        onChange={changePlacement}
        ratio={rect ? rect.width / rect.height : undefined}
        resizable={topImage !== null}
        disabled={topImage === null}
        snapMargin={0}
        minSize={{ width: 1, height: 1 }}
        renderPreview={
          topImage && box
            ? () => (
                <span
                  className="absolute top-1/2 left-1/2 block"
                  style={{
                    width: `${(box.width / box.bounds.width) * 100}%`,
                    height: `${(box.height / box.bounds.height) * 100}%`,
                    opacity: Math.min(1, Math.max(0, values.opacity / 100)),
                    mixBlendMode: values.blend,
                    transform: `translate(-50%, -50%) rotate(${box.rotation}deg)`,
                  }}
                >
                  <BitmapView
                    bitmap={topImage.image.bitmap}
                    label={s.topTitle}
                    className="block size-full"
                  />
                </span>
              )
            : undefined
        }
      />
    </div>
  );

  const inspector = (
    <>
      <section className="flex flex-col gap-3">
        <h3 className="label-caps">{s.topTitle}</h3>
        <p className="text-xs text-ink-faint">{s.topHint}</p>
        {topImage ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 truncate text-xs text-ink">
              {s.topReady(topImage.name, topImage.image.width, topImage.image.height)}
            </p>
            <Button variant="secondary" size="sm" onClick={removeTop} disabled={topLoading}>
              {s.removeTop}
            </Button>
          </div>
        ) : null}
        <Dropzone
          compact
          paste={false}
          multiple={false}
          accept={['image/*']}
          title={topImage ? s.replaceTop : s.chooseTop}
          disabled={topLoading}
          onFiles={(files) => void chooseTop(files)}
        />
        {topLoading ? (
          <p role="status" className="flex items-center gap-2 text-xs text-ink-soft">
            <Spinner />
            {s.opening}
          </p>
        ) : null}
        {topError ? <ErrorNotice error={topError} /> : null}
      </section>
      <section className="flex flex-col gap-3 border-t border-line pt-3">
        <h3 className="label-caps">{s.settingsTitle}</h3>
        <FieldsForm fields={fields} values={values} onChange={(key, value) => set(key, value)} />
        <Notice role="status">{topImage ? EXPLAIN[values.blend] : s.noTopYet}</Notice>
        {plan.scale < 1 ? (
          <Notice role="status">{s.scaledDown(plan.width, plan.height)}</Notice>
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
        error || base.warning ? (
          <>
            {base.warning ? (
              <Notice tone="warn" role="status" title={limitStrings.warningTitle}>
                {base.warning}
              </Notice>
            ) : null}
            {error ? <ErrorNotice error={error} /> : null}
          </>
        ) : null
      }
      bar={
        loaded ? (
          <LazyResultBar
            region
            status="done"
            headline={s.ready}
            image={{
              filename: `${FILE_NAME}.png`,
              blob: () => makeFile('png'),
              version,
            }}
            alternatives={alternatives}
            next={runtime?.next}
          />
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm text-ink-soft">
            <Spinner />
            {s.opening}
          </p>
        )
      }
    />
  );
}
