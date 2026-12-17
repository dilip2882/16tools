import { defineTool } from "#/lib/tool";

export default defineTool({
  slug: "photo-editor",
  category: "image",
  title: "Photo Editor",
  description:
    "Crop, straighten and colour-grade a photo, add text, shapes and paint, then export a full-resolution PNG, JPEG or WebP, all in your browser.",
  intro:
    "Open a photo and edit it on a full-size canvas without uploading anything. Crop to 1:1, 4:3, 16:9 or 9:16, straighten with a slider, rotate by quarter turns or flip it. Adjust exposure, brightness, contrast, highlights, shadows, saturation, vibrance, temperature, tint, sharpness and vignette, or start from one of eight filter presets and refine it.\n\nAdd text, rectangles, ellipses, lines, arrows, freehand brush strokes and eraser strokes as separate layers. Select layers to move or resize them, change their colours and order, or hide and delete them. Every change is non-destructive and undoable with Ctrl+Z, and exporting redraws the full-resolution photo with your adjustments and layers as PNG, JPEG or WebP.",
  keywords: [
    "photo editor",
    "edit photo online",
    "image editor",
    "crop photo",
    "straighten photo",
    "adjust exposure",
    "photo filters",
    "add text to photo",
    "draw on photo",
    "annotate image",
    "free photo editor",
    "browser photo editor",
  ],
  related: [
    "image/image-cropper",
    "image/image-filters",
    "image/image-resizer",
    "image/image-compressor",
    "image/remove-background",
  ],
  howItWorks: [
    "Your browser decodes the photo and keeps the original pixels in memory. Edits are stored as a document of geometry, crop, straighten angle, adjustments, filter and annotation layers, so undo and redo step through that history.",
    "The preview draws a downscaled copy through the same crop and straighten matrix as the export, then applies the pure pixel adjustment recipe to its pixels, so sliders stay responsive without touching the original photo.",
    "Annotation layers are measured in the cropped photo's own pixels. Text, shapes, lines, arrows and paint are drawn over the adjusted preview and redrawn at full resolution when you export.",
    "Export encodes every pixel at the photo's cropped resolution with the browser's own PNG, JPEG or WebP encoder; JPEG fills transparent areas with white because the format has no alpha channel.",
    "Nothing is uploaded. The photo, its layers and your export settings stay in this browser tab and are gone when you close it.",
  ],
  faq: [
    {
      q: "Is my photo uploaded to a server?",
      a: "No. The photo is decoded, previewed and exported entirely in your browser; no image data leaves your device. The page only downloads this site's own code when it loads.",
    },
    {
      q: "Does undo change the original file?",
      a: "No. Edits are kept as a history of non-destructive settings and layers over the original pixels, so undo and redo move between those states. The original file on your device is never modified.",
    },
    {
      q: "Why does the preview look softer than the export at high zoom?",
      a: "The live preview is computed on a smaller copy of the photo so adjustments stay quick while sliders move. Exporting always processes the cropped photo at full resolution, up to the canvas limit of your browser.",
    },
    {
      q: "When should I export PNG, JPEG or WebP?",
      a: "Use PNG when you need transparency or lossless detail, such as a logo or screenshot with text. JPEG is the safest everyday photo format and WebP usually gives smaller files with good quality; both use the quality slider.",
    },
    {
      q: "How do I remove a layer or move it with the keyboard?",
      a: "Choose the Select tool or open the Layers panel, select the layer, then press Delete to remove it. Arrow keys nudge the selected layer by one pixel and Shift with an arrow moves it by ten.",
    },
    {
      q: "What is the largest photo I can edit?",
      a: "Files up to 50 MB open, but the browser must be able to draw the cropped output. If a photo is larger than your browser's canvas limit, export writes it as large as the canvas allows and keeps the proportions.",
    },
  ],
  accepts: {
    kinds: ["image:raster"],
    maxFiles: 1,
    action: "Edit a photo",
    intent: "edit",
    relevance: 55,
    demoteWhen: ["undecodable"],
  },
  produces: { kinds: ["image/png", "image/jpeg", "image/webp"] },
  limits: { maxInputBytes: 50 * 1024 * 1024, warnBytes: 20 * 1024 * 1024 },
});
