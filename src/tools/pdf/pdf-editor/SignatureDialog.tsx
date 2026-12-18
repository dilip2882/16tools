'use client';

import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ToolError } from '#/lib/errors';
import {
  Button,
  ErrorNotice,
  Segmented,
  Select,
  Slider,
  Spinner,
  TextInput,
} from '#/ui';
import {
  drawnSignature,
  prepareImage,
  typedSignature,
  type InkPadPoint,
  type PreparedPicture,
  type SignatureInk,
  type SignatureStyle,
} from './picture';
import { DialogShell } from './StudioDialogs';
import { s } from './strings';

type SignatureMode = 'draw' | 'type' | 'upload';

const MODES = [
  { value: 'draw', label: s.signatureDraw },
  { value: 'type', label: s.signatureType },
  { value: 'upload', label: s.signatureUpload },
] as const;

const STYLE_OPTIONS = [
  { value: 'script', label: s.signatureStyleScript },
  { value: 'hand', label: s.signatureStyleHand },
  { value: 'serif', label: s.signatureStyleSerif },
  { value: 'clean', label: s.signatureStyleClean },
] as const;

const INK_OPTIONS = [
  { value: 'black', label: s.signatureInkBlack },
  { value: 'navy', label: s.signatureInkNavy },
  { value: 'grey', label: s.signatureInkGrey },
] as const;

const INK_COLORS: Record<SignatureInk, string> = {
  black: '#111111',
  navy: '#1b2a6b',
  grey: '#4a4a4a',
};

const PAD_WIDTH = 800;
const PAD_HEIGHT = 320;

export function SignatureDialog(props: {
  onClose: () => void;
  onApply: (picture: PreparedPicture) => Promise<void>;
}) {
  const [mode, setMode] = useState<SignatureMode>('type');
  const [name, setName] = useState('');
  const [style, setStyle] = useState<SignatureStyle>('script');
  const [ink, setInk] = useState<SignatureInk>('black');
  const [thickness, setThickness] = useState(3);
  const [hasInk, setHasInk] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const pad = useRef<HTMLCanvasElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const strokes = useRef<InkPadPoint[][]>([]);
  const active = useRef<number | null>(null);

  function pointOf(event: { clientX: number; clientY: number }): InkPadPoint {
    const canvas = pad.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function contextOf(): CanvasRenderingContext2D | null {
    return pad.current?.getContext('2d') ?? null;
  }

  function drawSegment(from: InkPadPoint, to: InkPadPoint): void {
    const context = contextOf();
    if (!context) return;
    context.strokeStyle = INK_COLORS[ink];
    context.lineWidth = 1 + 1.5 * thickness;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(from.x * PAD_WIDTH, from.y * PAD_HEIGHT);
    context.lineTo(to.x * PAD_WIDTH, to.y * PAD_HEIGHT);
    context.stroke();
  }

  function drawDot(point: InkPadPoint): void {
    const context = contextOf();
    if (!context) return;
    context.fillStyle = INK_COLORS[ink];
    context.beginPath();
    context.arc(
      point.x * PAD_WIDTH,
      point.y * PAD_HEIGHT,
      (1 + 1.5 * thickness) / 2,
      0,
      Math.PI * 2,
    );
    context.fill();
  }

  function down(event: ReactPointerEvent<HTMLCanvasElement>): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser does not track cannot be captured; drawing still works.
    }
    const point = pointOf(event);
    strokes.current.push([point]);
    active.current = strokes.current.length - 1;
    setHasInk(true);
    drawDot(point);
  }

  function move(event: ReactPointerEvent<HTMLCanvasElement>): void {
    const index = active.current;
    if (index === null) return;
    const stroke = strokes.current[index];
    if (!stroke) return;
    const point = pointOf(event);
    const last = stroke.at(-1);
    if (last) drawSegment(last, point);
    stroke.push(point);
  }

  function up(): void {
    active.current = null;
  }

  function clearPad(): void {
    const canvas = pad.current;
    const context = contextOf();
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    strokes.current = [];
    active.current = null;
    setHasInk(false);
  }

  function changeMode(next: SignatureMode): void {
    setMode(next);
    if (next !== 'draw') clearPad();
  }

  async function apply(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      let picture: PreparedPicture;
      if (mode === 'type') {
        picture = await typedSignature(name, style, ink);
      } else if (mode === 'draw') {
        picture = await drawnSignature(strokes.current, ink, thickness);
      } else {
        if (!file) throw new ToolError(s.signatureNoImage);
        picture = await prepareImage(file);
      }
      await props.onApply(picture);
      props.onClose();
    } catch (error_) {
      setError(error_);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogShell title={s.signatureTitle} onClose={props.onClose} busy={busy}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void apply();
        }}
      >
        <p className="text-xs text-ink-faint">{s.signatureIntro}</p>
        <Segmented
          label={s.signatureMode}
          value={mode}
          options={MODES}
          onChange={changeMode}
        />
        {mode === 'type' ? (
          <>
            <TextInput
              label={s.signatureName}
              value={name}
              placeholder={s.signatureNamePlaceholder}
              onChange={setName}
            />
            <Select
              label={s.signatureStyle}
              value={style}
              options={STYLE_OPTIONS}
              onChange={setStyle}
            />
          </>
        ) : null}
        {mode === 'draw' ? (
          <>
            <canvas
              ref={pad}
              width={PAD_WIDTH}
              height={PAD_HEIGHT}
              aria-label={s.signaturePadLabel}
              className="block h-auto w-full touch-none rounded-md border border-line bg-white"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onLostPointerCapture={up}
            />
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-ink-faint">{s.signatureDrawHint}</p>
              <Button type="button" size="sm" disabled={!hasInk || busy} onClick={clearPad}>
                {s.signatureClear}
              </Button>
            </div>
          </>
        ) : null}
        {mode === 'upload' ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => imageInput.current?.click()}
            >
              {s.signatureChooseImage}
            </Button>
            {file ? (
              <span className="min-w-0 truncate text-xs text-ink-soft">{file.name}</span>
            ) : null}
            <input
              ref={imageInput}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label={s.signatureChooseImage}
              tabIndex={-1}
              onChange={(event) => {
                const next = event.target.files?.[0] ?? null;
                event.target.value = '';
                setFile(next);
              }}
            />
          </div>
        ) : null}
        {mode !== 'upload' ? (
          <Segmented label={s.signatureInk} value={ink} options={INK_OPTIONS} onChange={setInk} />
        ) : null}
        {mode === 'draw' ? (
          <Slider
            label={s.signatureThickness}
            value={thickness}
            min={1}
            max={8}
            step={1}
            onChange={setThickness}
          />
        ) : null}
        {error ? <ErrorNotice error={error} /> : null}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          <p role="status" className="mr-auto flex items-center gap-2 text-xs text-ink-faint">
            {busy ? (
              <>
                <Spinner />
                {s.signatureWorking}
              </>
            ) : null}
          </p>
          <Button type="button" disabled={busy} onClick={props.onClose}>
            {s.dialogCancel}
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {s.signatureAdd}
          </Button>
        </div>
      </form>
    </DialogShell>
  );
}
