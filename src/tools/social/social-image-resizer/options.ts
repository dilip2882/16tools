import { field, type Fields } from '@/lib/fields';
import { PRESETS, type PresetId } from './logic';
import { s } from './strings';

function presetOption(id: PresetId): string {
  const preset = PRESETS[id];
  return `${preset.label} (${preset.width} × ${preset.height})`;
}

const presetOptions: Record<PresetId, string> = {
  'instagram-square': presetOption('instagram-square'),
  'instagram-portrait': presetOption('instagram-portrait'),
  'instagram-story': presetOption('instagram-story'),
  'x-post': presetOption('x-post'),
  'x-header': presetOption('x-header'),
  'facebook-post': presetOption('facebook-post'),
  'facebook-cover': presetOption('facebook-cover'),
  'linkedin-post': presetOption('linkedin-post'),
  'linkedin-banner': presetOption('linkedin-banner'),
  'youtube-thumbnail': presetOption('youtube-thumbnail'),
  'pinterest-pin': presetOption('pinterest-pin'),
  'link-preview': presetOption('link-preview'),
};

export const fields = {
  preset: field.select(s.size, presetOptions, 'instagram-square'),
  fit: field.segmented(s.framing, { cover: s.fillAndCrop, contain: s.fitInside }, 'cover'),
  zoom: field.slider(s.zoom, 100, { min: 50, max: 300, step: 1, unit: '%' }),
  focusX: field.slider(s.horizontalPosition, 50, { min: 0, max: 100, step: 1, unit: '%' }),
  focusY: field.slider(s.verticalPosition, 50, { min: 0, max: 100, step: 1, unit: '%' }),
  background: field.color(s.background, '#ffffff', {
    help: s.shownWhereverTheImage,
  }),
} satisfies Fields;
