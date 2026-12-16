import { defineTool } from '@/lib/tool';

export default defineTool({
  slug: 'remove-background',
  category: 'image',
  title: 'AI Background Remover',
  description:
    'Cut the subject out of a photo with on-device AI, keep the original size, and download a transparent PNG.',
  intro:
    'Remove the background from a portrait, product photo or any picture with BiRefNet, an open-source segmentation model that runs on your device. The result keeps the original resolution with a clean, soft-edged alpha channel, ready to place on another image or download as PNG.\n\nThe first time you run it, the model (about 94 MB for Lite, or about 452 MB for Full) is downloaded from Hugging Face and cached by your browser. Your photo itself never leaves this device: it is decoded and processed here.',
  keywords: [
    'remove bg',
    'transparent png',
    'cut out',
    'remove background',
    'background remover',
    'background removal',
    'ai background remover',
    'transparent background',
    'cut out subject',
    'birefnet',
    'remove photo background',
  ],
  related: [
    'image/remove-white-background',
    'image/remove-solid-background',
    'image/chroma-key-remover',
    'image/image-resizer',
    'image/image-converter',
  ],
  flags: { heavy: true, needsWorker: true },
  howItWorks: [
    'Your browser decodes the picture, respecting the camera rotation, and draws it at 512 × 512 pixels. HEIC photos are decoded locally when the browser cannot open them itself.',
    'The pixels are normalised and passed to BiRefNet inside a background worker. Auto uses the Full model on WebGPU when the device supports it, and falls back to Lite or to the CPU if needed.',
    'The first run downloads the model weights once from Hugging Face and keeps them in the browser cache. Later runs reuse the cached file; the photo is never uploaded.',
    'The model returns a soft mask, which is turned into opacity with a sigmoid curve, scaled back to the original size and applied to the alpha channel.',
    'Choose Transparent, White or a custom colour for the background; the PNG downloads at the original resolution.',
  ],
  faq: [
    {
      q: 'Does my photo get uploaded to remove the background?',
      a: 'No. The photo is decoded, resized and processed inside this browser tab, and the cut-out is made on your device. The only network request is the one-time download of the model file from Hugging Face, which contains no image data.',
    },
    {
      q: 'Why does the first run need to download so much?',
      a: 'The AI model is 94 MB for Lite and 452 MB for Full, and it is downloaded once from Hugging Face. Your browser caches it, so later runs do not download it again unless you clear the site data or your browser removes it.',
    },
    {
      q: 'When should I choose Full instead of Lite?',
      a: 'Full generally gives cleaner edges on hair and fine detail, but it is slower and uses much more memory, so it is best on a desktop with WebGPU. Lite is the safer choice on laptops and phones, and Auto picks the best option for this device.',
    },
  ],
  accepts: {
    kinds: ['image:raster'],
    maxFiles: 1,
    action: 'Remove background',
    intent: 'edit',
    relevance: 55,
    demoteWhen: ['undecodable'],
  },
  produces: { kinds: ['image/png'] },
  limits: { maxInputBytes: 50 * 1024 * 1024, maxFiles: 1, warnBytes: 20 * 1024 * 1024 },
});
