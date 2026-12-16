import { fields } from "@/tools/social/qr-code-generator/options";
import { buildMatrix, qrToSvg } from "@/tools/social/qr-code-generator/logic";

import { defineRunner } from "./define";
import { textFile } from "./helpers";

export default defineRunner(fields, {
  slug: "qr-code-generator",
  minFiles: 0,
  maxFiles: 0,

  async run({ values, signal }) {
    signal.throwIfAborted();
    const matrix = buildMatrix(values.text, values.errorCorrection);
    const svg = qrToSvg(matrix, {
      margin: values.margin,
      dark: values.dark,
      light: values.light,
      pixels: values.size,
    });
    return {
      outputs: [textFile("qr-code.svg", "image/svg+xml", svg)],
      summary: `Generated QR code SVG for "${values.text.slice(0, 80)}" (${values.size} px).`,
    };
  },
});
