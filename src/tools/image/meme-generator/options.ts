import { field, type Fields, type FieldValue, type FieldValues } from '@/lib/fields';
import { s } from './strings';

export type MemeSlot = 'top' | 'middle' | 'bottom';

const box = { multiline: true, maxLength: 500 } as const;
const isSlot = (slot: MemeSlot) => (values: Record<string, FieldValue>) => values.slot === slot;

export const fields = {
  top: field.text(s.top, s.defaultTop, box),
  bottom: field.text(s.bottom, s.defaultBottom, box),
  middle: field.text(s.middle, '', { ...box, help: s.middleHelp }),
  slot: field.segmented(
    s.slot,
    { top: s.topBox, middle: s.middleBox, bottom: s.bottomBox },
    'top',
  ),
  topX: field.slider(
    s.across,
    50,
    { min: 0, max: 100, step: 1, unit: s.percent },
    { help: s.acrossHelp, when: isSlot('top') },
  ),
  topY: field.slider(
    s.down,
    0,
    { min: 0, max: 100, step: 1, unit: s.percent },
    { help: s.downHelp, when: isSlot('top') },
  ),
  topSize: field.slider(
    s.textSize,
    0,
    { min: 0, max: 30, step: 0.5, unit: s.percent },
    { help: s.textSizeHelp, when: isSlot('top') },
  ),
  middleX: field.slider(
    s.across,
    50,
    { min: 0, max: 100, step: 1, unit: s.percent },
    { help: s.acrossHelp, when: isSlot('middle') },
  ),
  middleY: field.slider(
    s.down,
    50,
    { min: 0, max: 100, step: 1, unit: s.percent },
    { help: s.downHelp, when: isSlot('middle') },
  ),
  middleSize: field.slider(
    s.textSize,
    0,
    { min: 0, max: 30, step: 0.5, unit: s.percent },
    { help: s.textSizeHelp, when: isSlot('middle') },
  ),
  bottomX: field.slider(
    s.across,
    50,
    { min: 0, max: 100, step: 1, unit: s.percent },
    { help: s.acrossHelp, when: isSlot('bottom') },
  ),
  bottomY: field.slider(
    s.down,
    100,
    { min: 0, max: 100, step: 1, unit: s.percent },
    { help: s.downHelp, when: isSlot('bottom') },
  ),
  bottomSize: field.slider(
    s.textSize,
    0,
    { min: 0, max: 30, step: 0.5, unit: s.percent },
    { help: s.textSizeHelp, when: isSlot('bottom') },
  ),
  font: field.select(
    s.font,
    {
      display: s.display,
      sans: s.sans,
      serif: s.serif,
      mono: s.mono,
      handwriting: s.handwriting,
    },
    'display',
  ),
  uppercase: field.toggle(s.uppercase, true),
  color: field.color(s.color, '#ffffff'),
  outline: field.slider(
    s.outline,
    8,
    { min: 0, max: 25, step: 1, unit: s.percent },
    { help: s.outlineHelp },
  ),
  outlineColor: field.color(s.outlineColor, '#000000', { when: (v) => Number(v.outline) > 0 }),
  maxSize: field.slider(
    s.maxSize,
    12,
    { min: 3, max: 30, step: 0.5, unit: s.percent },
    { help: s.maxSizeHelp },
  ),
  boxHeight: field.slider(
    s.boxHeight,
    25,
    { min: 10, max: 45, step: 1, unit: s.percent },
    { help: s.boxHeightHelp },
  ),
  margin: field.slider(
    s.margin,
    3,
    { min: 0, max: 15, step: 0.5, unit: s.percent },
    { help: s.marginHelp },
  ),
} satisfies Fields;

export type Options = FieldValues<typeof fields>;
