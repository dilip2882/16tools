import { field, type Fields, type FieldValue, type FieldValues } from '@/lib/fields';
import { s } from './strings';

const isText = (v: Record<string, FieldValue>) => v.stamp === 'text';

export const fields = {
  stamp: field.segmented(s.stamp, { text: s.textStamp, logo: s.logoStamp }, 'text'),
  text: field.text(s.text, s.defaultText, { maxLength: 200, when: isText }),
  font: field.select(
    s.font,
    {
      sans: s.sans,
      serif: s.serif,
      mono: s.mono,
      display: s.display,
      handwriting: s.handwriting,
    },
    'sans',
    { when: isText },
  ),
  bold: field.toggle(s.bold, true, { when: isText }),
  color: field.color(s.color, '#ffffff', { when: isText }),
  outline: field.toggle(s.outline, true, { help: s.outlineHelp, when: isText }),
  outlineColor: field.color(s.outlineColor, '#000000', {
    when: (v) => v.stamp === 'text' && v.outline === true,
  }),
  size: field.slider(
    s.size,
    5,
    { min: 1, max: 60, step: 0.5, unit: s.percent },
    { help: s.sizeHelp },
  ),
  opacity: field.slider(s.opacity, 50, { min: 5, max: 100, step: 1, unit: s.percent }),
  rotation: field.slider(s.rotation, 0, { min: -90, max: 90, step: 1, unit: s.degrees }),
  placement: field.select(
    s.placement,
    {
      'bottom-right': s.bottomRight,
      bottom: s.bottom,
      'bottom-left': s.bottomLeft,
      right: s.right,
      center: s.center,
      left: s.left,
      'top-right': s.topRight,
      top: s.top,
      'top-left': s.topLeft,
      custom: s.custom,
      tile: s.tile,
    },
    'bottom-right',
  ),
  margin: field.slider(
    s.margin,
    3,
    { min: 0, max: 25, step: 0.5, unit: s.percent },
    { help: s.marginHelp, when: (v) => v.placement !== 'tile' && v.placement !== 'custom' },
  ),
  x: field.slider(
    s.across,
    50,
    { min: 0, max: 100, step: 1, unit: s.percent },
    { help: s.acrossHelp, when: (v) => v.placement === 'custom' },
  ),
  y: field.slider(
    s.down,
    50,
    { min: 0, max: 100, step: 1, unit: s.percent },
    { help: s.downHelp, when: (v) => v.placement === 'custom' },
  ),
  gap: field.slider(
    s.gap,
    10,
    { min: 0, max: 50, step: 1, unit: s.percent },
    { help: s.gapHelp, when: (v) => v.placement === 'tile' },
  ),
  format: field.select(
    s.format,
    { same: s.sameFormat, png: 'PNG', jpeg: 'JPEG', webp: s.webp },
    'same',
  ),
  quality: field.slider(
    s.quality,
    90,
    { min: 1, max: 100, step: 1, unit: s.percent },
    { when: (v) => v.format !== 'png' },
  ),
} satisfies Fields;

export type Options = FieldValues<typeof fields>;
