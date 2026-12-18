'use client';

import { useRef, useState } from 'react';
import {
  checkOutputSize,
  decodeBitmap,
  encodeCanvas,
  maxCanvasPixels,
  releaseCanvas,
  type EncodeType,
} from '@/engines/image-canvas';
import { canvasMeasure, drawTextLines } from '@/engines/image-text-layer';
import { isAbortError } from '@/lib/errors';
import { context2d, createCanvas } from '@/lib/files';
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
  LINE_HEIGHT,
  memeStyle,
  placementForSlot,
  planMeme,
  resizedSlot,
  slotChanges,
  slotChoice,
  slotRect,
  type MemeBox,
} from './logic';
import { fields, type MemeSlot, type Options } from './options';
import { s } from './strings';

type OutputFormat = 'png' | 'jpeg' | 'webp';

interface Picture {
  id: number;
  bitmap: ImageBitmap;
  name: string;
  warning: string | null;
}

interface BoxPreviewProps {
  box: MemeBox;
  options: Options;
  scale: number;
}

const MIME: Readonly<Record<OutputFormat, EncodeType>> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

function slotLabel(slot: MemeSlot): string {
  switch (slot) {
    case 'top':
      return s.top;
    case 'middle':
      return s.middle;
    case 'bottom':
      return s.bottom;
  }
}

function BoxPreview(props: BoxPreviewProps) {
  const block = props.box.block;
  return (
    <TextPreview
      lines={block.lines}
      width={block.width * props.scale}
      fontSize={block.fontSize * props.scale}
      lineHeight={LINE_HEIGHT}
      align="center"
      style={memeStyle(props.options, block.fontSize * props.scale)}
    />
  );
}

export default function MemeGenerator() {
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
  const measure = canvasMeasure({ family: values.font, bold: values.font !== 'display' });
  const boxes = planMeme(source, values, measure);
  const activeSlot = values.slot;
  const activeBox = boxes.find((box) => box.slot === activeSlot) ?? null;
  const activeRect = activeBox ? imageToStage(slotRect(activeBox), source) : null;
  const marginPx = (Math.min(source.width, source.height) * Math.max(0, values.margin)) / 100;
  const alt = s.alt(values.top.trim(), values.bottom.trim());
  const baseName = code`meme`;

  function clearPicture() {
    loadAbort.current?.abort();
    loadAbort.current = null;
    setLoading(false);
    setPicture(null);
    setError(null);
  }

  function changePlacement(next: Rect, change: PlacementChange) {
    if (!activeBox) return;
    const nextImage = stageToImage(next, source);
    if (change.source === 'resize') {
      const sizing = resizedSlot(source, values, measure, activeSlot, slotRect(activeBox), nextImage);
      patch(
        slotChanges(activeSlot, {
          x: Math.round(sizing.x),
          y: Math.round(sizing.y),
          size: Math.round(sizing.size * 2) / 2,
        }),
      );
      return;
    }
    const size = slotChoice(values, activeSlot).size;
    const point = placementForSlot(source, values, activeBox.block, {
      x: nextImage.x,
      y: nextImage.y,
    });
    patch(slotChanges(activeSlot, { x: Math.round(point.x), y: Math.round(point.y), size }));
  }

  async function makeFile(format: OutputFormat): Promise<Blob> {
    const currentBoxes = planMeme(source, values, measure);
    checkOutputSize(source, maxCanvasPixels());
    const canvas = createCanvas(source.width, source.height);
    try {
      const context = context2d(canvas);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0);
      for (const box of currentBoxes) {
        const block = box.block;
        drawTextLines(
          context,
          block.lines,
          box.box,
          block.fontSize,
          LINE_HEIGHT,
          'center',
          memeStyle(values, block.fontSize),
        );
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
      label: s.saveAsPng,
      filename: `${baseName}.png`,
      content: () => makeFile('png'),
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
  const version = `${picture.id}:${JSON.stringify(values)}`;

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
        label={alt}
        rect={activeRect}
        onChange={changePlacement}
        ratio={activeRect ? activeRect.width / activeRect.height : undefined}
        resizable={activeBox !== null}
        disabled={activeBox === null}
        snapMargin={marginPx}
        minSize={{ width: 1, height: 1 }}
        renderPreview={() => null}
        renderInteractive={({ scale }) => (
          <>
            {boxes.map((box) => {
              const imageRect = slotRect(box);
              const place = {
                left: `${(imageRect.x / source.width) * 100}%`,
                top: `${(imageRect.y / source.height) * 100}%`,
                width: `${(imageRect.width / source.width) * 100}%`,
                height: `${(imageRect.height / source.height) * 100}%`,
              };
              if (box.slot === activeSlot) {
                return (
                  <span
                    key={box.slot}
                    aria-hidden="true"
                    className="pointer-events-none absolute block"
                    style={place}
                  >
                    <BoxPreview box={box} options={values} scale={scale} />
                  </span>
                );
              }
              return (
                <button
                  key={box.slot}
                  type="button"
                  aria-label={s.selectBox(slotLabel(box.slot))}
                  onClick={() => set('slot', box.slot)}
                  className="pointer-events-auto absolute block cursor-pointer rounded-xs border border-transparent p-0 hover:border-accent-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  style={place}
                >
                  <BoxPreview box={box} options={values} scale={scale} />
                </button>
              );
            })}
          </>
        )}
      />
    </div>
  );

  const inspector = (
    <section className="flex flex-col gap-3">
      <h3 className="label-caps">{s.settingsTitle}</h3>
      <FieldsForm fields={fields} values={values} onChange={(key, value) => set(key, value)} />
      <p className="text-xs text-ink-faint">{s.placementHint}</p>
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
            filename: `${baseName}.jpg`,
            blob: () => makeFile('jpeg'),
            version,
          }}
          alternatives={alternatives}
          next={runtime?.next}
        />
      }
    />
  );
}
