'use client';

import { useRef, useState, type CSSProperties } from 'react';
import {
  checkOutputSize,
  decodeBitmap,
  encodeCanvas,
  maxCanvasPixels,
  releaseCanvas,
  type EncodeType,
} from '@/engines/image-canvas';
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
  useToolFileTarget,
  useToolRuntime,
  useUnmount,
  type SaveAlternative,
} from '@/ui';
import { useEncodeTypes } from '@/ui/image-formats';
import {
  ImagePlacer,
  PlaceLayout,
  imageToStage,
  stageToImage,
  type Rect,
  type Size,
} from '@/ui/pdf-place';
import { clampSquare, defaultSquare, planCircle } from './logic';
import { fields } from './options';
import { s } from './strings';

type OutputFormat = 'png' | 'webp';

interface Picture {
  id: number;
  bitmap: ImageBitmap;
  name: string;
  warning: string | null;
}

const MIME: Readonly<Record<OutputFormat, EncodeType>> = {
  png: 'image/png',
  webp: 'image/webp',
};
const SCRIM = 'rgba(12, 14, 16, 0.62)';

function circleStyle(
  square: Rect,
  source: Size,
  outline: number,
  color: string,
  scale: number,
): CSSProperties {
  const style: CSSProperties = {
    left: `${(square.x / source.width) * 100}%`,
    top: `${(square.y / source.height) * 100}%`,
    width: `${(square.width / source.width) * 100}%`,
    height: `${(square.height / source.height) * 100}%`,
    boxShadow: `0 0 0 9999px ${SCRIM}`,
  };
  const ring = (Math.max(0, outline) / 100) * square.width * scale;
  if (ring > 0) {
    style.borderWidth = ring;
    style.borderStyle = 'solid';
    style.borderColor = color;
  }
  return style;
}

export default function CircleCrop() {
  const runtime = useToolRuntime();
  const { checkFile, warnFile } = useInputLimits();
  const { values, set } = useFieldValues(fields, { persist: 'hash' });
  const writable = useEncodeTypes();
  const [picture, setPicture] = useState<Picture | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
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
      const bitmap = await decodeBitmap(file, { signal: controller.signal });
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      opened.current += 1;
      setPicture({ id: opened.current, bitmap, name: file.name, warning: warnFile(file) });
      setRect(defaultSquare({ width: bitmap.width, height: bitmap.height }));
      preloadResultBar();
    } catch (error_) {
      if (!controller.signal.aborted && !isAbortError(error_)) {
        setError(error_ instanceof Error ? error_ : new Error(s.openFailed));
      }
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
  const square = clampSquare(rect ?? defaultSquare(source), source);
  const plan = planCircle(source, square, values);
  const version = [
    picture.id,
    square.x,
    square.y,
    square.width,
    values.size,
    values.outline,
    values.outlineColor,
  ].join(':');

  function clearPicture() {
    loadAbort.current?.abort();
    loadAbort.current = null;
    setLoading(false);
    setPicture(null);
    setRect(null);
    setError(null);
  }

  function resetCrop() {
    setRect(defaultSquare(source));
  }

  async function makeFile(format: OutputFormat): Promise<Blob> {
    const current = planCircle(source, square, values);
    checkOutputSize({ width: current.diameter, height: current.diameter }, maxCanvasPixels());
    const canvas = createCanvas(current.diameter, current.diameter);
    try {
      const context = context2d(canvas);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(
        bitmap,
        current.sx,
        current.sy,
        current.side,
        current.side,
        0,
        0,
        current.diameter,
        current.diameter,
      );
      // Masking with a filled circle is antialiased in every browser; a clip path is not.
      context.globalCompositeOperation = 'destination-in';
      context.beginPath();
      context.arc(current.diameter / 2, current.diameter / 2, current.diameter / 2, 0, Math.PI * 2);
      context.fill();
      context.globalCompositeOperation = 'source-over';
      if (current.ring > 0) {
        context.strokeStyle = values.outlineColor;
        context.lineWidth = current.ring;
        context.beginPath();
        context.arc(
          current.diameter / 2,
          current.diameter / 2,
          (current.diameter - current.ring) / 2,
          0,
          Math.PI * 2,
        );
        context.stroke();
      }
      return await encodeCanvas(canvas, {
        type: MIME[format],
        quality: format === 'png' ? undefined : 0.92,
      });
    } finally {
      releaseCanvas(canvas);
    }
  }

  const alternatives: SaveAlternative[] = [];
  if (writable?.includes('image/webp')) {
    alternatives.push({
      label: s.saveAsWebp,
      filename: `${s.fileName}.webp`,
      content: () => makeFile('webp'),
      failed: s.saveFailed,
    });
  }

  const header = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm font-medium text-ink">{picture.name}</span>
      </div>
      <Button variant="ghost" size="sm" onClick={clearPicture} disabled={loading}>
        {s.changeImage}
      </Button>
    </>
  );

  const stage = (
    <ImagePlacer
      bitmap={bitmap}
      label={s.sourceAlt(picture.name)}
      rect={imageToStage(square, source)}
      onChange={(next) => setRect(clampSquare(stageToImage(next, source), source))}
      ratio={1}
      lockRatio
      resizable
      handles="all"
      snapMargin={0}
      minSize={{ width: 1, height: 1 }}
      disabled={loading}
      placementAria={() =>
        s.selectionAria(
          formatNumber(square.width, 0),
          formatNumber(square.height, 0),
          formatNumber(square.x, 0),
          formatNumber(square.y, 0),
        )
      }
      renderPreview={() => null}
      renderOverlay={({ scale }) => (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute block rounded-full"
          style={circleStyle(square, source, values.outline, values.outlineColor, scale)}
        />
      )}
    />
  );

  const inspector = (
    <>
      <section className="flex flex-col gap-3">
        <h3 className="label-caps">{s.settingsTitle}</h3>
        <FieldsForm fields={fields} values={values} onChange={(key, value) => set(key, value)} />
      </section>
      <section className="flex flex-col gap-2 border-t border-line pt-3">
        <h3 className="label-caps">{s.cropTitle}</h3>
        <p className="text-xs text-ink-faint">{s.cropHint}</p>
        <p className="font-mono text-xs text-ink-soft tabular">
          {s.cropReadout(formatNumber(square.width, 0))}
        </p>
        <Button variant="secondary" size="sm" onClick={resetCrop} disabled={loading}>
          {s.resetCrop}
        </Button>
      </section>
    </>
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
          detail={s.readyDetail(formatNumber(plan.diameter, 0))}
          image={{ filename: `${s.fileName}.png`, blob: () => makeFile('png'), version }}
          alternatives={alternatives}
          next={runtime?.next}
        />
      }
    />
  );
}
