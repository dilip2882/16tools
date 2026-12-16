import { fields } from "@/tools/text/case-converter/options";
import { convertCase } from "@/tools/text/case-converter/logic";

import { defineRunner } from "./define";
import { clampSummary, readInputText, textFile } from "./helpers";

export default defineRunner(fields, {
  slug: "case-converter",
  minFiles: 0,
  maxFiles: 1,

  async run(input) {
    const text = await readInputText(input);
    input.signal.throwIfAborted();
    const output = convertCase(text, input.values.style);
    return {
      outputs: [textFile("converted.txt", "text/plain", output)],
      summary: clampSummary(output),
    };
  },
});
