import { field, type Fields } from '@/lib/fields';
import { s } from './strings';

export const styleFields = {
  background: field.segmented(
    s.background,
    { transparent: s.transparent, white: s.white, custom: s.custom },
    'transparent',
    { help: s.backgroundHelp },
  ),
  color: field.color(s.color, '#ffffff', { when: (v) => v.background === 'custom' }),
} satisfies Fields;

export const fields = {
  model: field.segmented(
    s.model,
    { auto: s.modelAuto, lite: s.modelLite, full: s.modelFull },
    'auto',
    { help: s.modelHelp },
  ),
  ...styleFields,
} satisfies Fields;
