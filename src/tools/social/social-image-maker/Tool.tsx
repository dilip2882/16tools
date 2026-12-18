'use client';

import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ImagePlus,
  Redo2,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { decodeBitmap } from '@/engines/image-canvas';
import { cx } from '@/lib/cx';
import { zipFiles } from '@/lib/download';
import { isAbortError } from '@/lib/errors';
import {
  canvasToBlob,
  context2d,
  createCanvas,
  releaseCanvas,
  type OutputFile,
} from '@/lib/files';
import { clamp } from '@/lib/format';
import { limitStrings } from '@/strings/limits';
import {
  Button,
  ColorInput,
  Dropzone,
  ErrorNotice,
  IconButton,
  Notice,
  NumberInput,
  ResultBar,
  Segmented,
  Select,
  Slider,
  Spinner,
  TextArea,
  Toggle,
  useCanvasDraw,
  useCleanupValue,
  useDocumentEvent,
  useFieldValues,
  useInputLimits,
  useToolFileTarget,
  useToolRuntime,
  useUnmount,
  type SaveAlternative,
} from '@/ui';
import { useEncodeTypes } from '@/ui/image-formats';
import {
  PlaceLayout,
  PlacementStage,
  imageToStage,
  stageToImage,
  type PlacementChange,
  type Rect,
  type Size,
  type StageItem,
} from '@/ui/pdf-place';
import {
  LAYOUTS,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  addImageElement,
  addShapeElement,
  addTextElement,
  applyLayout,
  changeDocSize,
  docFromOptions,
  parseDoc,
  placeElement,
  removeElement,
  reorderElement,
  resizeElementTo,
  scaleDoc,
  serializeDoc,
  setElementHidden,
  updateElement,
  type Background,
  type DesignDoc,
  type DesignElement,
  type ElementFit,
  type ElementUpdate,
  type LayoutId,
  type LayoutSpec,
  type ReorderDirection,
  type ShapeKind,
  type TextAlign,
  type TextFont,
} from './document';
import {
  fileNameFor,
  isFixedSize,
  MAX_SIDE,
  MIN_SIDE,
  resolveSize,
  SIZES,
  weakestContrast,
  ZIP_NAME,
  type SizeId,
  type SizePreset,
} from './logic';
import { fields, sizeOptions, type Options } from './options';
import { paintDocument, textFrame } from './render';
import { s } from './strings';

type OutputFormat = 'png' | 'jpeg' | 'webp';

interface PhotoAsset {
  id: number;
  bitmap: ImageBitmap;
  name: string;
  warning: string | null;
}

interface HistoryState {
  past: DesignDoc[];
  future: DesignDoc[];
}

interface LastCommit {
  key: string;
  at: number;
}

interface StageCanvasProps {
  doc: DesignDoc;
  photo: ImageBitmap | null;
  images: Readonly<Record<string, ImageBitmap>>;
  scale: number;
  label: string;
}

interface GuideOverlayProps {
  size: SizePreset;
}

interface LayoutPreviewProps {
  spec: LayoutSpec;
}

interface LayoutsStripProps {
  onApply: (id: LayoutId) => void;
}

interface LayerListProps {
  elements: readonly DesignElement[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onHide: (element: DesignElement, hidden: boolean) => void;
  onDelete: (id: string) => void;
  onReorder: (id: string, direction: ReorderDirection) => void;
}

const IMAGE_ACCEPT = ['image/*'] as const;
const MIME: Readonly<Record<OutputFormat, string>> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};
const FORMAT_NAME: Readonly<Record<OutputFormat, string>> = {
  png: 'PNG',
  jpeg: 'JPG',
  webp: 'WebP',
};
const SIZE_CHOICES: readonly { value: string; label: string }[] = Object.entries(sizeOptions).map(
  ([value, label]) => ({ value, label }),
);
const FONT_CHOICES: readonly { value: TextFont; label: string }[] = [
  { value: 'sans', label: s.sans },
  { value: 'serif', label: s.serif },
  { value: 'mono', label: s.mono },
  { value: 'display', label: s.fontDisplay },
  { value: 'handwriting', label: s.fontHandwriting },
];
const ALIGN_CHOICES: readonly { value: TextAlign; label: string }[] = [
  { value: 'left', label: s.left },
  { value: 'center', label: s.center },
  { value: 'right', label: s.right },
];
const WEIGHT_CHOICES: readonly { value: 'normal' | 'bold'; label: string }[] = [
  { value: 'normal', label: s.normal },
  { value: 'bold', label: s.bold },
];
const FIT_CHOICES: readonly { value: ElementFit; label: string }[] = [
  { value: 'cover', label: s.cover },
  { value: 'contain', label: s.contain },
  { value: 'stretch', label: s.stretch },
];
const SHAPE_CHOICES: readonly { value: ShapeKind; label: string }[] = [
  { value: 'rect', label: s.rectangle },
  { value: 'ellipse', label: s.ellipse },
];
const BACKGROUND_CHOICES: readonly { value: 'gradient' | 'solid'; label: string }[] = [
  { value: 'gradient', label: s.gradient },
  { value: 'solid', label: s.solid },
];

function pct(value: number): string {
  return `${value * 100}%`;
}

function nowMs(): number {
  return Date.now();
}

function isSizeId(value: string): value is SizeId {
  return value === 'custom' || isFixedSize(value);
}

function initialDoc(values: Options): DesignDoc {
  const parsed = parseDoc(values.doc);
  if (parsed) return parsed;
  const size = resolveSize(values.size, values.width, values.height);
  return docFromOptions(values, size);
}

function layerLabel(element: DesignElement): string {
  if (element.kind === 'image') return element.fileName || s.image;
  if (element.kind === 'shape') return element.shape === 'ellipse' ? s.ellipse : s.rectangle;
  const text = element.text.replaceAll(/\s+/g, ' ').trim();
  if (text) return text.length > 28 ? `${text.slice(0, 27)}…` : text;
  if (element.role === 'headline') return s.headline;
  if (element.role === 'subtitle') return s.subtitle;
  if (element.role === 'smallPrint') return s.smallPrint;
  return s.text;
}

function StageCanvas(props: StageCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dprValue = window.devicePixelRatio;
  const dpr = Number.isFinite(dprValue) && dprValue > 0 ? Math.min(2, dprValue) : 1;
  const width = Math.max(1, Math.round(props.doc.width * props.scale * dpr));
  const height = Math.max(1, Math.round(props.doc.height * props.scale * dpr));
  const ratio = width / props.doc.width;

  useCanvasDraw(
    ref,
    (canvas) => {
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, width, height);
      context.scale(ratio, ratio);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      paintDocument(context, props.doc, { photo: props.photo, images: props.images });
    },
    [props.doc, props.photo, props.images, width, height, ratio],
  );

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      role="img"
      aria-label={props.label}
      className="absolute inset-0 block size-full"
    />
  );
}

function GuideOverlay(props: GuideOverlayProps) {
  return props.size.guides.map((guide, index) => {
    if (guide.shape === 'circle') {
      return (
        <span
          key={`${guide.label}-${index}`}
          className="pointer-events-none absolute rounded-full border-2 border-white/90 bg-black/35"
          style={{
            left: pct((guide.cx - guide.r) / props.size.width),
            top: pct((guide.cy - guide.r) / props.size.height),
            width: pct((guide.r * 2) / props.size.width),
            height: pct((guide.r * 2) / props.size.height),
          }}
        >
          <span className="absolute top-1 left-1 hidden rounded-xs bg-black/60 px-1 text-[10px] whitespace-nowrap text-white sm:block">
            {guide.label}
          </span>
        </span>
      );
    }
    return (
      <span
        key={`${guide.label}-${index}`}
        className={cx(
          'pointer-events-none absolute border-2 border-white/90',
          guide.tone === 'covered' ? 'border-solid bg-danger/35' : 'border-dashed',
        )}
        style={{
          left: pct(guide.rect.x / props.size.width),
          top: pct(guide.rect.y / props.size.height),
          width: pct(guide.rect.width / props.size.width),
          height: pct(guide.rect.height / props.size.height),
        }}
      >
        <span className="absolute top-1 left-1 hidden rounded-xs bg-black/60 px-1 text-[10px] whitespace-nowrap text-white sm:block">
          {guide.label}
        </span>
      </span>
    );
  });
}

function LayoutPreview(props: LayoutPreviewProps) {
  const spec = props.spec;
  const slots = [spec.headline, spec.subtitle, spec.smallPrint];
  return (
    <span
      aria-hidden="true"
      className="relative block h-14 w-full overflow-hidden rounded-sm border border-line bg-sunken"
    >
      {spec.image ? (
        <span
          className="absolute rounded-xs bg-ink-faint/25"
          style={{
            left: pct(spec.image.x),
            top: pct(spec.image.y),
            width: pct(spec.image.width),
            height: pct(spec.image.height),
          }}
        />
      ) : null}
      {slots.map((slot, index) => (
        <span
          key={`${spec.id}-${index}`}
          className={cx(
            'absolute rounded-xs',
            index === 0 ? 'bg-accent/80' : index === 1 ? 'bg-ink-soft/60' : 'bg-ink-faint/40',
          )}
          style={{
            left: pct(slot.x),
            top: pct(slot.y),
            width: pct(slot.width),
            height: pct(slot.height * (index === 0 ? 0.55 : 0.5)),
          }}
        />
      ))}
    </span>
  );
}

function LayoutsStrip(props: LayoutsStripProps) {
  return (
    <div className="flex gap-2 overflow-x-auto scrollbar-slim pb-1">
      {LAYOUTS.map((spec) => (
        <button
          key={spec.id}
          type="button"
          title={spec.label}
          aria-label={s.applyLayout(spec.label)}
          onClick={() => props.onApply(spec.id)}
          className="flex w-24 shrink-0 flex-col gap-1 rounded-md border border-line bg-surface p-1.5 text-left hover:border-accent-line hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent max-sm:min-h-11"
        >
          <LayoutPreview spec={spec} />
          <span className="truncate text-[11px] font-medium text-ink-soft">{spec.label}</span>
        </button>
      ))}
    </div>
  );
}

function LayerList(props: LayerListProps) {
  if (props.elements.length === 0) {
    return <p className="text-xs text-ink-faint">{s.noLayers}</p>;
  }
  const ordered = props.elements.toReversed();
  return (
    <ul aria-label={s.layersLabel} className="flex flex-col gap-1">
      {ordered.map((element, index) => {
        const label = layerLabel(element);
        const position = props.elements.length - 1 - index;
        const topmost = position === props.elements.length - 1;
        const bottommost = position === 0;
        return (
          <li
            key={element.id}
            className={cx(
              'flex items-center gap-0.5 rounded-md border px-0.5',
              element.id === props.selectedId
                ? 'border-accent-line bg-accent-soft'
                : 'border-line bg-surface',
            )}
          >
            <button
              type="button"
              aria-pressed={element.id === props.selectedId}
              aria-label={s.selectElement(label)}
              onClick={() => props.onSelect(element.id)}
              className={cx(
                'min-w-0 flex-1 truncate rounded-sm px-1.5 py-1 text-left text-xs max-sm:min-h-11 pointer-coarse:min-h-11',
                element.hidden ? 'text-ink-faint line-through' : 'text-ink',
              )}
            >
              {label}
            </button>
            <IconButton
              label={s.moveForward(label)}
              icon={<ArrowUp aria-hidden="true" />}
              disabled={topmost}
              onClick={() => props.onReorder(element.id, 'forward')}
            />
            <IconButton
              label={s.moveBackward(label)}
              icon={<ArrowDown aria-hidden="true" />}
              disabled={bottommost}
              onClick={() => props.onReorder(element.id, 'backward')}
            />
            <IconButton
              label={element.hidden ? s.showElement(label) : s.hideElement(label)}
              aria-pressed={element.hidden}
              icon={element.hidden ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              onClick={() => props.onHide(element, !element.hidden)}
            />
            <IconButton
              label={s.deleteElement(label)}
              icon={<Trash2 aria-hidden="true" />}
              onClick={() => props.onDelete(element.id)}
            />
          </li>
        );
      })}
    </ul>
  );
}

export default function SocialImageMaker() {
  const runtime = useToolRuntime();
  const { checkFile, warnFile } = useInputLimits();
  const { values, set } = useFieldValues(fields, { persist: 'hash' });
  const writable = useEncodeTypes();
  const [initial] = useState<DesignDoc>(() => initialDoc(values));
  const [doc, setDoc] = useState<DesignDoc>(initial);
  const docRef = useRef<DesignDoc>(initial);
  const [history, setHistory] = useState<HistoryState>({ past: [], future: [] });
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const firstText = initial.elements.find((element) => element.kind === 'text');
    return firstText ? firstText.id : (initial.elements[0]?.id ?? null);
  });
  const selected = doc.elements.find((element) => element.id === selectedId) ?? null;
  const [showGuides, setShowGuides] = useState(() => values.guides);
  const lastCommit = useRef<LastCommit | null>(null);
  const gestureStart = useRef<DesignDoc | null>(null);
  const gestureDirty = useRef(false);
  const idCounter = useRef(0);
  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInput = useRef<HTMLInputElement | null>(null);

  const [photo, setPhoto] = useState<PhotoAsset | null>(null);
  const [photoError, setPhotoError] = useState<unknown>(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [images, setImages] = useState<Record<string, ImageBitmap>>({});
  const imagesRef = useRef<Record<string, ImageBitmap>>({});
  const [imageError, setImageError] = useState<unknown>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [assetVersion, setAssetVersion] = useState(0);
  const assetId = useRef(0);
  const photoAbort = useRef<AbortController | null>(null);
  const imageAbort = useRef<AbortController | null>(null);

  useCleanupValue(photo, (current) => current?.bitmap.close());
  useUnmount(() => {
    photoAbort.current?.abort();
    photoAbort.current = null;
    imageAbort.current?.abort();
    imageAbort.current = null;
    for (const bitmap of Object.values(imagesRef.current)) bitmap.close();
  });

  useToolFileTarget({
    accept: runtime?.files?.accept ?? IMAGE_ACCEPT,
    multiple: false,
    receive: (files) => {
      const file = files[0];
      if (file) void loadPhoto(file);
    },
  });

  function persist(next: DesignDoc): void {
    docRef.current = next;
    setDoc(next);
    set('doc', serializeDoc(next));
  }

  function commit(next: DesignDoc, key?: string): void {
    const now = nowMs();
    const last = lastCommit.current;
    const coalesce =
      key !== undefined && last !== null && last.key === key && now - last.at < 900;
    if (!coalesce) {
      const before = docRef.current;
      setHistory((current) => ({ past: [...current.past.slice(-59), before], future: [] }));
    }
    lastCommit.current = key !== undefined ? { key, at: now } : null;
    persist(next);
  }

  function keepSelection(next: DesignDoc): void {
    setSelectedId((current) => {
      if (current && next.elements.some((element) => element.id === current)) return current;
      const firstText = next.elements.find((element) => element.kind === 'text');
      return firstText ? firstText.id : (next.elements[0]?.id ?? null);
    });
  }

  function undo(): void {
    const previous = history.past.at(-1);
    if (!previous) return;
    const current = docRef.current;
    setHistory((state) => ({
      past: state.past.slice(0, -1),
      future: [current, ...state.future].slice(0, 60),
    }));
    lastCommit.current = null;
    persist(previous);
    keepSelection(previous);
  }

  function redo(): void {
    const next = history.future[0];
    if (!next) return;
    const current = docRef.current;
    setHistory((state) => ({
      past: [...state.past.slice(-59), current],
      future: state.future.slice(1),
    }));
    lastCommit.current = null;
    persist(next);
    keepSelection(next);
  }

  useDocumentEvent('keydown', (event) => {
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest('input, textarea, select, [contenteditable="true"]')
    ) {
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    if (event.key.toLowerCase() !== 'z') return;
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  });

  function newId(): string {
    let highest = idCounter.current;
    for (const element of docRef.current.elements) {
      const match = /^el-(\d+)$/.exec(element.id);
      if (!match) continue;
      const value = Number(match[1]);
      if (Number.isFinite(value) && value > highest) highest = value;
    }
    idCounter.current = highest + 1;
    return `el-${idCounter.current}`;
  }

  async function loadPhoto(file: File | undefined): Promise<void> {
    if (!file) return;
    const refusal = checkFile(file);
    if (refusal) {
      setPhotoError(refusal);
      return;
    }
    photoAbort.current?.abort();
    const controller = new AbortController();
    photoAbort.current = controller;
    setPhotoLoading(true);
    setPhotoError(null);
    try {
      const bitmap = await decodeBitmap(file, { signal: controller.signal });
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      assetId.current += 1;
      setPhoto({ id: assetId.current, bitmap, name: file.name, warning: warnFile(file) });
      setAssetVersion((count) => count + 1);
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) setPhotoError(error);
    } finally {
      if (photoAbort.current === controller) {
        photoAbort.current = null;
        setPhotoLoading(false);
      }
    }
  }

  function clearPhoto(): void {
    photoAbort.current?.abort();
    photoAbort.current = null;
    setPhotoLoading(false);
    setPhoto(null);
    setPhotoError(null);
  }

  function storeBitmap(id: string, bitmap: ImageBitmap): void {
    const old = imagesRef.current[id];
    if (old && old !== bitmap) old.close();
    const next = { ...imagesRef.current, [id]: bitmap };
    imagesRef.current = next;
    setImages(next);
    setAssetVersion((count) => count + 1);
  }

  async function addImageFile(file: File): Promise<void> {
    const refusal = checkFile(file);
    if (refusal) {
      setImageError(refusal);
      return;
    }
    imageAbort.current?.abort();
    const controller = new AbortController();
    imageAbort.current = controller;
    setImageLoading(true);
    setImageError(null);
    try {
      const bitmap = await decodeBitmap(file, { signal: controller.signal });
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      const id = newId();
      const next = addImageElement(
        docRef.current,
        id,
        file.name,
        bitmap.width / bitmap.height,
      );
      storeBitmap(id, bitmap);
      lastCommit.current = null;
      commit(next);
      setSelectedId(id);
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) setImageError(error);
    } finally {
      if (imageAbort.current === controller) {
        imageAbort.current = null;
        setImageLoading(false);
      }
    }
  }

  async function replaceImageFile(id: string, file: File): Promise<void> {
    const refusal = checkFile(file);
    if (refusal) {
      setImageError(refusal);
      return;
    }
    imageAbort.current?.abort();
    const controller = new AbortController();
    imageAbort.current = controller;
    setImageLoading(true);
    setImageError(null);
    try {
      const bitmap = await decodeBitmap(file, { signal: controller.signal });
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      storeBitmap(id, bitmap);
      const next = updateElement(docRef.current, id, (element) =>
        element.kind === 'image' ? { ...element, fileName: file.name } : element,
      );
      commit(next, `image-file:${id}`);
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) setImageError(error);
    } finally {
      if (imageAbort.current === controller) {
        imageAbort.current = null;
        setImageLoading(false);
      }
    }
  }

  function addText(): void {
    const id = newId();
    commit(addTextElement(docRef.current, id));
    setSelectedId(id);
  }

  function addShape(): void {
    const id = newId();
    commit(addShapeElement(docRef.current, id));
    setSelectedId(id);
  }

  function removeById(id: string): void {
    const next = removeElement(docRef.current, id);
    commit(next);
    keepSelection(next);
  }

  function beginGesture(): void {
    gestureStart.current = docRef.current;
    gestureDirty.current = false;
  }

  function endGesture(): void {
    const start = gestureStart.current;
    const changed = gestureDirty.current;
    gestureStart.current = null;
    gestureDirty.current = false;
    if (start && changed) {
      setHistory((current) => ({ past: [...current.past.slice(-59), start], future: [] }));
      lastCommit.current = null;
    }
  }

  function changeItem(id: string, rect: Rect, change: PlacementChange): void {
    const current = docRef.current;
    const imageRect = stageToImage(rect, { width: current.width, height: current.height });
    const next =
      change.source === 'resize'
        ? resizeElementTo(current, id, imageRect)
        : placeElement(current, id, imageRect);
    if (change.source === 'nudge') {
      commit(next);
      return;
    }
    gestureDirty.current = true;
    persist(next);
  }

  function activateElement(id: string): void {
    const element = docRef.current.elements.find((item) => item.id === id);
    setSelectedId(id);
    if (!element || element.kind !== 'text') return;
    window.setTimeout(() => {
      const field = contentRef.current;
      if (!field) return;
      field.focus();
      field.select();
    }, 0);
  }

  function changeSize(value: string): void {
    if (!isSizeId(value)) return;
    const current = docRef.current;
    const next = changeDocSize(current, value, current.width, current.height);
    commit(next);
  }

  function changeCustomSize(width: number, height: number, key: string): void {
    const next = changeDocSize(docRef.current, 'custom', width, height);
    commit(next, key);
  }

  function changeBackground(patch: Partial<Background>, key?: string): void {
    const current = docRef.current;
    commit({ ...current, background: { ...current.background, ...patch } }, key);
  }

  function patchSelected(update: ElementUpdate, key?: string): void {
    if (!selected) return;
    commit(updateElement(docRef.current, selected.id, update), key);
  }

  async function paintBlob(target: DesignDoc, format: OutputFormat): Promise<Blob> {
    const canvas = createCanvas(target.width, target.height);
    try {
      const context = context2d(canvas);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      paintDocument(context, target, {
        photo: photo?.bitmap ?? null,
        images,
      });
      return await canvasToBlob(canvas, MIME[format], format === 'png' ? undefined : 0.92);
    } finally {
      releaseCanvas(canvas);
    }
  }

  async function buildAllSizes(current: DesignDoc): Promise<Blob> {
    const files: OutputFile[] = [];
    for (const id of Object.keys(SIZES).filter(isFixedSize)) {
      const size = SIZES[id];
      const target = scaleDoc(current, id, size.width, size.height);
      files.push({ name: `${fileNameFor(id, size)}.png`, blob: await paintBlob(target, 'png') });
    }
    return zipFiles(files);
  }

  function openImagePicker(): void {
    imageInput.current?.click();
  }

  const size = resolveSize(doc.size, doc.width, doc.height);
  const headline = doc.elements.find(
    (element) => element.kind === 'text' && element.role === 'headline',
  );
  const headlineText = headline && headline.kind === 'text' ? headline.text.trim() : '';
  const alt = s.previewAlt(size.label, headlineText);
  const stageSize: Size = { width: doc.width, height: doc.height };
  const visible = doc.elements.filter((element) => !element.hidden);
  const stageItems: StageItem[] = visible.map((element) => ({
    id: element.id,
    rect: imageToStage(
      element.kind === 'text'
        ? textFrame(element)
        : { x: element.x, y: element.y, width: element.width, height: element.height },
      stageSize,
    ),
    ariaLabel: s.elementAria(layerLabel(element)),
    resizable: true,
    handles: 'corners',
    ratio: element.kind === 'text' ? undefined : element.width / element.height,
    minSize: { width: 8, height: 8 },
  }));
  const backgrounds =
    doc.background.mode === 'gradient'
      ? [doc.background.color1, doc.background.color2]
      : [doc.background.color1];
  let contrast = 21;
  if (!photo) {
    for (const element of doc.elements) {
      if (element.kind === 'text' && !element.hidden && element.text.trim() !== '') {
        contrast = Math.min(contrast, weakestContrast(element.color, backgrounds));
      }
    }
  }
  const baseName = fileNameFor(doc.size, { width: doc.width, height: doc.height });
  const version = `${serializeDoc(doc)}:${photo?.id ?? 0}:${assetVersion}`;
  const alternatives: SaveAlternative[] = [
    {
      label: s.saveAsJpg,
      filename: `${baseName}.jpg`,
      content: () => paintBlob(doc, 'jpeg'),
      failed: s.saveFailed(FORMAT_NAME.jpeg),
    },
  ];
  if (writable?.includes('image/webp')) {
    alternatives.push({
      label: s.saveAsWebp,
      filename: `${baseName}.webp`,
      content: () => paintBlob(doc, 'webp'),
      failed: s.saveFailed(FORMAT_NAME.webp),
    });
  }
  alternatives.push({
    label: s.downloadAll,
    filename: ZIP_NAME,
    content: () => buildAllSizes(doc),
    failed: s.saveFailed(FORMAT_NAME.png),
  });

  const header = (
    <>
      <IconButton
        label={s.undo}
        icon={<Undo2 aria-hidden="true" />}
        disabled={history.past.length === 0}
        onClick={undo}
      />
      <IconButton
        label={s.redo}
        icon={<Redo2 aria-hidden="true" />}
        disabled={history.future.length === 0}
        onClick={redo}
      />
      <Button size="sm" icon={<Type aria-hidden="true" />} onClick={addText}>
        {s.addText}
      </Button>
      <Button size="sm" icon={<ImagePlus aria-hidden="true" />} onClick={openImagePicker}>
        {s.addImage}
      </Button>
      <Button size="sm" icon={<Square aria-hidden="true" />} onClick={addShape}>
        {s.addShape}
      </Button>
      {imageLoading ? (
        <span role="status" className="flex items-center gap-1.5 text-xs text-ink-soft">
          <Spinner />
          {s.openingImage}
        </span>
      ) : null}
      <input
        ref={imageInput}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label={s.addImage}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void addImageFile(file);
        }}
      />
    </>
  );

  const stage = (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PlacementStage
        header={null}
        shown={stageSize}
        items={stageItems}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onItemChange={changeItem}
        onItemRemove={removeById}
        onItemActivate={activateElement}
        onInteractionStart={beginGesture}
        onInteractionEnd={endGesture}
        snapMargin={0}
        backdrop={({ scale }) => (
          <StageCanvas
            doc={doc}
            photo={photo?.bitmap ?? null}
            images={images}
            scale={scale}
            label={alt}
          />
        )}
        renderOverlay={() =>
          showGuides && size.guides.length > 0 ? <GuideOverlay size={size} /> : null
        }
      />
    </div>
  );

  const inspector = (
    <>
      <section className="flex flex-col gap-3">
        <h3 className="label-caps">{s.designTitle}</h3>
        <Select
          label={s.size}
          value={doc.size}
          options={SIZE_CHOICES}
          onChange={changeSize}
        />
        {doc.size === 'custom' ? (
          <div className="grid grid-cols-2 gap-2">
            <NumberInput
              label={s.width}
              value={doc.width}
              min={MIN_SIDE}
              max={MAX_SIDE}
              step={1}
              unit={s.px}
              onChange={(value) => changeCustomSize(value, doc.height, 'size-width')}
            />
            <NumberInput
              label={s.height}
              value={doc.height}
              min={MIN_SIDE}
              max={MAX_SIDE}
              step={1}
              unit={s.px}
              onChange={(value) => changeCustomSize(doc.width, value, 'size-height')}
            />
          </div>
        ) : null}
        {size.guides.length > 0 ? (
          <Toggle
            label={s.showGuides}
            checked={showGuides}
            hint={s.showGuidesHelp}
            onChange={setShowGuides}
          />
        ) : null}

        <Segmented
          label={s.background}
          value={doc.background.mode}
          options={BACKGROUND_CHOICES}
          onChange={(value) => changeBackground({ mode: value })}
        />
        <ColorInput
          label={s.mainColor}
          value={doc.background.color1}
          onChange={(value) => changeBackground({ color1: value }, 'bg-color1')}
        />
        {doc.background.mode === 'gradient' ? (
          <>
            <ColorInput
              label={s.secondColor}
              value={doc.background.color2}
              onChange={(value) => changeBackground({ color2: value }, 'bg-color2')}
            />
            <Slider
              label={s.angle}
              value={doc.background.angle}
              min={0}
              max={360}
              step={1}
              unit="°"
              onChange={(value) => changeBackground({ angle: value }, 'bg-angle')}
            />
          </>
        ) : null}

        <div className="flex min-w-0 items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-ink">{s.backgroundPhoto}</span>
          {photo ? (
            <IconButton
              label={s.removeBackgroundPhoto}
              icon={<X aria-hidden="true" />}
              onClick={clearPhoto}
            />
          ) : null}
        </div>
        {photo ? (
          <>
            <p className="truncate text-xs text-ink-faint">{photo.name}</p>
            <Segmented
              label={s.photoFit}
              value={doc.background.photoFit}
              options={FIT_CHOICES}
              onChange={(value) => changeBackground({ photoFit: value })}
            />
            <Slider
              label={s.darkenPhoto}
              value={doc.background.darken}
              min={0}
              max={90}
              step={5}
              unit="%"
              hint={s.darkenPhotoHelp}
              onChange={(value) => changeBackground({ darken: value }, 'bg-darken')}
            />
          </>
        ) : (
          <Dropzone
            accept={IMAGE_ACCEPT}
            multiple={false}
            compact
            paste={false}
            title={s.chooseBackground}
            disabled={photoLoading}
            onFiles={([file]) => {
              if (file) void loadPhoto(file);
            }}
          />
        )}
        {photoLoading ? (
          <p role="status" className="flex items-center gap-2 text-xs text-ink-soft">
            <Spinner />
            {s.openingImage}
          </p>
        ) : null}
        {photo && !photoLoading ? (
          <Dropzone
            accept={IMAGE_ACCEPT}
            multiple={false}
            compact
            paste={false}
            title={s.changeBackgroundPhoto}
            onFiles={([file]) => {
              if (file) void loadPhoto(file);
            }}
          />
        ) : null}
      </section>

      {selected ? (
        <section className="flex flex-col gap-3 border-t border-line pt-3">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <h3 className="label-caps">{s.selectedElement}</h3>
            <span className="min-w-0 truncate text-xs text-ink-faint">
              {layerLabel(selected)}
            </span>
          </div>
          {selected.kind === 'text' ? (
            <>
              <TextArea
                ref={contentRef}
                label={s.elementContent}
                value={selected.text}
                rows={3}
                mono={false}
                onChange={(value) =>
                  patchSelected(
                    (element) =>
                      element.kind === 'text' ? { ...element, text: value } : element,
                    `text:${selected.id}`,
                  )
                }
              />
              <Select
                label={s.font}
                value={selected.font}
                options={FONT_CHOICES}
                onChange={(value) =>
                  patchSelected(
                    (element) => (element.kind === 'text' ? { ...element, font: value } : element),
                    `font:${selected.id}`,
                  )
                }
              />
              <Segmented
                label={s.weight}
                value={selected.bold ? 'bold' : 'normal'}
                options={WEIGHT_CHOICES}
                onChange={(value) =>
                  patchSelected(
                    (element) =>
                      element.kind === 'text' ? { ...element, bold: value === 'bold' } : element,
                    `weight:${selected.id}`,
                  )
                }
              />
              <NumberInput
                label={s.textSize}
                value={Math.round(selected.fontSize)}
                min={MIN_FONT_SIZE}
                max={400}
                step={1}
                unit={s.px}
                onChange={(value) =>
                  patchSelected(
                    (element) =>
                      element.kind === 'text'
                        ? { ...element, fontSize: clamp(value, MIN_FONT_SIZE, MAX_FONT_SIZE) }
                        : element,
                    `fontSize:${selected.id}`,
                  )
                }
              />
              <ColorInput
                label={s.textColor}
                value={selected.color}
                onChange={(value) =>
                  patchSelected(
                    (element) =>
                      element.kind === 'text' ? { ...element, color: value } : element,
                    `text-color:${selected.id}`,
                  )
                }
              />
              <Segmented
                label={s.alignment}
                value={selected.align}
                options={ALIGN_CHOICES}
                onChange={(value) =>
                  patchSelected(
                    (element) => (element.kind === 'text' ? { ...element, align: value } : element),
                    `align:${selected.id}`,
                  )
                }
              />
              <Toggle
                label={s.textShadow}
                checked={selected.shadow}
                onChange={(checked) =>
                  patchSelected((element) =>
                    element.kind === 'text' ? { ...element, shadow: checked } : element,
                  )
                }
              />
              <Toggle
                label={s.outline}
                checked={selected.outline}
                onChange={(checked) =>
                  patchSelected((element) =>
                    element.kind === 'text' ? { ...element, outline: checked } : element,
                  )
                }
              />
              {selected.outline ? (
                <ColorInput
                  label={s.outlineColor}
                  value={selected.outlineColor}
                  onChange={(value) =>
                    patchSelected(
                      (element) =>
                        element.kind === 'text' ? { ...element, outlineColor: value } : element,
                      `outline-color:${selected.id}`,
                    )
                  }
                />
              ) : null}
            </>
          ) : null}
          {selected.kind === 'image' ? (
            <>
              <Segmented
                label={s.fit}
                value={selected.fit}
                options={FIT_CHOICES}
                onChange={(value) =>
                  patchSelected((element) =>
                    element.kind === 'image' ? { ...element, fit: value } : element,
                  )
                }
              />
              <Slider
                label={s.opacity}
                value={Math.round(selected.opacity * 100)}
                min={0}
                max={100}
                step={1}
                unit="%"
                onChange={(value) =>
                  patchSelected(
                    (element) =>
                      element.kind === 'image' ? { ...element, opacity: value / 100 } : element,
                    `opacity:${selected.id}`,
                  )
                }
              />
              <NumberInput
                label={s.cornerRadius}
                value={Math.round(selected.radius)}
                min={0}
                max={2000}
                step={1}
                unit={s.px}
                onChange={(value) =>
                  patchSelected(
                    (element) =>
                      element.kind === 'image'
                        ? { ...element, radius: Math.max(0, value) }
                        : element,
                    `radius:${selected.id}`,
                  )
                }
              />
              {selected.fileName ? (
                <p className="truncate text-xs text-ink-faint">{selected.fileName}</p>
              ) : null}
              <Dropzone
                accept={IMAGE_ACCEPT}
                multiple={false}
                compact
                paste={false}
                title={s.replaceImage}
                disabled={imageLoading}
                onFiles={([file]) => {
                  if (file) void replaceImageFile(selected.id, file);
                }}
              />
            </>
          ) : null}
          {selected.kind === 'shape' ? (
            <>
              <Segmented
                label={s.shapeType}
                value={selected.shape}
                options={SHAPE_CHOICES}
                onChange={(value) =>
                  patchSelected((element) =>
                    element.kind === 'shape' ? { ...element, shape: value } : element,
                  )
                }
              />
              <ColorInput
                label={s.fill}
                value={selected.fill}
                onChange={(value) =>
                  patchSelected(
                    (element) => (element.kind === 'shape' ? { ...element, fill: value } : element),
                    `fill:${selected.id}`,
                  )
                }
              />
              {selected.shape === 'rect' ? (
                <NumberInput
                  label={s.cornerRadius}
                  value={Math.round(selected.radius)}
                  min={0}
                  max={2000}
                  step={1}
                  unit={s.px}
                  onChange={(value) =>
                    patchSelected(
                      (element) =>
                        element.kind === 'shape'
                          ? { ...element, radius: Math.max(0, value) }
                          : element,
                      `radius:${selected.id}`,
                    )
                  }
                />
              ) : null}
              <Slider
                label={s.opacity}
                value={Math.round(selected.opacity * 100)}
                min={0}
                max={100}
                step={1}
                unit="%"
                onChange={(value) =>
                  patchSelected(
                    (element) =>
                      element.kind === 'shape' ? { ...element, opacity: value / 100 } : element,
                    `opacity:${selected.id}`,
                  )
                }
              />
            </>
          ) : null}
        </section>
      ) : null}

      <section className="flex flex-col gap-2 border-t border-line pt-3">
        <h3 className="label-caps">{s.layers}</h3>
        <LayerList
          elements={doc.elements}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onHide={(element, hidden) =>
            commit(setElementHidden(docRef.current, element.id, hidden))
          }
          onDelete={removeById}
          onReorder={(id, direction) =>
            commit(reorderElement(docRef.current, id, direction))
          }
        />
      </section>

      <section className="flex flex-col gap-2 border-t border-line pt-3">
        <h3 className="label-caps">{s.layouts}</h3>
        <LayoutsStrip
          onApply={(id) => {
            commit(applyLayout(docRef.current, id));
          }}
        />
      </section>
    </>
  );

  const notices =
    photo?.warning || photoError || imageError || contrast < 3 ? (
      <>
        {photo?.warning ? (
          <Notice tone="warn" role="status" title={limitStrings.warningTitle}>
            {photo.warning}
          </Notice>
        ) : null}
        {photoError ? <ErrorNotice error={photoError} /> : null}
        {imageError ? <ErrorNotice error={imageError} /> : null}
        {contrast < 3 ? (
          <Notice tone="warn" role="status">
            {s.lowContrast(contrast.toFixed(1))}
          </Notice>
        ) : null}
      </>
    ) : undefined;

  return (
    <PlaceLayout
      header={header}
      stage={stage}
      inspector={inspector}
      notices={notices}
      bar={
        <ResultBar
          region
          status="done"
          headline={s.ready}
          image={{
            filename: `${baseName}.png`,
            blob: () => paintBlob(doc, 'png'),
            version,
          }}
          alternatives={alternatives}
          next={runtime?.next}
        />
      }
    />
  );
}
