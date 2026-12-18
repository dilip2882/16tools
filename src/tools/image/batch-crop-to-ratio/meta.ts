import { defineTool } from '@/lib/tool';

export default defineTool({
  slug: 'batch-crop-to-ratio',
  category: 'image',
  title: 'Batch Crop to Aspect Ratio',
  description:
    'Crop many images to one aspect ratio, such as 1:1, 4:5 or 16:9, around the centre or a point you choose.',
  intro:
    'Make a set of pictures share the same shape without stretching any of them: square for a product grid, 4:5 for a portrait post, 16:9 for slides or video thumbnails, or any ratio you type. Each picture is cut to the largest area of that shape it holds, so one side always keeps its full length and nothing is enlarged.\n\nThe first picture opens on a stage with the crop box on it. Drag the box to choose which part is kept, for example to keep heads in portraits shot with space above them, and a strip of thumbnails shows how every picture in the batch will be cropped. The same focus applies to every picture.',
  keywords: [
    'crop multiple images',
    'bulk crop photos',
    'square crop',
    'crop to 16:9',
    'crop to 4:5',
    'same aspect ratio',
    'center crop',
    'instagram crop',
    'crop image',
    'crop photo',
  ],
  related: [
    'image/batch-image-resizer',
    'image/batch-image-rotate',
    'image/image-resizer',
    'image/batch-image-compressor',
  ],
  howItWorks: [
    'Each image is decoded in your browser and turned upright according to its camera orientation tag.',
    'The largest rectangle of the chosen ratio that fits inside it is worked out in whole pixels, then slid so the focus point sits as near its middle as the edges allow.',
    'Dragging the crop box on the first picture sets that focus point; the thumbnail strip re-crops every picture in the batch as you drag.',
    'That rectangle is cut out and saved in the original format where the browser writes it (GIF, BMP, HEIC and TIFF become PNG), named with "-cropped" added.',
  ],
  faq: [
    {
      q: 'Will my images all end up the same pixel size?',
      a: 'They end up the same shape, not the same size: a 4000 px photo cropped to 1:1 is 3000 × 3000, a smaller one stays smaller. Run the results through the batch resizer to bring them to one size as well.',
    },
    {
      q: 'Can I pick a different crop position for each picture?',
      a: 'Not here: one focus point applies to the whole batch, which suits sets shot the same way. Drag the crop box on the first picture to position it, or type the across and down values, and every thumbnail updates. For a picture that needs its own framing, crop it on its own and leave it out of the batch.',
    },
    {
      q: 'Why is the ratio a few pixels off on some pictures?',
      a: 'Pixels are whole, so a side such as 1687.5 px is rounded to 1688. The shape is then within half a pixel of the exact ratio, which no one can see.',
    },
    {
      q: 'Is there a limit on how many images I can crop?',
      a: 'Up to 300 files of up to 200 MB each. They are processed one after another in this tab, and none of them is uploaded.',
    },
  ],
  accepts: {
    kinds: ['image:raster'],
    minFiles: 2,
    action: 'Crop all to a ratio',
    intent: 'edit',
    relevance: 40,
    demoteWhen: ['undecodable'],
    prefersMany: true,
  },
  produces: { kinds: ['image/jpeg', 'image/png', 'image/webp'] },
  limits: { maxInputBytes: 200 * 1024 * 1024, maxFiles: 300, warnBytes: 50 * 1024 * 1024 },
});
