import { field, type Fields, type FieldValue, type FieldValues } from '@/lib/fields';
import { s } from './strings';

const isSelected = (values: Record<string, FieldValue>) => values.scope === 'selected';

/** The tool's options. Kept here, free of React, so a preset route can be checked against them. */
export const fields = {
  unit: field.segmented(s.unit, { mm: s.mm, in: s.inches, pt: s.points }, 'mm'),
  top: field.number(s.top, 0, { min: 0, step: 1 }),
  right: field.number(s.right, 0, { min: 0, step: 1 }),
  bottom: field.number(s.bottom, 0, { min: 0, step: 1 }),
  left: field.number(s.left, 0, { min: 0, step: 1 }),
  scope: field.segmented(s.applyTo, { all: s.allPages, selected: s.selectedPages }, 'all'),
  pages: field.text(s.pages, '1', {
    mono: true,
    placeholder: s.pagesPlaceholder,
    help: s.pagesHelp,
    when: isSelected,
  }),
  padding: field.number(s.padding, 3, { min: 0, step: 1 }),
  same: field.toggle(s.same, true, { help: s.sameHelp }),
  tolerance: field.slider(
    s.tolerance,
    16,
    { min: 0, max: 128, step: 1 },
    { help: s.toleranceHelp },
  ),
} satisfies Fields;

export type Options = FieldValues<typeof fields>;
