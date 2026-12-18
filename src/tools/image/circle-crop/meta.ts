import { defineTool } from '@/lib/tool';

export default defineTool({
  slug: 'circle-crop',
  category: 'image',
  title: 'Circle Crop',
  description:
    'Crop a photo to a circle by dragging and resizing a square over it, and save it as a transparent PNG for a profile picture.',
  intro:
    'Profile pictures on most sites are shown as circles, and a square crop often cuts off a chin or an ear once the corners are rounded away. Choose a photo and a square appears over it with a circular mask preview. Drag the square to move the circle, pull a corner or side to resize it until the face sits where you want it, and the mask shows exactly what will be saved.\n\nEverything outside the circle is transparent, so the result sits cleanly on any background. Save it at full resolution or at a fixed diameter such as 512 or 256 pixels, with an optional coloured ring around the edge, as PNG or WebP.',
  keywords: [
    'avatar',
    'profile picture',
    'round photo',
    'circular image',
    'pfp',
    'transparent background',
    'crop face',
    'round crop',
    'discord avatar',
    'headshot',
  ],
  related: [
    'image/rounded-corners',
    'image/image-cropper',
    'image/image-resizer',
    'image/batch-image-transform',
    'image/image-to-ico',
  ],
  howItWorks: [
    'Your photo is decoded by the browser the right way up, applying the rotation a phone camera stored.',
    'The crop square is kept in whole pixels of the photo and locked to 1:1, so pulling any corner or side resizes the circle evenly and dragging moves it without leaving the picture.',
    'The square is scaled to the chosen diameter and everything outside the circle is made transparent, with smooth edges.',
  ],
  faq: [
    {
      q: 'Can I drag the circle with the mouse?',
      a: 'Yes. Drag inside the square to move the circle over the photo, or pull a corner or side to resize it. The square can also be moved one pixel at a time with the arrow keys while it has focus, and its handles are larger on a touch screen.',
    },
    {
      q: 'Why can I not save it as JPEG?',
      a: 'JPEG has no transparency, so the corners outside the circle would turn into a solid colour. PNG and WebP keep them transparent.',
    },
    {
      q: 'What diameter should I choose?',
      a: 'Most sites resize what you upload, so 400 or 512 pixels is plenty for a profile picture and keeps the file small. Full resolution keeps every pixel of the area you chose.',
    },
    {
      q: 'Is my photo uploaded?',
      a: 'No. The photo is opened, cropped and saved by your browser on your device.',
    },
  ],
  accepts: {
    kinds: ['image:raster'],
    maxFiles: 1,
    action: 'Crop to a circle',
    intent: 'edit',
    relevance: 40,
    demoteWhen: ['undecodable'],
  },
  produces: { kinds: ['image/png', 'image/webp'] },
  limits: { maxInputBytes: 100 * 1024 * 1024, warnBytes: 30 * 1024 * 1024 },
});
