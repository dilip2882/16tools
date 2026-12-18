import { defineStrings } from '@/lib/strings';

export const s = defineStrings('image/circle-crop', {
  size: 'Diameter',
  fullSize: 'Full resolution',
  pixels: (n: number) => `${n} px`,
  outline: 'Ring',
  outlineHelp: 'A ring around the edge, as a share of the diameter. 0 for none.',
  outlineColor: 'Ring colour',
  chooseAnImage: 'Choose a photo to crop to a circle',
  opening: 'Opening the image…',
  changeImage: 'Change image',
  sourceAlt: (name: string) => `${name} with a square crop area marked on it`,
  selectionAria: (width: string, height: string, x: string, y: string) =>
    `Crop square, ${width} × ${height} px, ${x} px from the left and ${y} px from the top. Arrow keys move it one pixel, with Shift ten.`,
  settingsTitle: 'Settings',
  cropTitle: 'Crop',
  cropHint:
    'Drag the square to move the circle, or pull a corner or side to resize it. Everything outside the circle is saved transparent.',
  cropReadout: (side: string) => `Selected square: ${side} px`,
  resetCrop: 'Reset crop',
  ready: 'Circle crop ready',
  readyDetail: (diameter: string) => `${diameter} × ${diameter} px`,
  fileName: 'avatar-circle',
  saveAsWebp: 'Save as WebP',
  saveFailed: 'That image could not be saved.',
  openFailed: 'That image could not be opened.',
  badNumber: 'The ring must be a number between 0 and 15%.',
});
