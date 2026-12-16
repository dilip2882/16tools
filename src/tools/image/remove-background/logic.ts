import { parseHexColor, toHexColor } from '@/engines/image-keying';
import type { ModelChoice, RemovalProgress, Rgb } from '@/engines/background-removal';
import { baseName } from '@/lib/files';
import { formatBytes } from '@/lib/format';
import { isString } from '@/lib/guards';
import type { JsonValue } from '@/lib/json-value';
import { code } from '@/lib/strings';
import { s } from './strings';

export type BackgroundChoice = 'transparent' | 'white' | 'custom';

/** Turns the background option into a colour to composite, or null for transparency. */
export function resolveBackground(background: BackgroundChoice, color: string): Rgb | null {
  if (background === 'transparent') return null;
  if (background === 'white') return { r: 255, g: 255, b: 255 };
  return parseHexColor(color);
}

/** `#rrggbb` for the preview, or null when the background should stay transparent. */
export function backgroundHex(background: BackgroundChoice, color: string): string | null {
  const rgb = resolveBackground(background, color);
  return rgb ? toHexColor(rgb) : null;
}

/** "Photo.JPG" -> "Photo-remove-background.png": the output is always PNG. */
export function outputName(inputName: string): string {
  const stem = baseName(inputName.trim()) || code`image`;
  return code`${stem}-remove-background.png`;
}

/** Keeps a remembered model choice only when it names a known choice. */
export function storedModelChoice(value: JsonValue): ModelChoice {
  if (isString(value) && (value === 'auto' || value === 'lite' || value === 'full')) return value;
  return 'auto';
}

/** A one-line status for the progress panel. */
export function progressLabel(progress: RemovalProgress | null): string {
  if (!progress) return s.preparing;
  const model = s.modelName(progress.model);
  const backend = s.backendName(progress.backend);
  switch (progress.stage) {
    case 'downloading':
      return s.downloading(
        formatBytes(progress.loaded ?? 0),
        progress.total === undefined ? undefined : formatBytes(progress.total),
      );
    case 'loading':
      return s.loading(model, backend);
    case 'running':
      return s.running(model, backend);
    case 'done':
      return s.done(model, backend);
  }
}

/** 0 to 1 while downloading known bytes; null while the length is unknown or another stage. */
export function progressFraction(progress: RemovalProgress | null): number | null {
  if (!progress || progress.stage !== 'downloading') return null;
  const total = progress.total ?? 0;
  if (!(total > 0)) return null;
  return Math.min(1, (progress.loaded ?? 0) / total);
}
